import Parser from 'tree-sitter';
import JavaScript from 'tree-sitter-javascript';
import TypeScript from 'tree-sitter-typescript';
import Python from 'tree-sitter-python';
import Cpp from 'tree-sitter-cpp';
import { isJsFamily, languageOf, type Language } from './languages';
import { extractNativeChunks, findPythonUses, findCppUses, hideCppMacros, type CppUse, type NativeLanguage, type PythonUse } from './nativeSymbols';

// 1. Define the shape of the data your worker expects
export interface CodeChunk {
  type: string;
  name: string;
  content: string;
  startLine: number;
  endLine: number;
  imports: string[];
  calls: string[];
  /**
   * The name to report a change under, when it isn't simply `name`: `Session.send` for a Python
   * method, and the outer function for one defined inside it.
   */
  symbol?: string;
  /** Line of the name itself, which is below `startLine` when there are decorators. */
  nameLine?: number;
  /** Zero-based column of the name (C and C++). */
  nameColumn?: number;
}

const BUILTIN_CALLEE_IGNORE = new Set([
  // JS/TS Array, String, Object, Promise, Map, Set, Console, JSON, Math
  'map', 'filter', 'reduce', 'forEach', 'find', 'findIndex', 'some', 'every', 'includes', 'indexOf',
  'slice', 'splice', 'push', 'pop', 'shift', 'unshift', 'join', 'split', 'trim', 'replace', 'replaceAll',
  'toLowerCase', 'toUpperCase', 'startsWith', 'endsWith', 'match', 'matchAll', 'substring', 'charAt',
  'keys', 'values', 'entries', 'assign', 'freeze', 'from', 'isArray', 'get', 'set', 'has', 'add', 'delete', 'clear',
  'resolve', 'reject', 'all', 'allSettled', 'race', 'then', 'catch', 'finally',
  'log', 'warn', 'error', 'info', 'debug', 'stringify', 'parse',
  'max', 'min', 'round', 'floor', 'ceil', 'abs', 'random', 'now', 'toString', 'valueOf',
  'Number', 'String', 'Boolean', 'Array', 'Object', 'Set', 'Map', 'Date', 'RegExp', 'Error',
  // Express / HTTP / React / Prisma boilerplate
  'status', 'json', 'send', 'end', 'next', 'use', 'listen',
  'useState', 'useEffect', 'useCallback', 'useMemo', 'useRef', 'useContext',
  'findMany', 'findUnique', 'findFirst', 'createMany', 'updateMany', 'deleteMany', 'upsert',
]);

/** True for names too common to say anything. Python and C++ names were already filtered when read. */
export function isIgnoredCallee(name: string, filePath: string): boolean {
  return isJsFamily(languageOf(filePath)) && BUILTIN_CALLEE_IGNORE.has(name);
}

type LangKey = Language;
type JsLangKey = Exclude<LangKey, NativeLanguage>;

const SYMBOL_QUERY_STRINGS: Record<JsLangKey, string> = {
  js: `
    (function_declaration name: (identifier) @name) @function
    (variable_declarator name: (identifier) @name value: [(arrow_function) (function_expression)]) @function
    (method_definition name: (property_identifier) @name) @method
    (class_declaration name: (identifier) @name) @class
  `,
  ts: `
    (function_declaration name: (identifier) @name) @function
    (variable_declarator name: (identifier) @name value: [(arrow_function) (function_expression)]) @function
    (method_definition name: (property_identifier) @name) @method
    (class_declaration name: (type_identifier) @name) @class
    (interface_declaration name: (type_identifier) @name) @interface
    (type_alias_declaration name: (type_identifier) @name) @type
  `,
  tsx: `
    (function_declaration name: (identifier) @name) @function
    (variable_declarator name: (identifier) @name value: [(arrow_function) (function_expression)]) @function
    (method_definition name: (property_identifier) @name) @method
    (class_declaration name: (type_identifier) @name) @class
    (interface_declaration name: (type_identifier) @name) @interface
    (type_alias_declaration name: (type_identifier) @name) @type
  `,
};

const CALL_QUERY_STRINGS: Record<JsLangKey, string> = {
  js: `
    (call_expression function: (identifier) @callee)
    (call_expression
      function: (member_expression property: (property_identifier) @callee))
  `,
  ts: `
    (call_expression function: (identifier) @callee)
    (call_expression
      function: (member_expression property: (property_identifier) @callee))
  `,
  tsx: `
    (call_expression function: (identifier) @callee)
    (call_expression
      function: (member_expression property: (property_identifier) @callee))
  `,
};

