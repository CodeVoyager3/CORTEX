import { availableMemory } from 'node:process';
import { env } from '../config/env';
import { MODULE_SYMBOL, isTestFile, languageOf } from './languages';
import { normalizePath } from './imports';
import { reachableFrom } from './nativeImpact';
import { isCommonPythonMethod, type PythonUse } from './nativeSymbols';
import { astParser, type CodeChunk } from './parser';
import { withPyright } from './pyright';
import type { RepoSourceFile, ResolvedSymbolEdge } from './tsEdges';

export interface ParsedFile {
  path: string;
  chunks: CodeChunk[];
  resolvedImports: string[];
}

/** Below this much free memory Pyright is not started: running out would take the server with it. */
const MIN_FREE_MB = 700;
const MAX_HEAP_MB = 1536;
/** `x.save()` with an unknown `x` is only worth mentioning when few things it could mean exist. */
const MAX_POSSIBLE_TARGETS = 3;
const MAX_OVERRIDES = 20;

/** Folders imports are written from, such as "backend" for `backend/app/__init__.py`. */
function importRoots(paths: readonly string[]): string[] {
  const packages = new Set(
    paths.filter((p) => /(^|\/)__init__\.py$/.test(p)).map((p) => p.split('/').slice(0, -1).join('/')),
  );
  const parentOf = (dir: string) => dir.split('/').slice(0, -1).join('/');
  const roots = new Set<string>();
  for (const dir of packages) {
    if (dir && parentOf(dir) && !packages.has(parentOf(dir))) roots.add(parentOf(dir));
  }
  return [...roots].slice(0, 50);
}

interface Target {
  file: string;
  symbol: string;
  line: number;
}
const keyOf = (t: { file: string; symbol: string }) => `${t.file}\0${t.symbol}`;

/**
 * Who uses what in a repository's Python code, worked out by Pyright.
 *
 * - `call` and `import` edges are certain.
 * - `maybe` edges are what Python only decides while running: a call that could reach an
 *   overriding method, or a method of an object whose type can't be known.
 *
 * Returns null when Pyright is switched off or there isn't enough memory for it. Throws when it
 * was started and didn't finish.
 */
