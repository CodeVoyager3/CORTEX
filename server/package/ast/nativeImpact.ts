import { normalizePath } from './imports';
import { MODULE_SYMBOL, languageOf, type Language } from './languages';
import type { CodeChunk } from './parser';

/** What a change to Python or C/C++ code touches, and who depends on it. */

interface LineRange {
  startLine: number;
  endLine: number;
}

/**
 * Lines that can't affect other files when they sit outside functions and classes: blanks,
 * comments, docstrings, imports, include guards and closing brackets.
 */
function inertLines(language: Language, filePath: string, content: string): Set<number> {
  const inert = new Set<number>();
  // What a package's `__init__.py` imports is what it offers to others.
  const importsMatter = filePath.endsWith('__init__.py');
  let closing: string | null = null;

  content.split('\n').forEach((line, index) => {
    const text = line.trim();
    const skip = () => inert.add(index + 1);
    if (closing) {
      skip();
      if (text.includes(closing)) closing = null;
      return;
    }
    if (text === '' || /^[)\]};,]+$/.test(text)) return void skip();
    if (language === 'py') {
      const quote = /^[rRbBuU]?("""|''')/.exec(text);
      if (quote) {
        skip();
        if (!text.slice(quote[0].length).includes(quote[1]!)) closing = quote[1]!;
      } else if (text.startsWith('#')) skip();
      else if (!importsMatter && /^(import\s|from\s+\S+\s+import\b)/.test(text)) {
        skip();
        if (text.includes('(') && !text.includes(')')) closing = ')';
      }
    } else if (text.startsWith('/*')) {
      skip();
      if (!text.includes('*/')) closing = '*/';
    } else if (
      /^(\/\/|#\s*(include|pragma|ifn?def|if|else|elif|endif)\b|(inline\s+)?namespace\b|using\s+namespace\b|extern\s+"C"\s*\{?$)/.test(text)
    ) {
      skip();
    }
  });
  return inert;
}

/**
 * Names changed by editing `changed` lines. A line inside a function changes that function, and
 * the class around it only when it is a constructor or another method Python calls for you.
 */
export function findChangedNativeSymbols(
  filePath: string,
  content: string,
  chunks: readonly CodeChunk[],
  changed: readonly LineRange[],
): string[] {
  const language = languageOf(filePath);
  if (language === null) return [];
  const definitions = chunks.filter((c) => c.type !== 'module');
  const inert = inertLines(language, filePath, content);
  const lineCount = content.split('\n').length;
  const names = new Set<string>();

  for (const range of changed) {
    for (let line = range.startLine; line <= Math.min(range.endLine, lineCount); line++) {
      const around = definitions.filter((c) => c.startLine <= line && c.endLine >= line);
      const isType = (c: CodeChunk) => c.type === 'class' || c.type === 'type';
      const isVariable = (c: CodeChunk) => c.type === 'variable' || c.type === 'field';
      const variables = around.filter(isVariable);
      const functions = around.filter((c) => !isType(c) && !isVariable(c));
      const types = around.filter(isType);
      [...functions, ...variables].forEach((c) => names.add(c.symbol ?? c.name));
      if (types.length > 0 && (functions.length === 0 || functions.some((c) => /^__\w+__$/.test(c.name)))) {
        const type = types.reduce((a, b) => (b.startLine >= a.startLine ? b : a));
        names.add(type.symbol ?? type.name);
      }
      if (around.length === 0 && !inert.has(line)) names.add(MODULE_SYMBOL);
    }
  }
  return [...names];
}

export interface GraphChunk {
  id: string;
  filePath: string;
  symbolName: string;
  nodeType: string;
  startLine: number;
  imports: string[];
  resolvedImports: string[];
  calls: string[];
}

export interface NativeImpact {
  chunk: GraphChunk;
  hop: number;
  /** `import`: the file depends on the changed code without naming a function that uses it. */
  kind: 'call' | 'import';
  via: string | null;
}

const MAX_HOPS = 3;

/** `start` and everything that can be reached from it. */
export function reachableFrom(start: string, next: (key: string) => Iterable<string>): Set<string> {
  const seen = new Set([start]);
  for (const key of seen) for (const other of next(key)) seen.add(other);
  return seen;
}

/**
 * Finds up to three levels of dependents by name, but only in files of the same language that can
 * see the changed file through their imports. Two unrelated functions sharing a name stay apart.
 */
export function traceNativeImpact(
  chunks: readonly GraphChunk[],
  changedFiles: readonly string[],
  symbolsOf: (file: string) => readonly string[],
): NativeImpact[] {
  const callers = new Map<string, GraphChunk[]>();
  const importers = new Map<string, Set<string>>();
  const importsOf = new Map<string, readonly string[]>();
  const declaredIn = new Map<string, Set<string>>();
  const chunksOfKey = new Map<string, GraphChunk[]>();
  const push = <K, V>(map: Map<K, V[]>, key: K, value: V) => {
    const list = map.get(key);
    if (list) list.push(value);
    else map.set(key, [value]);
  };
  const add = <K, V>(map: Map<K, Set<V>>, key: K, value: V) => {
    const set = map.get(key);
    if (set) set.add(value);
    else map.set(key, new Set([value]));
  };

  for (const chunk of chunks) {
    const key = normalizePath(chunk.filePath);
    push(chunksOfKey, key, chunk);
    for (const name of chunk.calls) push(callers, name, chunk);
    if (chunk.nodeType === 'declaration') add(declaredIn, chunk.symbolName, key);
    if (chunk.nodeType === 'module') {
      // A header and its source file share a key, so their links are combined.
      importsOf.set(key, [...(importsOf.get(key) ?? []), ...chunk.resolvedImports]);
      for (const target of chunk.resolvedImports) add(importers, target, key);
    }
  }
  // Repositories read before imports were linked have no file rows: fall back to names alone.
  const linked = importsOf.size > 0;

  const cache = new Map<string, Set<string>>();
  /** Every file that can see `key`, directly or through others. */
  const viewers = (key: string): Set<string> => {
    let seen = cache.get(key);
    if (!seen) cache.set(key, (seen = reachableFrom(key, (k) => importers.get(k) ?? [])));
    return seen;
  };
  /** Files to look from: the definition, plus headers it includes that declare the same name. */
  const origins = (key: string, name: string): string[] => {
    const declarers = declaredIn.get(name);
    if (!declarers) return [key];
    const included = reachableFrom(key, (k) => importsOf.get(k) ?? []);
    return [key, ...[...declarers].filter((d) => d !== key && included.has(d))];
  };

  const changedKeys = new Set(changedFiles.map(normalizePath));
  const isChanged = (chunk: GraphChunk) => changedFiles.includes(chunk.filePath);
  const found = new Map<string, NativeImpact>();
  const visited = new Set<string>();
  let frontier: Array<{ file: string; name: string }> = [];

  for (const file of changedFiles) {
    const key = normalizePath(file);
    const names = symbolsOf(file);
    const kinds = new Map<string, boolean>();
    for (const c of chunksOfKey.get(key) ?? []) {
      kinds.set(c.symbolName, (kinds.get(c.symbolName) ?? true) && c.nodeType === 'field');
    }
    for (const name of names) {
      // A field is never called, and its class is among the names already.
      if (name === MODULE_SYMBOL || kinds.get(name)) continue;
      visited.add(`${file}::${name}`);
      frontier.push({ file, name });
    }

    // Top-level code changed (a constant, a macro), or nothing specific was found: everything that
    // imports the file. Otherwise only files that import a changed name directly, even if no
    // function there uses it.
    const constants = new Set(
      chunksOfKey.get(key)?.filter((c) => c.nodeType === 'variable' && c.filePath === file).map((c) => c.symbolName),
    );
    const wholeFile = names.length === 0 || names.some((name) => name === MODULE_SYMBOL || constants.has(name));
    for (const importer of importers.get(key) ?? []) {
      const row = chunksOfKey.get(importer)?.find((c) => c.nodeType === 'module' && c.resolvedImports.includes(key));
      if (!row || changedKeys.has(importer) || languageOf(row.filePath) !== languageOf(file)) continue;
      if (wholeFile || row.imports.some((spec) => names.includes(spec.slice(spec.lastIndexOf('.') + 1)))) {
        found.set(row.id, { chunk: row, hop: 1, kind: 'import', via: null });
      }
    }
  }

  for (let hop = 1; hop <= MAX_HOPS && frontier.length > 0; hop++) {
    const next: typeof frontier = [];
    for (const { file, name } of frontier) {
      const candidates = callers.get(name);
      if (!candidates) continue;
      const sources = linked ? origins(normalizePath(file), name).map(viewers) : [];
      for (const chunk of candidates) {
        if (languageOf(chunk.filePath) !== languageOf(file)) continue;
        if (linked && !sources.some((seen) => seen.has(normalizePath(chunk.filePath)))) continue;
        const id = `${chunk.filePath}::${chunk.symbolName}`;
        if (visited.has(id)) continue;
        visited.add(id);
        if (!isChanged(chunk)) found.set(chunk.id, { chunk, hop, kind: 'call', via: hop > 1 ? name : null });
        if (chunk.symbolName !== MODULE_SYMBOL) next.push({ file: chunk.filePath, name: chunk.symbolName });
      }
    }
    frontier = next;
  }

  // "This file imports it" adds nothing once a function in that file is listed as calling it.
  const called = new Set([...found.values()].filter((f) => f.kind === 'call' && f.hop === 1).map((f) => f.chunk.filePath));
  return [...found.values()].filter((f) => f.kind === 'call' || !called.has(f.chunk.filePath));
}
