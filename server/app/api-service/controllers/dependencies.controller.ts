import crypto from 'node:crypto';
import type { Request, Response } from 'express';
import type { Prisma } from '@prisma/client';
import { prisma } from '../../../package/db/prisma';
import { cacheGetJson, cacheSetJson } from '../../../package/cache/redis';
import { isIgnoredCallee } from '../../../package/ast/parser';
import { MODULE_SYMBOL, isJsFamily, isTestFile as isTestFilePath, languageOf } from '../../../package/ast/languages';
import { normalizePath, resolveImportSpecifier } from '../../../package/ast/imports';
import {
  blastRadiusService,
  computeBlastRiskScore,
} from '../../worker-service/services/blastRadius.service';
import { buildRepoAccessWhere } from '../middleware/auth';

const MAX_MATCHING_CHUNKS = 20;
const MAX_DEPENDENCIES = 50;
/** As many as a graph can show and still be read. */
const MAX_AFFECTED = 150;

/** "Class.method" and "Class::method" without the class. */
const bareName = (symbol: string): string => symbol.replace(/^.*(?:\.|::)(?=[^.:])/, '');

function isEntrypointFile(filePath: string): boolean {
  return /(^|\/)(index|main|app|page|layout|route|server|worker)\.[jt]sx?$|\/routes\//i.test(
    filePath,
  );
}