export async function extractPythonEdges(
  files: readonly RepoSourceFile[],
  parsed: readonly ParsedFile[],
): Promise<ResolvedSymbolEdge[] | null> {
  const sources = new Map(files.filter((f) => languageOf(f.path) === 'py').map((f) => [f.path, f.content]));
  const python = parsed.filter((f) => sources.has(f.path));
  if (python.length === 0) return [];
  if (env.pythonAnalysis === 'off') return null;
  const freeMb = Math.floor(availableMemory() / 1024 / 1024);
  if (freeMb < MIN_FREE_MB) {
    console.warn(`[Python] Only ${freeMb} MB of memory is free and Pyright needs ${MIN_FREE_MB}. Matching by name instead.`);
    return null;
  }

  // Everything other code can refer to, by the line its name is on.
  const definedAt = new Map<string, Target>();
  const byName = new Map<string, Map<string, Target>>();
  const names = new Set<string>();
  /** pytest fixtures by file and name. */
  const fixtures = new Map<string, Target>();
  for (const { path, chunks } of python) {
    for (const chunk of chunks) {
      if (!chunk.symbol || !chunk.nameLine) continue;
      const target = { file: path, symbol: chunk.symbol, line: chunk.startLine };
      definedAt.set(`${path}:${chunk.nameLine}:${chunk.name}`, target);
      names.add(chunk.name);
      if (chunk.type === 'function' && /^@(pytest\.)?fixture\b/m.test(chunk.content)) {
        fixtures.set(`${normalizePath(path)}:${chunk.name}`, target);
      }
      if (chunk.type === 'method' && !isCommonPythonMethod(chunk.name)) {
        if (!byName.has(chunk.name)) byName.set(chunk.name, new Map());
        byName.get(chunk.name)!.set(keyOf(target), target);
      }
    }
  }

  const edges = new Map<string, ResolvedSymbolEdge>();
  const strength = { call: 0, import: 1, maybe: 2 } as const;
  const connect = (file: string, from: string, line: number, to: Target, kind: ResolvedSymbolEdge['kind']) => {
    if (file === to.file && from === to.symbol) return;
    const key = `${file}\0${from}\0${keyOf(to)}`;
    const existing = edges.get(key);
    if (existing && strength[existing.kind] <= strength[kind]) return;
    edges.set(key, {
      fromFile: file, fromSymbol: from, fromLine: line,
      toFile: to.file, toSymbol: to.symbol, toLine: to.line, kind,
    });
  };

  const parents = new Map<string, Target[]>();
  const calls: Array<{ file: string; use: PythonUse; target: Target }> = [];
  const unknown: Array<{ file: string; use: PythonUse }> = [];

  const limits = {
    heapMb: Math.min(MAX_HEAP_MB, Math.floor(freeMb * 0.6)),
    timeoutMs: env.pythonAnalysisSeconds * 1000,
  };
  await withPyright(sources, importRoots([...sources.keys()]), limits, async (pyright) => {
    for (const { path, resolvedImports } of python) {
      const found = astParser.findPythonUses(sources.get(path)!, names);
      if (isTestFile(path)) {
        // The nearest fixture with the parameter's name: this file, then conftest.py upwards.
        const conftests = resolvedImports.filter((key) => /(^|\/)conftest$/.test(key));
        const places = [normalizePath(path), ...conftests.sort((a, b) => b.length - a.length)];
        for (const use of found) {
          if (use.kind !== 'parameter') continue;
          const place = places.find((key) => fixtures.has(`${key}:${use.name}`));
          if (place) connect(path, use.from, use.line + 1, fixtures.get(`${place}:${use.name}`)!, 'call');
        }
      }
      const uses = found.filter((use) => use.kind !== 'parameter');
      if (uses.length === 0) continue;
      const answers = await pyright.define(path, uses);
      uses.forEach((use, i) => {
        const { locations, known } = answers[i]!;
        const targets = new Map<string, Target>();
        for (const { file, line } of locations) {
          const target = definedAt.get(`${file}:${line + 1}:${use.name}`);
          if (target) targets.set(keyOf(target), target);
        }
        for (const target of targets.values()) {
          if (use.kind === 'base') {
            const child = keyOf({ file: path, symbol: use.from });
            parents.set(child, [...(parents.get(child) ?? []), target]);
          }
          connect(path, use.from, use.line + 1, target, use.kind === 'import' ? 'import' : 'call');
          if (use.kind === 'use') calls.push({ file: path, use, target });
        }
        if (!known && use.kind === 'use' && use.attribute) unknown.push({ file: path, use });
      });
    }
  });

  // Calling Animal.speak may run Dog.speak.
  const children = new Map<string, Target[]>();
  const classes = [...definedAt.values()];
  const classByKey = new Map(classes.map((t) => [keyOf(t), t]));
  for (const [child, bases] of parents) {
    const target = classByKey.get(child);
    if (target) for (const base of bases) children.set(keyOf(base), [...(children.get(keyOf(base)) ?? []), target]);
  }
  const overridesOf = (target: Target): Target[] => {
    const dot = target.symbol.lastIndexOf('.');
    const method = target.symbol.slice(dot + 1);
    if (dot === -1 || /^__\w+__$/.test(method)) return [];
    const found: Target[] = [];
    const queue = [keyOf({ file: target.file, symbol: target.symbol.slice(0, dot) })];
    const seen = new Set(queue);
    for (const key of queue) {
      for (const child of children.get(key) ?? []) {
        const childKey = keyOf(child);
        if (seen.has(childKey)) continue;
        seen.add(childKey);
        queue.push(childKey);
        const override = classByKey.get(keyOf({ file: child.file, symbol: `${child.symbol}.${method}` }));
        if (override) found.push(override);
      }
    }
    return found.length <= MAX_OVERRIDES ? found : [];
  };
  const overrides = new Map<string, Target[]>();
  for (const { file, use, target } of calls) {
    const key = keyOf(target);
    if (!overrides.has(key)) overrides.set(key, overridesOf(target));
    for (const override of overrides.get(key)!) connect(file, use.from, use.line + 1, override, 'maybe');
  }

  // An object of unknown type: any method with that name the file could have got hold of.
  const importsOf = new Map(python.map((f) => [normalizePath(f.path), f.resolvedImports]));
  const visible = new Map<string, Set<string>>();
  for (const { file, use } of unknown) {
    const candidates = byName.get(use.name);
    if (!candidates || candidates.size > MAX_POSSIBLE_TARGETS) continue;
    if (!visible.has(file)) visible.set(file, reachableFrom(normalizePath(file), (key) => importsOf.get(key) ?? []));
    for (const target of candidates.values()) {
      if (visible.get(file)!.has(normalizePath(target.file))) connect(file, use.from, use.line + 1, target, 'maybe');
    }
  }

  // A file that uses something doesn't also need to be listed for importing it.
  const used = new Set<string>();
  for (const e of edges.values()) if (e.kind === 'call') used.add(`${e.fromFile}\0${e.toFile}\0${e.toSymbol}`);
  const result = [...edges.values()].filter(
    (e) => e.kind !== 'import' || !used.has(`${e.fromFile}\0${e.toFile}\0${e.toSymbol}`),
  );

  // Importing a file runs its top-level code.
  const pathOf = new Map(python.map((f) => [normalizePath(f.path), f.path]));
  for (const { path, resolvedImports } of python) {
    for (const key of resolvedImports) {
      const target = pathOf.get(key);
      if (!target) continue;
      result.push({
        fromFile: path, fromSymbol: MODULE_SYMBOL, fromLine: 1,
        toFile: target, toSymbol: MODULE_SYMBOL, toLine: 1, kind: 'import',
      });
    }
  }
  return result;
}
