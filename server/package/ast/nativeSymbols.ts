import Parser from 'tree-sitter';
import CppGrammar from 'tree-sitter-cpp';
import PythonGrammar from 'tree-sitter-python';
import type { CodeChunk } from './parser';
import { MODULE_SYMBOL } from './languages';

/**
 * Functions, classes and what they use, for Python and C/C++.
 *
 * Works on one parse of the whole file: every reference is credited to each function around it,
 * otherwise to the class around it, otherwise to the file itself (`<module>`), so decorators,
 * class bodies and top-level code count too.
 */
export type NativeLanguage = 'py' | 'cpp';

const words = (text: string) => new Set(text.split(' '));

/** Called by bare name. Anything a project defines itself with these names is indistinguishable. */
const BUILTIN_FUNCTIONS: Record<NativeLanguage, ReadonlySet<string>> = {
  py: words(
    'len print range str int float list dict tuple set frozenset bool bytes bytearray super isinstance issubclass ' +
      'getattr setattr hasattr delattr type enumerate zip map filter sorted reversed min max sum any all abs round ' +
      'open iter next repr id vars dir callable property staticmethod classmethod object hash input format ord chr ' +
      'hex oct bin divmod pow slice globals locals exec eval Exception BaseException ValueError TypeError KeyError ' +
      'IndexError RuntimeError AttributeError NotImplementedError OSError IOError StopIteration AssertionError ' +
      'ImportError FileNotFoundError PermissionError UnicodeDecodeError ZeroDivisionError SystemExit',
  ),
  cpp: words(
    'printf fprintf snprintf sprintf vsnprintf puts assert static_assert defined sizeof memcpy memset memcmp memmove ' +
      'malloc calloc realloc free strlen strcmp strncmp strcpy strncpy exit abort move forward swap make_unique ' +
      'make_shared make_pair size_t ssize_t int8_t int16_t int32_t int64_t uint8_t uint16_t uint32_t uint64_t ' +
      'uintptr_t intptr_t ptrdiff_t',
  ),
};

/** Called on an object: far more often a container's method than the project's own. */
const BUILTIN_METHODS: Record<NativeLanguage, ReadonlySet<string>> = {
  py: words(
    'append extend strip lstrip rstrip split rsplit splitlines join format startswith endswith replace lower upper ' +
      'title items keys values get pop popitem update setdefault copy add discard remove insert index count sort ' +
      'reverse encode decode read write close readline readlines flush seek find isdigit',
  ),
  cpp: words(
    'size begin end cbegin cend rbegin rend push_back emplace_back pop_back push_front pop_front front back empty ' +
      'clear data c_str str substr find insert erase reserve resize at first second length append assign get reset ' +
      'release swap count emplace push pop top load store',
  ),
};

export const isCommonCppName = (name: string): boolean => BUILTIN_METHODS.cpp.has(name) || BUILTIN_FUNCTIONS.cpp.has(name);
export const isCommonPythonMethod = (name: string): boolean => BUILTIN_METHODS.py.has(name);

const REFERENCE_QUERY: Record<NativeLanguage, string> = {
  py: `
    (call function: (identifier) @value)
    (call function: (attribute attribute: (identifier) @method))
    (decorator (identifier) @name)
    (decorator (attribute attribute: (identifier) @method))
    (class_definition superclasses: (argument_list (identifier) @name))
    (class_definition superclasses: (argument_list (attribute attribute: (identifier) @name)))
    (argument_list (identifier) @value)
    (keyword_argument value: (identifier) @value)
    (type (identifier) @name)
    (type (subscript (identifier) @name))
    (type (attribute attribute: (identifier) @name))
  `,
  cpp: `
    (call_expression function: (identifier) @value)
    (call_expression function: (field_expression field: (field_identifier) @method))
    (call_expression function: (field_expression field: (template_method name: (field_identifier) @method)))
    (call_expression function: (qualified_identifier) @qualified)
    (call_expression function: (template_function name: (identifier) @name))
    (argument_list (identifier) @value)
    (argument_list (pointer_expression (identifier) @value))
    (type_identifier) @name
    (function_declarator declarator: (qualified_identifier scope: (namespace_identifier) @name))
  `,
};