function detectIoBoundaries(content: string): string[] {
  const boundaries = new Set<string>();
  const prismaMatches = content.matchAll(/\bprisma\.([a-zA-Z0-9_]+)\b/g);
  for (const m of prismaMatches) {
    if (m[1]) boundaries.add(`prisma.${m[1]}`);
  }
  if (/\bfetch\s*\(/.test(content)) boundaries.add('fetch()');
  if (/\baxios\b/.test(content)) boundaries.add('axios');
  if (/\bpinecone\b/i.test(content)) boundaries.add('Pinecone Vector');
  if (/\bboss\.send\b|\bQueue\b/.test(content)) boundaries.add('pg-boss Queue');
  return [...boundaries].slice(0, 8);
}

/**
 * GET /api/dependencies?symbol=&repoId=&file=
 *
 * Cross-references AST call edges against verified repository CodeChunk symbols,
 * resolves internal file imports, detects DB/external I/O boundaries, and computes
 * the 3-hop Blast Radius + Risk Score.
 */
export async function getDependencies(req: Request, res: Response): Promise<void> {
  try {
    const symbol = typeof req.query.symbol === 'string' ? req.query.symbol.trim() : '';
    const repoId =
      typeof req.query.repoId === 'string' && req.query.repoId ? req.query.repoId : undefined;
    const file = typeof req.query.file === 'string' && req.query.file ? req.query.file : undefined;

    if (!symbol) {
      res.status(400).json({ error: 'The symbol query parameter is required.' });
      return;
    }

    const accessibleRepos = await prisma.repository.findMany({
      where: {
        AND: [
          buildRepoAccessWhere(req),
          ...(repoId ? [{ id: repoId }] : []),
        ],
      },
      select: { id: true },
    });
    const allowedRepoIds = accessibleRepos.map((r) => r.id);
    if (allowedRepoIds.length === 0) {
      res.json({ found: false, target_entity: symbol, matches: [], dependencies: [] });
      return;
    }

    // Header prototypes only help with matching; the definition is what people look for.
    const scope = { repositoryId: { in: allowedRepoIds }, nodeType: { notIn: ['declaration', 'variable', 'field'] } };

    const select = {
      id: true,
      repositoryId: true,
      filePath: true,
      symbolName: true,
      nodeType: true,
      startLine: true,
      endLine: true,
      content: true,
      imports: true,
      resolvedImports: true,
      calls: true,
    } as const;
    const find = (where: Prisma.CodeChunkWhereInput) =>
      prisma.codeChunk.findMany({ where: { ...scope, ...where }, select, take: MAX_MATCHING_CHUNKS });

    // Someone coming from a list or the graph says which file they mean.
    const inFile = file ? { filePath: file } : {};
    let matches = await find({ symbolName: symbol, ...inFile });
    /** What to look for in the links, where a method is known as "Class.method". */
    let tracedNames: string[] | null = null;
    const bare = bareName(symbol);
    if (matches.length === 0 && bare !== symbol) {
      const owner = bareName(symbol.slice(0, symbol.length - bare.length).replace(/(\.|::)$/, ''));
      const [methods, owners] = await Promise.all([find({ symbolName: bare, ...inFile }), find({ symbolName: owner, ...inFile })]);
      const inside = methods.filter((m) => owners.some((o) =>
        o.repositoryId === m.repositoryId && o.filePath === m.filePath && o.startLine <= m.startLine && o.endLine >= m.endLine));
      matches = inside.length > 0 ? inside : methods;
      tracedNames = [symbol];
    }
    if (matches.length === 0 && file) matches = await find({ symbolName: symbol });
    if (matches.length === 0) matches = await find({ symbolName: { equals: symbol, mode: 'insensitive' } });

    if (matches.length === 0) {
      res.json({ found: false, target_entity: symbol, matches: [], dependencies: [] });
      return;
    }

    const repoIds = [...new Set(matches.map((m) => m.repositoryId))];

    // Known files per repository so resolved imports only surface when indexed.
    const repoFiles = await prisma.codeChunk.findMany({
      where: { repositoryId: { in: repoIds } },
      select: { repositoryId: true, filePath: true },
      distinct: ['repositoryId', 'filePath'],
    });

    const filesByRepo = new Map<string, Map<string, string>>();
    for (const file of repoFiles) {
      let files = filesByRepo.get(file.repositoryId);
      if (!files) {
        files = new Map();
        filesByRepo.set(file.repositoryId, files);
      }
      files.set(normalizePath(file.filePath), file.filePath);
    }

    const matchedSymbolNames = [...new Set(matches.map((m) => m.symbolName))];

    // Cross-reference outgoing callees against verified repository symbols (zero built-in noise)
    const rawCallees = [
      ...new Set(
        matches
          .flatMap((m) => m.calls.map((c) => c.trim()).filter((name) => !isIgnoredCallee(name, m.filePath)))
          .filter((name) => name.length >= 2 && !matchedSymbolNames.includes(name)),
      ),
    ];

    const verifiedCalleeChunks =
      rawCallees.length > 0
        ? await prisma.codeChunk.findMany({
            where: {
              repositoryId: { in: repoIds },
              nodeType: { notIn: ['declaration', 'variable', 'field'] },
              symbolName: { in: rawCallees },
            },
            select: {
              symbolName: true,
              filePath: true,
              nodeType: true,
              startLine: true,
            },
            take: MAX_DEPENDENCIES,
          })
        : [];

    const dependencies = new Set<string>();
    for (const c of verifiedCalleeChunks) {
      dependencies.add(`${c.symbolName} (${c.filePath})`);
    }

    // Also include resolved internal file imports when no verified symbol edge already points to that file
    const coveredFiles = new Set(verifiedCalleeChunks.map((c) => c.filePath));
    for (const chunk of matches) {
      const files = filesByRepo.get(chunk.repositoryId);
      if (!files) continue;

      // Python and C++ imports can only be linked with the whole file list, so use what indexing stored.
      const targets = isJsFamily(languageOf(chunk.filePath))
        ? chunk.imports.map((spec) => resolveImportSpecifier(spec, chunk.filePath))
        : chunk.resolvedImports;
      for (const resolved of targets) {
        if (!resolved) continue;

        const targetFile = files.get(resolved) ?? files.get(`${resolved}/index`);
        if (targetFile && targetFile !== chunk.filePath && !coveredFiles.has(targetFile)) {
          dependencies.add(targetFile);
        }
      }
    }

    const repositories = await prisma.repository.findMany({
      where: { id: { in: repoIds } },
      select: { id: true, owner: true, name: true },
    });
    const repoLabels = new Map(repositories.map((r) => [r.id, `${r.owner}/${r.name}`]));

    // Incoming callers ("who calls X") from the same repositories
    const callerChunks = await prisma.codeChunk.findMany({
      where: {
        repositoryId: { in: repoIds },
        calls: { hasSome: matchedSymbolNames },
      },
      select: {
        symbolName: true,
        filePath: true,
        nodeType: true,
      },
      take: MAX_DEPENDENCIES,
    });
    const callers = [
      ...new Set(
        callerChunks
          .filter((c) => !matchedSymbolNames.includes(c.symbolName))
          .map((c) => `${c.symbolName} (${c.filePath})`),
      ),
    ];

    // Live 3-Hop Blast Radius + Risk Score for the primary match
    const primaryMatch = matches[0]!;
    const traced = tracedNames ?? matchedSymbolNames;
    let blastNodes: Awaited<ReturnType<typeof blastRadiusService.calculateBlastRadius>> = [];
    try {
      blastNodes = await blastRadiusService.calculateBlastRadius(
        primaryMatch.repositoryId,
        [primaryMatch.filePath],
        traced,
        undefined,
        true,
      );
    } catch (err) {
      console.warn('[api] Blast radius lookup failed:', (err as Error).message);
    }

    const affected = blastNodes
      .filter((n) => !(n.filePath === primaryMatch.filePath && traced.includes(n.symbolName)))
      .sort((a, b) => a.hopDepth - b.hopDepth);
    const shown = affected.slice(0, MAX_AFFECTED);
    const links = await blastRadiusService
      .findLinks(primaryMatch.repositoryId, primaryMatch.filePath, traced, shown)
      .catch((err: Error) => {
        console.warn('[api] Links lookup failed:', err.message);
        return [];
      });
    // Links can start in code that isn't stored on its own, such as a constant. Those can't be opened.
    const stored = shown.length === 0 ? [] : await prisma.codeChunk.findMany({
      where: {
        repositoryId: primaryMatch.repositoryId,
        nodeType: scope.nodeType,
        filePath: { in: [...new Set(shown.map((n) => n.filePath))] },
        symbolName: { in: [...new Set(shown.flatMap((n) => [n.symbolName, bareName(n.symbolName)]))] },
      },
      select: { filePath: true, symbolName: true },
    });
    const storedKeys = new Set(stored.map((c) => `${c.filePath}::${c.symbolName}`));
    const opens = (n: { filePath: string; symbolName: string }) =>
      storedKeys.has(`${n.filePath}::${n.symbolName}`) || storedKeys.has(`${n.filePath}::${bareName(n.symbolName)}`);
    // The score a pull request would get, which leaves out the changed file itself.
    const riskScore = computeBlastRiskScore(affected.filter((n) => n.filePath !== primaryMatch.filePath));
    const impactedTests = [...new Set(affected.map((n) => n.filePath).filter(isTestFilePath))];

    const ioBoundaries = [
      ...new Set(matches.flatMap((m) => detectIoBoundaries(m.content))),
    ].slice(0, 8);

    res.json({
      found: true,
      target_entity: symbol,
      matches: matches.map((m) => ({
        repositoryId: m.repositoryId,
        repository: repoLabels.get(m.repositoryId) ?? '',
        filePath: m.filePath,
        nodeType: m.nodeType,
        startLine: m.startLine,
        endLine: m.endLine,
        content: m.content,
      })),
      dependencies: [...dependencies].slice(0, MAX_DEPENDENCIES),
      callers,
      ioBoundaries,
      blastRadius: {
        riskScore,
        impactedTests,
        total: affected.length,
        links,
        nodes: shown.map((n) => ({
          id: n.id,
          symbolName: n.symbolName,
          filePath: n.filePath,
          nodeType: n.nodeType,
          hopDepth: n.hopDepth,
          reason: n.reason,
          viaSymbol: n.viaSymbol ?? null,
          line: n.referenceLine ?? null,
          opens: opens(n),
          isTest: isTestFilePath(n.filePath),
        })),
      },
    });
  } catch (error) {
    console.error('[api] Error in /api/dependencies:', error);
    res.status(500).json({ error: 'Failed to resolve dependencies' });
  }
}

/**
 * GET /api/dependencies/symbols?repoId=&q=
 *
 * With `q`, searches symbol names. Otherwise:
 * Ranks indexed symbols by verified cross-file AST edges + imports
 * (ignoring JS/TS/Python built-ins).
 */
export async function listSymbols(req: Request, res: Response): Promise<void> {
  try {
    const repoId =
      typeof req.query.repoId === 'string' && req.query.repoId ? req.query.repoId : undefined;
    const accessibleRepos = await prisma.repository.findMany({
      where: {
        AND: [
          buildRepoAccessWhere(req),
          ...(repoId ? [{ id: repoId }] : []),
        ],
      },
      select: { id: true },
    });
    const allowedRepoIds = accessibleRepos.map((r) => r.id);
    if (allowedRepoIds.length === 0) {
      res.json({ symbols: [] });
      return;
    }

    const query = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '';
    if (query) {
      const rows = await prisma.codeChunk.findMany({
        where: {
          repositoryId: { in: allowedRepoIds },
          nodeType: { notIn: ['declaration', 'variable', 'field'] },
          symbolName: { contains: query, mode: 'insensitive', notIn: ['anonymous', 'default', MODULE_SYMBOL] },
        },
        distinct: ['repositoryId', 'symbolName', 'filePath'],
        select: { repositoryId: true, symbolName: true, nodeType: true, filePath: true },
        take: 200,
      });
      const wanted = query.toLowerCase();
      const rank = (name: string) => {
        const lower = name.toLowerCase();
        return lower === wanted ? 0 : lower.startsWith(wanted) ? 1 : 2;
      };
      rows.sort((a, b) => rank(a.symbolName) - rank(b.symbolName) || a.symbolName.length - b.symbolName.length);
      res.json({
        symbols: rows.slice(0, 20).map(({ symbolName, ...row }) => ({ name: symbolName, ...row })),
      });
      return;
    }

    const chunks = await prisma.codeChunk.findMany({
      where: { repositoryId: { in: allowedRepoIds }, nodeType: { notIn: ['declaration', 'variable', 'field'] } },
      select: {
        symbolName: true,
        nodeType: true,
        filePath: true,
        calls: true,
        imports: true,
      },
    });

    const knownSymbols = new Set(chunks.map((c) => c.symbolName));
    const symbolMap = new Map<
      string,
      { name: string; nodeType: string; filePath: string; depCount: number }
    >();

    for (const chunk of chunks) {
      const name = chunk.symbolName?.trim();
      if (!name || name === 'anonymous' || name === 'default' || name === MODULE_SYMBOL) continue;

      const verifiedCalls = chunk.calls.filter(
        (c) => c !== name && !isIgnoredCallee(c, chunk.filePath) && knownSymbols.has(c),
      );
      const totalDeps = verifiedCalls.length + Math.min(chunk.imports.length, 4);
      const existing = symbolMap.get(name);
      if (!existing || totalDeps > existing.depCount) {
        symbolMap.set(name, {
          name,
          nodeType: chunk.nodeType,
          filePath: chunk.filePath,
          depCount: totalDeps,
        });
      }
    }

    const sorted = Array.from(symbolMap.values())
      .sort((a, b) => b.depCount - a.depCount)
      .slice(0, 30);

    res.json({ symbols: sorted });
  } catch (error) {
    console.error('[api] Error in /api/dependencies/symbols:', error);
    res.status(500).json({ error: 'Failed to list symbols' });
  }
}

/**
 * GET /api/dependencies/hotspots?repoId=
 *
 * Computes the Codebase Health & Architecture Radar straight from
 * PostgreSQL CodeChunk rows:
 *  - unprotectedHotspots: high fan-in symbols with 0 test callers
 *  - deadSymbols: non-entrypoint symbols with 0 incoming callers
 *  - godFunctions: large or high-coupling functions
 */
export async function getHotspots(req: Request, res: Response): Promise<void> {
  try {
    const repoId =
      typeof req.query.repoId === 'string' && req.query.repoId ? req.query.repoId : undefined;
    const accessibleRepos = await prisma.repository.findMany({
      where: {
        AND: [
          buildRepoAccessWhere(req),
          ...(repoId ? [{ id: repoId }] : []),
        ],
      },
      select: { id: true, lastIndexedSha: true },
    });
    const allowedRepoIds = accessibleRepos.map((r) => r.id);
    if (allowedRepoIds.length === 0) {
      res.json({ unprotectedHotspots: [], deadSymbols: [], godFunctions: [] });
      return;
    }

    const hash = crypto
      .createHash('sha256')
      .update(
        accessibleRepos
          .map((r) => `${r.id}:${r.lastIndexedSha ?? ''}`)
          .sort()
          .join('|'),
      )
      .digest('hex');
    const cacheKey = `hotspots:${hash}`;
    const cached = await cacheGetJson<{
      unprotectedHotspots: unknown[];
      deadSymbols: unknown[];
      godFunctions: unknown[];
    }>(cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }

    const chunks = await prisma.codeChunk.findMany({
      where: { repositoryId: { in: allowedRepoIds }, nodeType: { notIn: ['declaration', 'variable', 'field'] } },
      select: {
        symbolName: true,
        nodeType: true,
        filePath: true,
        startLine: true,
        endLine: true,
        calls: true,
      },
    });

    // Using a type is a dependency, but doesn't make a function "large".
    const classNames = new Set(chunks.filter((c) => c.nodeType === 'class' || c.nodeType === 'type').map((c) => c.symbolName));

    // Build fan-in map: symbolName -> caller chunks
    const callersBySymbol = new Map<string, Array<{ filePath: string; symbolName: string }>>();
    for (const chunk of chunks) {
      for (const callee of chunk.calls) {
        if (!callee || callee === chunk.symbolName || isIgnoredCallee(callee, chunk.filePath)) continue;
        let list = callersBySymbol.get(callee);
        if (!list) {
          list = [];
          callersBySymbol.set(callee, list);
        }
        list.push({ filePath: chunk.filePath, symbolName: chunk.symbolName });
      }
    }

    const unprotectedHotspots: Array<{
      symbolName: string;
      filePath: string;
      nodeType: string;
      fanIn: number;
      testCallers: number;
    }> = [];

    const deadSymbols: Array<{
      symbolName: string;
      filePath: string;
      nodeType: string;
      lines: number;
    }> = [];

    const godFunctions: Array<{
      symbolName: string;
      filePath: string;
      nodeType: string;
      lines: number;
      callCount: number;
    }> = [];

    const seenSymbols = new Set<string>();

    for (const chunk of chunks) {
      const name = chunk.symbolName?.trim();
      if (!name || name === 'anonymous' || name === 'default' || name === MODULE_SYMBOL) continue;

      const key = `${chunk.filePath}::${name}`;
      if (seenSymbols.has(key)) continue;
      seenSymbols.add(key);

      const callers = callersBySymbol.get(name) ?? [];
      const fanIn = callers.length;
      const testCallers = callers.filter((c) => isTestFilePath(c.filePath)).length;
      const lines = Math.max(1, chunk.endLine - chunk.startLine + 1);
      const nonBuiltinCalls = chunk.calls.filter((c) => !isIgnoredCallee(c, chunk.filePath) && !classNames.has(c)).length;

      if (fanIn >= 2 && testCallers === 0 && !isTestFilePath(chunk.filePath)) {
        unprotectedHotspots.push({
          symbolName: name,
          filePath: chunk.filePath,
          nodeType: chunk.nodeType,
          fanIn,
          testCallers,
        });
      }

      if (
        fanIn === 0 &&
        !isTestFilePath(chunk.filePath) &&
        !isEntrypointFile(chunk.filePath) &&
        // Run by the language itself, never by name.
        !/^(__\w+__$|~|operator\b|main$)/.test(name) &&
        chunk.nodeType !== 'class' &&
        chunk.nodeType !== 'type' &&
        lines >= 5
      ) {
        deadSymbols.push({
          symbolName: name,
          filePath: chunk.filePath,
          nodeType: chunk.nodeType,
          lines,
        });
      }

      if (chunk.nodeType !== 'class' && (lines >= 80 || nonBuiltinCalls >= 6)) {
        godFunctions.push({
          symbolName: name,
          filePath: chunk.filePath,
          nodeType: chunk.nodeType,
          lines,
          callCount: nonBuiltinCalls,
        });
      }
    }

    unprotectedHotspots.sort((a, b) => b.fanIn - a.fanIn);
    deadSymbols.sort((a, b) => b.lines - a.lines);
    godFunctions.sort((a, b) => b.lines + b.callCount * 10 - (a.lines + a.callCount * 10));

    const payload = {
      unprotectedHotspots: unprotectedHotspots.slice(0, 8),
      deadSymbols: deadSymbols.slice(0, 8),
      godFunctions: godFunctions.slice(0, 8),
    };
    void cacheSetJson(cacheKey, payload, 600);
    res.json(payload);
  } catch (error) {
    console.error('[api] Error in /api/dependencies/hotspots:', error);
    res.status(500).json({ error: 'Failed to compute architecture hotspots' });
  }
}
