import Parser from 'tree-sitter';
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

/** `Status DBImpl::Get(...)`, `char* Name()`, `~Foo()`, `operator==`: finds the declared name. */
function cppFunctionName(node: Parser.SyntaxNode): { name: string; member: boolean } | null {
  let current = node.childForFieldName('declarator');
  let params: Parser.SyntaxNode | null = null;
  while (current && !/^(identifier|field_identifier|qualified_identifier|destructor_name|operator_name|operator_cast|template_function)$/.test(current.type)) {
    if (current.type === 'function_declarator') params = current.childForFieldName('parameters');
    current = current.childForFieldName('declarator') ?? current.namedChildren.find((c) => /declarator$|identifier$|^(destructor|operator)_/.test(c.type)) ?? null;
  }
  if (!current || !params) return null;

  let member = current.type === 'field_identifier' || node.parent?.type === 'field_declaration_list';
  while (current.type === 'qualified_identifier') {
    member = true;
    const inner: Parser.SyntaxNode | null = current.childForFieldName('name');
    if (!inner) return null;
    current = inner;
  }
  if (current.type === 'template_function') current = current.childForFieldName('name') ?? current;
  const name = current.text.replace(/\s+/g, ' ').trim();
  // TEST(Suite, Case) { ... } parses as a function called TEST: name it after the case.
  if (/^(TYPED_)?TEST(_[FP])?$/.test(name)) {
    return { name: params.text.replace(/^\(|\)$/g, '').split(',').map((s) => s.trim()).join('.'), member: false };
  }
  return name ? { name, member } : null;
}

interface Definition {
  chunk: CodeChunk;
  calls: Set<string>;
  isClass: boolean;
  locals: Set<string>;
}

function describe(node: Parser.SyntaxNode, language: NativeLanguage): { type: string; name: string } | null {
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
    return found && { type: found.member ? 'method' : 'function', name: found.name };
  }
  if (/^(class|struct|union|enum)_specifier$/.test(node.type) && node.childForFieldName('body')) {
    const raw = node.childForFieldName('name');
    const name = raw && lastSegment(raw.text);
    return name ? { type: node.type === 'enum_specifier' ? 'type' : 'class', name } : null;
  }
  // Prototypes and pure virtual methods: the names other files see in a header.
  if (node.type === 'declaration' || node.type === 'field_declaration') {
    if (node.parent?.type === 'compound_statement') return null;
    const found = cppFunctionName(node);
    return found && { type: 'declaration', name: found.name };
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
  for (let node = pending.pop(); node; node = pending.pop()) {
    const found = describe(node, language);
    if (found) {
      const outer = language === 'py' && node.parent?.type === 'decorated_definition' ? node.parent : node;
      definitions.set(node.id, {
        isClass: found.type === 'class' || found.type === 'type',
        calls: new Set(),
        locals: new Set(),
        chunk: {
          ...found,
          content: found.type === 'class' ? classSkeleton(node) : content.slice(outer.startIndex, outer.endIndex),
          startLine: outer.startPosition.row + 1,
          endLine: outer.endPosition.row + 1,
          imports,
          calls: [],
        },
      });
    }
    pending.push(...node.namedChildren.reverse());
  }

  // A decorator belongs to what it decorates, although it sits beside it in the tree.
  const definitionAt = (node: Parser.SyntaxNode): Definition | undefined => {
    const target = node.type === 'decorated_definition' ? node.childForFieldName('definition') : node;
    return target ? definitions.get(target.id) : undefined;
  };
  for (const { node } of query(`${language}:local`, grammar, LOCAL_QUERY[language]).captures(tree.rootNode)) {
    for (let n = node.parent; n; n = n.parent) {
      const definition = definitionAt(n);
      if (!definition || definition.isClass) continue;
      definition.locals.add(node.text);
      break;
    }
  }

  const moduleCalls = new Set<string>();
  for (const { name: kind, node } of query(`${language}:reference`, grammar, REFERENCE_QUERY[language]).captures(tree.rootNode)) {
    const name = kind === 'qualified' ? lastSegment(node.text) : node.text.trim();
    if (!name || name.length < 2) continue;
    if ((kind === 'method' ? BUILTIN_METHODS : BUILTIN_FUNCTIONS)[language].has(name)) continue;

    let owner: Definition | null = null;
    const functions: Definition[] = [];
    for (let n = node.parent; n; n = n.parent) {
      const definition = definitionAt(n);
      if (!definition) continue;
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

  const chunks = [...definitions.values()].map(({ chunk, calls }) => ({ ...chunk, calls: [...calls] }));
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