const IMPORT_QUERY_STRINGS: Record<JsLangKey, string> = {
  js: `
    (import_statement source: (string (string_fragment) @module))
    (call_expression
      function: (identifier) @require (#eq? @require "require")
      arguments: (arguments (string (string_fragment) @module)))
  `,
  ts: `
    (import_statement source: (string (string_fragment) @module))
    (call_expression
      function: (identifier) @require (#eq? @require "require")
      arguments: (arguments (string (string_fragment) @module)))
  `,
  tsx: `
    (import_statement source: (string (string_fragment) @module))
    (call_expression
      function: (identifier) @require (#eq? @require "require")
      arguments: (arguments (string (string_fragment) @module)))
  `,
};

export class ASTParser {
  private parser: Parser;
  private symbolQueries = new Map<LangKey, Parser.Query>();
  private callQueries = new Map<LangKey, Parser.Query>();
  private importQueries = new Map<LangKey, Parser.Query>();

  constructor() {
    console.log('Booting up Multi-Language AST Parser...');
    this.parser = new Parser();
  }

  private getLanguageConfig(extension: string): { langKey: LangKey; language: any } | null {
    const langKey = languageOf(extension);
    if (!langKey) return null;
    const language = { js: JavaScript, ts: TypeScript.typescript, tsx: TypeScript.tsx, py: Python, cpp: Cpp }[langKey];
    return { langKey, language };
  }

  private resolveLangKey(language: any): JsLangKey | null {
    if (language === JavaScript) return 'js';
    if (language === TypeScript.typescript) return 'ts';
    if (language === TypeScript.tsx) return 'tsx';
    return null;
  }

  private getSymbolQuery(langKey: JsLangKey, language: any): Parser.Query {
    let q = this.symbolQueries.get(langKey);
    if (!q) {
      q = new Parser.Query(language, SYMBOL_QUERY_STRINGS[langKey]);
      this.symbolQueries.set(langKey, q);
    }
    return q;
  }

  private getCallQuery(langKey: JsLangKey, language: any): Parser.Query {
    let q = this.callQueries.get(langKey);
    if (!q) {
      q = new Parser.Query(language, CALL_QUERY_STRINGS[langKey]);
      this.callQueries.set(langKey, q);
    }
    return q;
  }

  private getImportQuery(langKey: JsLangKey, language: any): Parser.Query {
    let q = this.importQueries.get(langKey);
    if (!q) {
      q = new Parser.Query(language, IMPORT_QUERY_STRINGS[langKey]);
      this.importQueries.set(langKey, q);
    }
    return q;
  }

  /**
   * Strips method bodies from a class node so `@class` chunks store only
   * the class header, fields, and method signatures — preventing double-indexing
   * of methods that are already captured individually as `@method` chunks.
   */
  private buildClassSkeleton(
    classNode: Parser.SyntaxNode,
    fileContent: string,
    langKey: LangKey,
  ): string {
    const bodyRanges: Array<{ start: number; end: number; placeholder: string }> = [];
    const stack: Parser.SyntaxNode[] = [...classNode.namedChildren];

    while (stack.length > 0) {
      const curr = stack.pop()!;
      if (
        (langKey === 'js' || langKey === 'ts' || langKey === 'tsx') &&
        curr.type === 'method_definition'
      ) {
        const body = curr.childForFieldName('body');
        if (body) {
          bodyRanges.push({ start: body.startIndex, end: body.endIndex, placeholder: '{ /* ... */ }' });
        }
        continue;
      }
      if (langKey === 'py' && curr.type === 'function_definition') {
        const body = curr.childForFieldName('body');
        if (body) {
          bodyRanges.push({ start: body.startIndex, end: body.endIndex, placeholder: '...' });
        }
        continue;
      }
      if (langKey === 'cpp' && curr.type === 'function_definition') {
        const body = curr.childForFieldName('body');
        if (body) {
          bodyRanges.push({ start: body.startIndex, end: body.endIndex, placeholder: '{ /* ... */ }' });
        }
        continue;
      }
      for (const child of curr.namedChildren) {
        stack.push(child);
      }
    }

    if (bodyRanges.length === 0) {
      return fileContent.slice(classNode.startIndex, classNode.endIndex);
    }

    bodyRanges.sort((a, b) => a.start - b.start);

    let result = '';
    let cursor = classNode.startIndex;
    for (const range of bodyRanges) {
      if (range.start < cursor) continue;
      result += fileContent.slice(cursor, range.start) + range.placeholder;
      cursor = range.end;
    }
    result += fileContent.slice(cursor, classNode.endIndex);
    return result;
  }

