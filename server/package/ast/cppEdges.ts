import { availableMemory } from 'node:process';
import { availableParallelism } from 'node:os';
import { env } from '../config/env';
import { withClangd } from './clangd';
import { EdgeCollector, type ParsedFile, type Target } from './edgeCollector';
import { getExtension, languageOf } from './languages';
import { normalizePath } from './imports';
import { isCommonCppName, type CppUse } from './nativeSymbols';
import { astParser } from './parser';
import type { RepoSourceFile, ResolvedSymbolEdge } from './tsEdges';

/** Below this much free memory clangd is not started: running out would take the server with it. */
const MIN_FREE_MB = 700;
const MAX_INCLUDE_ROOTS = 80;
/** What `name(...)` can be, and what a plain `name` is worth matching to. */
const CALLABLE = new Set(['function', 'method', 'declaration', 'class']);
const TYPES = new Set(['class', 'type']);
const signature = (content: string) => content.split('{', 1)[0]!;

/**
 * The folders `#include` paths start from, worked out from the includes themselves: when
 * "kv/db.h" is found at include/kv/db.h, one of them is "include". Real build files would say the
 * same, but reading them means running the project's build.
 */
function includeRoots(files: readonly ParsedFile[]): string[] {
  const byKey = new Map<string, string[]>();
  for (const { path } of files) {
    const key = normalizePath(path);
    byKey.set(key, [...(byKey.get(key) ?? []), path]);
  }
  const counts = new Map<string, number>();
  for (const { chunks, resolvedImports } of files) {
    const targets = resolvedImports.flatMap((key) => byKey.get(key) ?? []);
    for (const spec of chunks[0]?.imports ?? []) {
      const wanted = spec.replace(/^["<]|[">]$/g, '');
      const target = targets.find((path) => path === wanted || path.endsWith(`/${wanted}`));
      if (!target) continue;
      const root = target.slice(0, target.length - wanted.length).replace(/\/$/, '');
      counts.set(root, (counts.get(root) ?? 0) + 1);
    }
  }
  return [...counts].sort((a, b) => b[1] - a[1]).slice(0, MAX_INCLUDE_ROOTS).map(([root]) => root);
}

/**
 * Who uses what in a repository's C and C++ code, worked out by clangd.
 *
 * Nothing is built, so some code can't be fully understood: generated headers, other libraries
 * and parts meant for another system. Calls there are matched by name and marked `maybe`.
 *
 * Returns null when clangd is switched off or there isn't enough memory for it. Throws when it
 * can't be started or didn't finish.
 */
export async function extractCppEdges(
  files: readonly RepoSourceFile[],
  parsed: readonly ParsedFile[],
): Promise<ResolvedSymbolEdge[] | null> {
  const sources = new Map(files.filter((f) => languageOf(f.path) === 'cpp').map((f) => [f.path, f.content]));
  const cpp = parsed.filter((f) => sources.has(f.path));
  if (cpp.length === 0) return [];
  if (env.cppAnalysis === 'off') return null;
  const freeMb = Math.floor(availableMemory() / 1024 / 1024);
  if (freeMb < MIN_FREE_MB) {
    console.warn(`[C++] Only ${freeMb} MB of memory is free and clangd needs ${MIN_FREE_MB}. Matching by name instead.`);
    return null;
  }

  const collector = new EdgeCollector(
    cpp,
    '::',
    {
      matchable: (c) => (CALLABLE.has(c.type) || TYPES.has(c.type)) && !isCommonCppName(c.name),
      isOpen: (c) => (c.type === 'method' || c.type === 'declaration') && /\b(virtual|override|final)\b/.test(signature(c.content)),
    },
  );
  const namePositions = new Map<string, Target>();
  for (const { path, chunks } of cpp) {
    for (const chunk of chunks) {
      if (chunk.nameColumn === undefined) continue;
      namePositions.set(`${path}:${chunk.nameLine}:${chunk.nameColumn}`, collector.target(path, chunk.symbol!)!);
    }
  }

  // A .h file doesn't say which language it is. C++ reads nearly all C, so C is the exception.
  const hasCpp = [...sources.keys()].some((f) => !/^\.[ch]$/.test(getExtension(f)));
  const isC = (file: string) => getExtension(file) === '.c' || (!hasCpp && getExtension(file) === '.h');

  const resolved: Array<{ file: string; use: CppUse; targets: Target[] }> = [];
  const jobs = Math.max(1, Math.min(4, availableParallelism(), Math.floor(freeMb / 500)));
  const project = { files: sources, includeRoots: includeRoots(cpp), isC };
  await withClangd(project, { timeoutMs: env.cppAnalysisSeconds * 1000, jobs }, async (clangd) => {
    const queue = [...cpp];
    const worker = async () => {
      for (let next = queue.shift(); next; next = queue.shift()) {
        const { path } = next;
        const uses = astParser.findCppUses(sources.get(path)!, collector.names);
        if (uses.length === 0) continue;
        const answers = await clangd.define(path, uses);
        uses.forEach((use, i) => {
          const { locations, known, guessed } = answers[i]!;
          const targets = collector.targetsAt(use.name, locations);
          const own = namePositions.get(`${path}:${use.line + 1}:${use.character}`);
          // Asked about its own name, clangd answers with the matching prototype or definition.
          if (own) targets.filter((t) => sameThing(own, t)).forEach((target) => collector.unite(own, target));
          else if (targets.length > 0 && !guessed) resolved.push({ file: path, use, targets });
          else if (guessed || !known) collector.addUnknown(path, use, use.call ? CALLABLE : TYPES);
        });
      }
    };
    await Promise.all(Array.from({ length: jobs }, worker));
  });

  for (const { file, use, targets } of resolved) {
    // clangd puts the function itself first and what may override it after.
    const direct = targets.filter((t) => sameThing(targets[0]!, t));
    collector.addUse(file, use, direct);
    for (const other of targets) if (!direct.includes(other)) collector.connect(file, use, other, 'maybe');
    if (use.creates !== 'no') {
      for (const target of direct) {
        const constructor = constructorOf(collector, target);
        if (constructor) collector.connect(file, use, constructor, use.creates === 'yes' ? 'call' : 'maybe');
      }
    }
  }
  return collector.finish();
}

/** `Get` in a header and `kv::DBImpl::Get` in a source file, but not `DB::Get` and `DBImpl::Get`. */
function sameThing(a: Target, b: Target): boolean {
  const [short, long] = a.symbol.length < b.symbol.length ? [a.symbol, b.symbol] : [b.symbol, a.symbol];
  return long === short || long.endsWith(`::${short}`);
}

function constructorOf(collector: EdgeCollector, target: Target): Target | undefined {
  if (target.type !== 'class') return undefined;
  const name = target.symbol.slice(target.symbol.lastIndexOf(':') + 1);
  return collector.target(target.file, `${target.symbol}::${name}`);
}
