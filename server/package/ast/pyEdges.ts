import { availableMemory } from 'node:process';
import { env } from '../config/env';
import { EdgeCollector, type ParsedFile, type Target } from './edgeCollector';
import { isTestFile, languageOf } from './languages';
import { normalizePath } from './imports';
import { isCommonPythonMethod } from './nativeSymbols';
import { astParser } from './parser';
import { withPyright } from './pyright';
import type { RepoSourceFile, ResolvedSymbolEdge } from './tsEdges';

/** Below this much free memory Pyright is not started: running out would take the server with it. */
const MIN_FREE_MB = 700;
const MAX_HEAP_MB = 1536;
const METHODS = new Set(['method']);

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

/**
 * Who uses what in a repository's Python code, worked out by Pyright.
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

  const collector = new EdgeCollector(python, '.', {
    matchable: (c) => c.type === 'method' && !isCommonPythonMethod(c.name),
    isOpen: (c) => c.type === 'method' && /^\s*@(abc\.)?abstractmethod\b|\braise NotImplementedError\b/m.test(c.content),
  });
  /** pytest fixtures by file and name. */
  const fixtures = new Map<string, Target>();
  for (const { path, chunks } of python) {
    for (const chunk of chunks) {
      if (chunk.type === 'function' && /^@(pytest\.)?fixture\b/m.test(chunk.content)) {
        fixtures.set(`${normalizePath(path)}:${chunk.name}`, collector.target(path, chunk.symbol!)!);
      }
    }
  }

  const limits = {
    heapMb: Math.min(MAX_HEAP_MB, Math.floor(freeMb * 0.6)),
    timeoutMs: env.pythonAnalysisSeconds * 1000,
  };
  await withPyright(sources, importRoots([...sources.keys()]), limits, async (pyright) => {
    for (const { path, resolvedImports } of python) {
      const found = astParser.findPythonUses(sources.get(path)!, collector.names);
      if (isTestFile(path)) {
        // The nearest fixture with the parameter's name: this file, then conftest.py upwards.
        const conftests = resolvedImports.filter((key) => /(^|\/)conftest$/.test(key));
        const places = [normalizePath(path), ...conftests.sort((a, b) => b.length - a.length)];
        for (const use of found) {
          if (use.kind !== 'parameter') continue;
          const place = places.find((key) => fixtures.has(`${key}:${use.name}`));
          if (place) collector.connect(path, use, fixtures.get(`${place}:${use.name}`)!, 'call');
        }
      }
      const uses = found.flatMap((use) => (use.kind === 'parameter' ? [] : [{ ...use, kind: use.kind }]));
      if (uses.length === 0) continue;
      const answers = await pyright.define(path, uses);
      uses.forEach((use, i) => {
        const { locations, known } = answers[i]!;
        collector.addUse(path, use, collector.targetsAt(use.name, locations));
        if (!known && use.kind === 'use' && use.attribute) collector.addUnknown(path, use, METHODS);
      });
    }
  });
  return collector.finish();
}