  /**
   * Parses a source file and extracts top-level functions, methods, and classes
   * as structured CodeChunk objects, complete with line numbers and imports.
   *
   * `calls` stores symbol names this chunk *calls* (outgoing edges). Blast-radius
   * queries find dependents via `calls: { hasSome: modifiedSymbols }`.
   */
  public parseFile(filePath: string, fileContent: string, extension: string): CodeChunk[] {
    const chunks: CodeChunk[] = [];

    const config = this.getLanguageConfig(extension);
    if (!config) {
      console.warn(`Unsupported extension: ${extension}`);
      return [];
    }

    const { langKey, language } = config;

    // Step 2: Parse the syntax tree
    this.parser.setLanguage(language);
    const tree = this.parser.parse(langKey === 'cpp' ? hideCppMacros(fileContent) : fileContent);

    if (langKey === 'py' || langKey === 'cpp') {
      return extractNativeChunks(tree, fileContent, langKey, language, (node) =>
        this.buildClassSkeleton(node, fileContent, langKey),
      );
    }

    // Step 3: Run the cached query against the AST
    const query = this.getSymbolQuery(langKey, language);
    const matches = query.matches(tree.rootNode);

    // Step 4: Extract imports once for the whole file (blast radius context)
    const imports = this.extractImports(tree, language);

    // Step 5: Loop through matches and build CodeChunk objects
    for (const match of matches) {
      let outerNode: Parser.SyntaxNode | null = null;
      let nameNode: Parser.SyntaxNode | null = null;
      let nodeType = '';

      for (const capture of match.captures) {
        if (['function', 'method', 'class', 'interface', 'type'].includes(capture.name)) {
          outerNode = capture.node;
          nodeType = capture.name; // 'function' | 'method' | 'class' | 'interface' | 'type'
        } else if (capture.name === 'name') {
          nameNode = capture.node;
        }
      }

      if (!outerNode || !nameNode) continue;

      // Step 6: Pull line numbers from Tree-Sitter positions (0-indexed -> 1-indexed)
      const startLine = outerNode.startPosition.row + 1;
      const endLine = outerNode.endPosition.row + 1;

      // Skip trivial 1-2 line getters/helpers unless they are top-level functions or type declarations
      if (
        endLine - startLine < 2 &&
        nodeType !== 'function' &&
        nodeType !== 'interface' &&
        nodeType !== 'type'
      ) {
        continue;
      }

      // Step 7: Slice source text (deduplicating method bodies for @class chunks)
      const content =
        nodeType === 'class'
          ? this.buildClassSkeleton(outerNode, fileContent, langKey)
          : fileContent.slice(outerNode.startIndex, outerNode.endIndex);

      // Step 8: Collect callee symbols for functions/methods (class method calls live on @method chunks)
      const calls =
        nodeType === 'class' || nodeType === 'interface' || nodeType === 'type'
          ? []
          : this.extractCalls(outerNode, language, nameNode.text);

      chunks.push({
        type: nodeType,
        name: nameNode.text,
        content,
        startLine,
        endLine,
        imports,
        calls,
      });
    }

    return chunks;
  }

  /** Every place a Python file uses one of `names`. */
  public findPythonUses(content: string, names: ReadonlySet<string>): PythonUse[] {
    this.parser.setLanguage(Python as any);
    return findPythonUses(this.parser.parse(content), names);
  }

  /** Every place a C or C++ file mentions one of `names`, declarations included. */
  public findCppUses(content: string, names: ReadonlySet<string>): CppUse[] {
    this.parser.setLanguage(Cpp as any);
    return findCppUses(this.parser.parse(hideCppMacros(content)), names);
  }

  /**
   * Extracts callee symbol names from a chunk's AST subtree.
   * Stored in CodeChunk.calls so blast-radius can find "who calls X"
   * via chunks whose calls list contains X.
   */
  public extractCalls(
    node: Parser.SyntaxNode,
    language: any,
    selfName: string,
  ): string[] {
    const langKey = this.resolveLangKey(language);
    if (!langKey) return [];

    const callees = new Set<string>();

    try {
      const callQuery = this.getCallQuery(langKey, language);
      const callMatches = callQuery.matches(node);

      for (const match of callMatches) {
        for (const capture of match.captures) {
          if (capture.name !== 'callee') continue;
          const name = capture.node.text.trim();
          if (!name || name.length < 2 || name === selfName || BUILTIN_CALLEE_IGNORE.has(name)) continue;
          callees.add(name);
        }
      }
    } catch (err) {
      console.error('extractCalls query failed:', err);
    }

    return Array.from(callees);
  }

  /**
   * Extracts all import/require statements from the parsed tree.
   * This powers the "Blast Radius" feature: it shows
   * every external file a module depends on.
   */
  public extractImports(tree: Parser.Tree, language: any): string[] {
    const langKey = this.resolveLangKey(language);
    if (!langKey) return [];

    const importedModules: string[] = [];

    try {
      const importQuery = this.getImportQuery(langKey, language);
      const importMatches = importQuery.matches(tree.rootNode);

      for (const match of importMatches) {
        for (const capture of match.captures) {
          if (capture.name === 'module') {
            const moduleText = capture.node.text.trim();
            if (moduleText && !importedModules.includes(moduleText)) {
              importedModules.push(moduleText);
            }
          }
        }
      }
    } catch (err) {
      console.error('extractImports query failed:', err);
    }

    return importedModules;
  }
}

export const astParser = new ASTParser();