/** Parameters and variables: a plain name that is one of these inside its function isn't ours. */
const LOCAL_QUERY: Record<NativeLanguage, string> = {
  py: `
    (parameters (identifier) @local)
    (parameters (typed_parameter (identifier) @local))
    (parameters (default_parameter name: (identifier) @local))
    (parameters (typed_default_parameter name: (identifier) @local))
    (assignment left: (identifier) @local)
    (assignment left: (pattern_list (identifier) @local))
    (for_statement left: (identifier) @local)
    (for_statement left: (pattern_list (identifier) @local))
    (as_pattern_target (identifier) @local)
  `,
  cpp: `
    (parameter_declaration declarator: (identifier) @local)
    (parameter_declaration declarator: (_ (identifier) @local))
    (declaration declarator: (identifier) @local)
    (declaration declarator: (pointer_declarator (identifier) @local))
    (init_declarator declarator: (identifier) @local)
    (init_declarator declarator: (_ (identifier) @local))
    (for_range_loop declarator: (identifier) @local)
    (for_range_loop declarator: (_ (identifier) @local))
  `,
};

/**
 * `class MYLIB_EXPORT Name {` and `MYLIB_API void f();` are not valid C++ until the macro is
 * expanded, and the parser loses the whole class. Blanks such macros, keeping every position.
 */
export function hideCppMacros(content: string): string {
  const blank = (text: string) => text.replace(/[^\n]/g, ' ');
  return content
    .replace(
      /\b(class|struct)(\s+)([A-Z][A-Z0-9_]+(?:\([^()\n]*\))?)(?=\s+[A-Za-z_][\w:]*(?:\s+final)?\s*(?:[:{]|$))/gm,
      (_all, keyword: string, gap: string, macro: string) => keyword + gap + blank(macro),
    )
    .replace(/^(?!\s*#).*$/gm, (line) => line.replace(/\b[A-Z][A-Z0-9_]*_(EXPORT|API|PUBLIC|INLINE|NODISCARD|DEPRECATED)\b(?!\s*\()/g, blank));
}

const IMPORT_QUERY: Record<NativeLanguage, string> = {
  py: '[(import_statement) (import_from_statement)] @import',
  cpp: '(preproc_include path: [(system_lib_string) (string_literal)] @import)',
};

const queries = new Map<string, Parser.Query>();
function query(key: string, language: any, source: string): Parser.Query {
  let q = queries.get(key);
  if (!q) queries.set(key, (q = new Parser.Query(language, source)));
  return q;
}

/** The last name of `a::b::c<T>`, or null for the standard library. */
function lastSegment(qualified: string): string | null {
  if (/^(::)?std::/.test(qualified)) return null;
  const plain = qualified.replace(/<.*$/s, '');
  return /~?[A-Za-z_]\w*$/.exec(plain)?.[0] ?? null;
}

interface CppName {
  name: string;
  member: boolean;
  /** `DBImpl` in `Status DBImpl::Get()`. */
  scope: string[];
  node: Parser.SyntaxNode;
}

const withoutTemplate = (text: string) => text.replace(/<.*$/s, '').replace(/\s+/g, '');

/** `Status DBImpl::Get(...)`, `char* Name()`, `~Foo()`, `operator==`: finds the declared name. */
function cppFunctionName(node: Parser.SyntaxNode): CppName | null {
  let current = node.childForFieldName('declarator');
  let params: Parser.SyntaxNode | null = null;
  while (current && !/^(identifier|field_identifier|qualified_identifier|destructor_name|operator_name|operator_cast|template_function)$/.test(current.type)) {
    if (current.type === 'function_declarator') params = current.childForFieldName('parameters');
    current = current.childForFieldName('declarator') ?? current.namedChildren.find((c) => /declarator$|identifier$|^(destructor|operator)_/.test(c.type)) ?? null;
  }
  if (!current || !params) return null;

  let member = current.type === 'field_identifier' || node.parent?.type === 'field_declaration_list';
  const scope: string[] = [];
  while (current.type === 'qualified_identifier') {
    member = true;
    const outer = current.childForFieldName('scope');
    if (outer) scope.push(withoutTemplate(outer.text));
    const inner: Parser.SyntaxNode | null = current.childForFieldName('name');
    if (!inner) return null;
    current = inner;
  }
  if (current.type === 'template_function') current = current.childForFieldName('name') ?? current;
  const name = current.text.replace(/\s+/g, ' ').trim();
  // TEST(Suite, Case) { ... } parses as a function called TEST: name it after the case.
  if (/^(TYPED_)?TEST(_[FP])?$/.test(name)) {
    return { name: params.text.replace(/^\(|\)$/g, '').split(',').map((s) => s.trim()).join('.'), member: false, scope: [], node: current };
  }
  return name ? { name, member, scope, node: current } : null;
}

const CPP_TYPE = /^(class|struct|union|enum)_specifier$/;

/** Where a node sits: the classes around it, or the outermost function when it is inside one. */
function cppHolder(node: Parser.SyntaxNode): { scope: string[]; inFunction: boolean } {
  const scope: string[] = [];
  let outer: { scope: string[]; node: Parser.SyntaxNode } | null = null;
  for (let n = node.parent; n; n = n.parent) {
    if (n.type === 'function_definition') {
      const found = cppFunctionName(n);
      if (found) outer = { scope: [...found.scope, found.name], node: n };
    } else if (CPP_TYPE.test(n.type)) {
      const name = n.childForFieldName('name');
      if (name) scope.unshift(withoutTemplate(name.text));
    }
  }
  return outer ? { scope: [...cppHolder(outer.node).scope, ...outer.scope], inFunction: true } : { scope, inFunction: false };
}

/** `Class::method` or `function`, without namespaces. Anything inside a function counts as that function. */
function cppSymbol(node: Parser.SyntaxNode, own: readonly string[]): string {
  const { scope, inFunction } = cppHolder(node);
  return (inFunction ? scope : [...scope, ...own]).join('::');
}

/** Other names a C or C++ file offers: macros, constants, type aliases, enum values and fields. */
function cppVariables(node: Parser.SyntaxNode): Array<{ node: Parser.SyntaxNode; type: 'variable' | 'field' }> {
  const nameOf = (declarator: Parser.SyntaxNode | null): Parser.SyntaxNode | null => {
    let n = declarator;
    while (n && !/^(identifier|field_identifier|type_identifier)$/.test(n.type)) {
      if (n.type === 'function_declarator' && n.childForFieldName('declarator')?.type !== 'parenthesized_declarator') return null;
      n = n.childForFieldName('declarator') ?? n.namedChildren.find((c) => /declarator$|identifier$/.test(c.type)) ?? null;
    }
    return n;
  };
  const declared = () => node.childrenForFieldName('declarator').map(nameOf);
  const parent = node.parent?.type ?? '';
  let found: Array<Parser.SyntaxNode | null> = [];
  let type: 'variable' | 'field' = 'variable';
  if (node.type === 'preproc_def' || node.type === 'preproc_function_def' || node.type === 'alias_declaration') {
    found = [node.childForFieldName('name')];
  } else if (node.type === 'type_definition') found = declared();
  else if (node.type === 'enumerator') found = [node.childForFieldName('name')];
  else if (node.type === 'field_declaration') {
    found = declared();
    type = 'field';
  } else if (node.type === 'declaration' && !/^(compound_statement|for_statement|if_statement|condition_clause)$/.test(parent)) {
    found = declared();
  }
  return found.flatMap((n) => (n ? [{ node: n, type }] : []));
}

/** An include guard says nothing about the code. */
const isIncludeGuard = (node: Parser.SyntaxNode) =>
  node.type === 'preproc_def' && !node.childForFieldName('value') && node.parent?.type === 'preproc_ifdef';

export interface CppUse {
  name: string;
  line: number;
  character: number;
  from: string;
  kind: 'use' | 'base';
  /** `name(...)` or `x.name(...)`. */
  call: boolean;
  /** When `name` is a class: whether this creates an object of it. `maybe`: `make_unique<Name>()`. */
  creates: 'yes' | 'maybe' | 'no';
}

/** `new Foo`, `Foo(1)`, `Foo foo;`, a member or base class: yes. `Foo* foo` or `const Foo&`: no. */
function createsObject(type: Parser.SyntaxNode): CppUse['creates'] {
  const parent = type.parent;
  if (!parent) return 'no';
  if (/^(new_expression|compound_literal_expression|base_class_clause|field_initializer)$/.test(parent.type)) return 'yes';
  if (parent.type === 'call_expression') return parent.childForFieldName('function')?.id === type.id ? 'yes' : 'no';
  if (parent.type === 'type_descriptor' && !parent.childForFieldName('declarator')) {
    return /^template_(function|method)$/.test(parent.parent?.parent?.type ?? '') ? 'maybe' : 'no';
  }
  if (parent.type !== 'declaration' && parent.type !== 'field_declaration') return 'no';
  const direct = parent.childrenForFieldName('declarator').some((declarator) => {
    const inner = declarator.type === 'init_declarator' ? declarator.childForFieldName('declarator') : declarator;
    if (!inner || /^(pointer|reference)_declarator$/.test(inner.type)) return false;
    // Inside a function `Foo foo(x);` creates a foo; elsewhere it is a prototype returning one.
    return inner.type !== 'function_declarator' || parent.parent?.type === 'compound_statement';
  });
  return direct ? 'yes' : 'no';
}

export function findCppUses(tree: Parser.Tree, names: ReadonlySet<string>): CppUse[] {
  const uses: CppUse[] = [];
  const holders = new Map<number, string>();
  const fromOf = (node: Parser.SyntaxNode): string => {
    let holder: Parser.SyntaxNode | null = node.parent;
    while (holder && holder.type !== 'function_definition' && !(CPP_TYPE.test(holder.type) && holder.childForFieldName('body'))) {
      holder = holder.parent;
    }
    if (!holder) return MODULE_SYMBOL;
    let from = holders.get(holder.id);
    if (from === undefined) {
      const { scope, inFunction } = cppHolder(node);
      // The return type and parameters of a function belong to it as well.
      from = scope.length > 0 || inFunction ? scope.join('::') : MODULE_SYMBOL;
      holders.set(holder.id, from);
    }
    return from;
  };

  const wanted = '[(identifier) (field_identifier) (type_identifier) (namespace_identifier)] @name (preproc_arg) @macro';
  for (const { name: capture, node } of query('cpp:use', CppGrammar, wanted).captures(tree.rootNode)) {
    if (capture === 'macro') {
      // The parser leaves the body of a macro as plain text.
      const body = node.text;
      for (const match of body.matchAll(/\b([A-Za-z_]\w*)\s*\(/g)) {
        if (!names.has(match[1]!) || body.slice(0, match.index).includes('\n')) continue;
        uses.push({
          name: match[1]!, line: node.startPosition.row, character: node.startPosition.column + match.index,
          from: MODULE_SYMBOL, kind: 'use', call: true, creates: 'no',
        });
      }
      continue;
    }
    if (!names.has(node.text)) continue;

    let top: Parser.SyntaxNode = node;
    while (top.parent && /^(qualified_identifier|template_function|template_method|template_type|dependent_name)$/.test(top.parent.type) &&
      top.parent.childForFieldName('scope')?.id !== top.id) {
      top = top.parent;
    }
    const isBase = top.parent?.type === 'base_class_clause';
    const callee = top.parent?.type === 'field_expression' && top.parent.childForFieldName('field')?.id === top.id ? top.parent : top;
    uses.push({
      name: node.text,
      line: node.startPosition.row,
      character: node.startPosition.column,
      from: fromOf(node),
      kind: isBase ? 'base' : 'use',
      call: callee.parent?.type === 'call_expression' && callee.parent.childForFieldName('function')?.id === callee.id,
      creates: createsObject(top),
    });
  }
  return uses;
}

interface Definition {
  chunk: CodeChunk;
  calls: Set<string>;
  isClass: boolean;
  locals: Set<string>;
  start: number;
  end: number;
  outer: Definition | null;
}

function describeCpp(
  node: Parser.SyntaxNode,
  type: string,
  found: Pick<CppName, 'name' | 'scope' | 'node'>,
): Described {
  // The name itself is the end of `ns::Class::name`, before any template arguments.
  let at = found.node;
  while (/^(qualified_identifier|template_type|template_function)$/.test(at.type)) at = at.childForFieldName('name') ?? at.firstNamedChild!;
  return {
    type,
    name: found.name,
    symbol: cppSymbol(node, [...found.scope, found.name]),
    nameLine: at.startPosition.row + 1,
    nameColumn: at.startPosition.column,
  };
}

type Described = Pick<CodeChunk, 'type' | 'name' | 'symbol' | 'nameLine' | 'nameColumn'>;

function describe(node: Parser.SyntaxNode, language: NativeLanguage): Described | null {
  if (language === 'py') {
    if (node.type !== 'function_definition' && node.type !== 'class_definition') return null;
    const name = node.childForFieldName('name')?.text;
    if (!name) return null;
    if (node.type === 'class_definition') return { type: 'class', name };
    const holder = node.parent?.type === 'decorated_definition' ? node.parent.parent : node.parent;
    return { type: holder?.parent?.type === 'class_definition' ? 'method' : 'function', name };
  }
  if (node.type === 'function_definition') {
    const found = cppFunctionName(node);
    return found && describeCpp(node, found.member ? 'method' : 'function', found);
  }
  if (CPP_TYPE.test(node.type) && node.childForFieldName('body')) {
    const raw = node.childForFieldName('name');
    const name = raw && lastSegment(raw.text);
    if (!name) return null;
    const scope = raw.type === 'qualified_identifier' ? withoutTemplate(raw.text).split('::').slice(0, -1) : [];
    return describeCpp(node, node.type === 'enum_specifier' ? 'type' : 'class', { name, scope, node: raw });
  }
  // Prototypes and pure virtual methods: the names other files see in a header.
  if (node.type === 'declaration' || node.type === 'field_declaration') {
    if (node.parent?.type === 'compound_statement') return null;
    const found = cppFunctionName(node);
    return found && describeCpp(node, 'declaration', found);
  }
  return null;
}

function pythonImports(node: Parser.SyntaxNode): string[] {
  const nameOf = (n: Parser.SyntaxNode) => (n.type === 'aliased_import' ? n.childForFieldName('name')! : n).text;
  if (node.type === 'import_statement') return node.namedChildren.map(nameOf);
  const base = node.childForFieldName('module_name')?.text.replace(/\s+/g, '');
  if (!base) return [];
  const prefix = /^\.+$/.test(base) ? base : `${base}.`;
  const names = node.namedChildren.slice(1).map((n) => (n.type === 'wildcard_import' ? '*' : nameOf(n)));
  return [...(prefix === base ? [] : [base]), ...names.map((n) => (n === '*' ? `${base}.*` : prefix + n))];
}

type Holder = { node: Parser.SyntaxNode; name: string; isClass: boolean };

/** Python functions and classes around a node, innermost first. Decorators belong to what they decorate. */
function pythonHolders(node: Parser.SyntaxNode): Holder[] {
  const holders: Holder[] = [];
  for (let n = node.parent; n; n = n.parent) {
    const target = n.type === 'decorated_definition' ? n.childForFieldName('definition') : n;
    if (!target || holders[holders.length - 1]?.node.id === target.id) continue;
    if (target.type !== 'function_definition' && target.type !== 'class_definition') continue;
    const name = target.childForFieldName('name')?.text;
    if (name) holders.push({ node: target, name, isClass: target.type === 'class_definition' });
  }
  return holders;
}

/**
 * `Class.method`, `function` or `Class`. Anything inside a function counts as that function, since
 * nothing outside can reach it separately.
 */
function pythonSymbol(holders: readonly Holder[], own?: string): string | null {
  const names: string[] = [];
  for (const holder of [...holders].reverse()) {
    names.push(holder.name);
    if (!holder.isClass) return names.join('.');
  }
  if (own) names.push(own);
  return names.length > 0 ? names.join('.') : null;
}

export interface PythonUse {
  name: string;
  /** Zero-based position of the name. */
  line: number;
  character: number;
  /** The function or class the use sits in, or `<module>`. */
  from: string;
  /** `parameter`: only its name is known, which is how pytest hands over fixtures. */
  kind: 'use' | 'import' | 'base' | 'parameter';
  /** `x.name` rather than `name`. */
  attribute: boolean;
}

const USE_QUERY = '(identifier) @name';

export function findPythonUses(tree: Parser.Tree, names: ReadonlySet<string>): PythonUse[] {
  const uses: PythonUse[] = [];
  for (const { node } of query('py:use', PythonGrammar, USE_QUERY).captures(tree.rootNode)) {
    const name = node.text;
    if (!names.has(name)) continue;
    const parent = node.parent!;
    const isField = (field: string) => parent.childForFieldName(field)?.id === node.id;
    // Declarations: the function or class itself, a parameter, and the `x` of `f(x=1)`.
    if (/^(function|class)_definition$|^keyword_argument$/.test(parent.type) && isField('name')) continue;
    if (/^(lambda_parameters|global_statement|nonlocal_statement)$/.test(parent.type)) continue;
    if (parent.type === 'assignment' && isField('left')) continue;
    const isParameter =
      /^(parameters|typed_parameter)$/.test(parent.type) || (/default_parameter$/.test(parent.type) && isField('name'));

    const holders = pythonHolders(node);
    const inImport =
      parent.type === 'aliased_import' ||
      (parent.type === 'dotted_name' && /^(import_statement|import_from_statement|aliased_import)$/.test(parent.parent?.type ?? ''));
    if (inImport && (parent.type === 'aliased_import' || parent.lastNamedChild?.id !== node.id)) continue;

    // `class Dog(Animal):` is recorded against Dog itself, to know what overrides what.
    const list = parent.type === 'attribute' && isField('attribute') ? parent.parent : parent;
    const isBase = list?.type === 'argument_list' && list.parent?.type === 'class_definition';
    uses.push({
      name,
      line: node.startPosition.row,
      character: node.startPosition.column,
      from: pythonSymbol(holders) ?? MODULE_SYMBOL,
      kind: isParameter ? 'parameter' : inImport ? 'import' : isBase ? 'base' : 'use',
      attribute: parent.type === 'attribute' && isField('attribute'),
    });
  }
  return uses;
}

/** `LIMIT = 3` at the top of a file, or `retries: int = 3` in a class: names other files can use. */
function pythonVariable(node: Parser.SyntaxNode): string | null {
  if (node.type !== 'assignment' || node.parent?.type !== 'expression_statement') return null;
  const block = node.parent.parent;
  if (block?.type !== 'module' && block?.parent?.type !== 'class_definition') return null;
  const left = node.childForFieldName('left');
  return left?.type === 'identifier' ? left.text : null;
}

/**
 * Finds the innermost definition around a position. Walking up the syntax tree does the same, but
 * took a third of the time on large files.
 */
function enclosingFinder(definitions: Iterable<Definition>): (index: number) => Definition | null {
  const sorted = [...definitions].sort((a, b) => a.start - b.start || b.end - a.end);
  let open: Definition | null = null;
  for (const definition of sorted) {
    while (open && open.end <= definition.start) open = open.outer;
    definition.outer = open;
    open = definition;
  }
  return (index) => {
    let low = 0;
    let high = sorted.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (sorted[middle]!.start <= index) low = middle + 1;
      else high = middle;
    }
    let found: Definition | null = low > 0 ? sorted[low - 1]! : null;
    while (found && found.end <= index) found = found.outer;
    return found;
  };
}

export function extractNativeChunks(
  tree: Parser.Tree,
  content: string,
  language: NativeLanguage,
  grammar: any,
  classSkeleton: (node: Parser.SyntaxNode) => string,
): CodeChunk[] {
  const imports = [
    ...new Set(
      query(`${language}:import`, grammar, IMPORT_QUERY[language])
        .captures(tree.rootNode)
        .flatMap((c) => (language === 'py' ? pythonImports(c.node) : [c.node.text])),
    ),
  ];

  const definitions = new Map<number, Definition>();
  // A plain stack: generated code can nest deeper than the call stack allows.
  const pending = [tree.rootNode];
  const variables: CodeChunk[] = [];
  for (let node = pending.pop(); node; node = pending.pop()) {
    const variable = language === 'py' ? pythonVariable(node) : null;
    if (variable) {
      const startLine = node.startPosition.row + 1;
      const holders = pythonHolders(node);
      variables.push({
        type: holders.length > 0 ? 'field' : 'variable',
        name: variable,
        symbol: pythonSymbol(holders, variable) ?? variable,
        nameLine: startLine,
        content: '',
        startLine,
        endLine: node.endPosition.row + 1,
        imports,
        calls: [],
      });
    }
    if (language === 'cpp' && !isIncludeGuard(node)) {
      for (const { node: at, type } of cppVariables(node)) {
        // `enum { A, B }` and members sit in their class; a macro sits nowhere.
        const scope = node.type.startsWith('preproc') ? { scope: [], inFunction: false } : cppHolder(at);
        if (scope.inFunction) continue;
        variables.push({
          type: type === 'variable' && scope.scope.length > 0 ? 'field' : type,
          name: at.text,
          symbol: [...scope.scope, at.text].join('::'),
          nameLine: at.startPosition.row + 1,
          nameColumn: at.startPosition.column,
          content: '',
          startLine: node.startPosition.row + 1,
          // A macro's node includes the line break after it.
          endLine: node.endPosition.row + (node.endPosition.column === 0 ? 0 : 1),
          imports,
          calls: [],
        });
      }
    }
    const found = describe(node, language);
    if (found) {
      const outer = language === 'py' && node.parent?.type === 'decorated_definition' ? node.parent : node;
      definitions.set(node.id, {
        isClass: found.type === 'class' || found.type === 'type',
        calls: new Set(),
        locals: new Set(),
        // Decorators belong to what they decorate.
        start: outer.startIndex,
        end: outer.endIndex,
        outer: null,
        chunk: {
          ...found,
          content: found.type === 'class' ? classSkeleton(node) : content.slice(outer.startIndex, outer.endIndex),
          startLine: outer.startPosition.row + 1,
          endLine: outer.endPosition.row + 1,
          imports,
          calls: [],
          ...(language === 'py' && {
            symbol: pythonSymbol(pythonHolders(node), found.name) ?? found.name,
            nameLine: node.childForFieldName('name')!.startPosition.row + 1,
          }),
        },
      });
    }
    pending.push(...node.namedChildren.reverse());
  }

  const enclosing = enclosingFinder(definitions.values());
  for (const { node } of query(`${language}:local`, grammar, LOCAL_QUERY[language]).captures(tree.rootNode)) {
    let around = enclosing(node.startIndex);
    while (around?.isClass) around = around.outer;
    around?.locals.add(node.text);
  }

  const moduleCalls = new Set<string>();
  for (const { name: kind, node } of query(`${language}:reference`, grammar, REFERENCE_QUERY[language]).captures(tree.rootNode)) {
    const name = kind === 'qualified' ? lastSegment(node.text) : node.text.trim();
    if (!name || name.length < 2) continue;
    if ((kind === 'method' ? BUILTIN_METHODS : BUILTIN_FUNCTIONS)[language].has(name)) continue;

    let owner: Definition | null = null;
    const functions: Definition[] = [];
    for (let definition = enclosing(node.startIndex); definition; definition = definition.outer) {
      if (!definition.isClass) functions.push(definition);
      else if (functions.length === 0) owner ??= definition;
    }
    if (functions.length > 0) {
      if (kind !== 'value' || !functions.some((f) => f.locals.has(name))) functions.forEach((f) => f.calls.add(name));
      continue;
    }
    if (owner) {
      if (name !== owner.chunk.name) owner.calls.add(name);
    } else moduleCalls.add(name);
  }

  const chunks: CodeChunk[] = [...definitions.values()].map(({ chunk, calls }) => ({ ...chunk, calls: [...calls] }));
  chunks.push(...variables);
  // Keeps every file in the graph, even an empty `__init__.py` or a header of macros.
  chunks.push({
    type: 'module',
    name: MODULE_SYMBOL,
    content: '',
    startLine: 1,
    endLine: tree.rootNode.endPosition.row + 1,
    imports,
    calls: [...moduleCalls],
  });
  return chunks;
}
