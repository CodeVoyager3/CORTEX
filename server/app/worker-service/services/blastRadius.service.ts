import { prisma } from '../../../package/db/prisma';
import { buildTargetKeys } from '../../../package/ast/imports';
import { isJsFamily, languageOf, MODULE_SYMBOL, SOURCE_EXTENSIONS } from '../../../package/ast/languages';
import { traceNativeImpact } from '../../../package/ast/nativeImpact';

export interface ImpactedChunk {
  id: string;
  filePath: string;
  symbolName: string;
  nodeType: string;
  hopDepth: number;
  reason: 'direct_import' | 'direct_call' | 'transitive';
  viaSymbol?: string | null;
  referenceLine?: number | null;
  resolution?: 'ts-morph' | 'basic';
}

const FILE_IMPORT = '(file import)';

interface RecursiveBlastRow {
  id: string;
  filePath: string;
  symbolName: string;
  nodeType: string;
  startLine: number;
  hop_depth: number;
  match_reason: string;
  via_symbol: string | null;
}

/**
 * Collapses file-level `direct_import` rows in the basic Tree-sitter fallback so
 * importing a changed file emits at most one entry per file (instead of one row
 * per function in that file), and drops `direct_import` for files that already
 * have a real `direct_call` match.
 */
export function dedupeBasicBlastResults(items: ImpactedChunk[]): ImpactedChunk[] {
  const filesWithDirectCall = new Set<string>();
  for (const item of items) {
    if (item.reason === 'direct_call') {
      filesWithDirectCall.add(item.filePath);
    }
  }

  const seenImportFiles = new Set<string>();
  const output: ImpactedChunk[] = [];

  for (const item of items) {
    if (item.reason !== 'direct_import') {
      output.push(item);
      continue;
    }
    if (filesWithDirectCall.has(item.filePath) || seenImportFiles.has(item.filePath)) {
      continue;
    }
    seenImportFiles.add(item.filePath);
    output.push({
      ...item,
      symbolName: FILE_IMPORT,
      referenceLine: null,
    });
  }

  return output;
}

const SEVERITY_RISK_WEIGHT: Record<string, number> = {
  critical: 35,
  high: 25,
  medium: 12,
  low: 5,
};

export function computeBlastRiskScore(
  blastRadius: ImpactedChunk[],
  issuesOrCount: number | ReadonlyArray<{ severity: string }> = 0,
): number {
  const issueCount = typeof issuesOrCount === 'number' ? issuesOrCount : issuesOrCount.length;
  if (blastRadius.length === 0 && issueCount === 0) return 0;

  let directCount = 0;
  let hop2Count = 0;
  let hop3Count = 0;
  const impactedFiles = new Set<string>();

  for (const item of blastRadius) {
    impactedFiles.add(item.filePath);
    if (item.hopDepth <= 1) directCount += 1;
    else if (item.hopDepth === 2) hop2Count += 1;
    else hop3Count += 1;
  }

  let issueScore = 0;
  let severityFloor = 0;
  if (typeof issuesOrCount === 'number') {
    issueScore = issuesOrCount * 10;
  } else {
    for (const issue of issuesOrCount) {
      const sev = issue.severity.toLowerCase();
      issueScore += SEVERITY_RISK_WEIGHT[sev] ?? 10;
      if (sev === 'critical') severityFloor = Math.max(severityFloor, 65);
      else if (sev === 'high') severityFloor = Math.max(severityFloor, 40);
    }
  }

  const rawScore =
    directCount * 12 +
    hop2Count * 6 +
    hop3Count * 3 +
    impactedFiles.size * 4 +
    issueScore;

  // Asymptotic curve so large PRs stay distinguishable instead of saturating at 100 at 7 files.
  const curvedScore = Math.round((100 * rawScore) / (rawScore + 80));

  return Math.min(100, Math.max(severityFloor, curvedScore));
}

const NATIVE_FILE_REGEX = '\\.(py|cpp|cc|cxx|c|h|hpp|hh|hxx)$';
const NATIVE_SUFFIXES = SOURCE_EXTENSIONS.filter((ext) => isBasicLangFile(`x${ext}`));

interface SymbolEdgeBlastRow {
  from_file: string;
  from_symbol: string;
  from_line: number;
  hop_depth: number;
  via_symbol: string | null;
}

export const isTsOrJsFile = (filePath: string): boolean => isJsFamily(languageOf(filePath));

export function isBasicLangFile(filePath: string): boolean {
  const language = languageOf(filePath);
  return language !== null && !isJsFamily(language);
}

export function partitionModifiedFiles(modifiedFiles: string[]): {
  tsJsFiles: string[];
  nonTsJsFiles: string[];
  ignoredFiles: string[];
} {
  const tsJsFiles: string[] = [];
  const nonTsJsFiles: string[] = [];
  const ignoredFiles: string[] = [];
  for (const file of modifiedFiles) {
    if (isTsOrJsFile(file)) tsJsFiles.push(file);
    else if (isBasicLangFile(file)) nonTsJsFiles.push(file);
    else ignoredFiles.push(file);
  }
  return { tsJsFiles, nonTsJsFiles, ignoredFiles };
}

export interface BlastFallbackPlan {
  tsJsFiles: string[];
  nonTsJsFiles: string[];
  ignoredFiles: string[];
  shouldRunTsMorph: boolean;
  shouldRunBasicFallback: boolean;
  fallbackFiles: string[];
}

export function buildBlastFallbackPlan(
  modifiedFiles: string[],
  hasTsMorphEdges: boolean,
): BlastFallbackPlan {
  const { tsJsFiles, nonTsJsFiles, ignoredFiles } = partitionModifiedFiles(modifiedFiles);

  if (modifiedFiles.length === 0) {
    return {
      tsJsFiles,
      nonTsJsFiles,
      ignoredFiles,
      shouldRunTsMorph: hasTsMorphEdges,
      shouldRunBasicFallback: !hasTsMorphEdges,
      fallbackFiles: [],
    };
  }

  if (hasTsMorphEdges) {
    return {
      tsJsFiles,
      nonTsJsFiles,
      ignoredFiles,
      shouldRunTsMorph: tsJsFiles.length > 0,
      shouldRunBasicFallback: nonTsJsFiles.length > 0,
      fallbackFiles: nonTsJsFiles,
    };
  }

  const fallbackFiles = [...tsJsFiles, ...nonTsJsFiles];
  return {
    tsJsFiles,
    nonTsJsFiles,
    ignoredFiles,
    shouldRunTsMorph: false,
    shouldRunBasicFallback: fallbackFiles.length > 0,
    fallbackFiles,
  };
}

export class BlastRadiusService {
  /**
   * Calculates up to 3-hop downstream blast radius.
   * Prefers verified `ts-morph` `SymbolEdge` rows (scoped by file + symbol, zero name collisions)
   * for TypeScript/JavaScript files when present for the repository; Python and C++ are
   * matched by name among files linked by imports. JavaScript without SymbolEdge rows falls back
   * to the basic Tree-sitter `calls`/`resolvedImports` CTE. Non-code files (README.md, JSON, YAML, etc.) never trigger fallback matching.
   */
  public async calculateBlastRadius(
    repositoryId: string,
    modifiedFiles: string[],
    modifiedSymbols: string[],
    symbolsByFile?: Map<string, string[]>,
  ): Promise<ImpactedChunk[]> {
    if (modifiedFiles.length === 0 && modifiedSymbols.length === 0) {
      return [];
    }

    let tsMorphResults: ImpactedChunk[] = [];
    let hasTsMorphEdges = false;

    try {
      const edgeCount = await prisma.symbolEdge.count({ where: { repositoryId } });
      hasTsMorphEdges = edgeCount > 0;
    } catch {
      // SymbolEdge table may not exist yet on unmigrated databases — fall back to basic CTE.
      hasTsMorphEdges = false;
    }

    const plan = buildBlastFallbackPlan(modifiedFiles, hasTsMorphEdges);

    // Each changed file is filtered by its own changed symbols. A file where no symbol was
    // identified counts all of its dependents, instead of being hidden by another file's names.
    const symbolKeys: string[] = [];
    const wholeFiles: string[] = [];
    for (const file of plan.tsJsFiles) {
      const names = symbolsByFile ? symbolsByFile.get(file) ?? [] : modifiedSymbols;
      if (names.length === 0) wholeFiles.push(file);
      else for (const name of names) symbolKeys.push(`${file}::${name}`);
    }

    // Attempt verified ts-morph SymbolEdge traversal for TS/JS files (or symbol-only queries)
    if (plan.shouldRunTsMorph) {
      try {
        const edgeRows = await prisma.$queryRaw<SymbolEdgeBlastRow[]>`
          WITH RECURSIVE edge_graph AS (
            SELECT
              e."fromFile" AS from_file,
              e."fromSymbol" AS from_symbol,
              e."fromLine" AS from_line,
              1 AS hop_depth,
              e."toSymbol" AS via_symbol,
              ARRAY[e."fromFile" || '::' || e."fromSymbol"] AS path
            FROM "SymbolEdge" e
            WHERE e."repositoryId" = ${repositoryId}
              AND (
                (cardinality(${plan.tsJsFiles}::text[]) > 0 AND e."toFile" = ANY(${plan.tsJsFiles}::text[])
                  AND (e."toFile" = ANY(${wholeFiles}::text[])
                    OR (e."toFile" || '::' || e."toSymbol") = ANY(${symbolKeys}::text[])))
                OR (cardinality(${modifiedFiles}::text[]) = 0 AND cardinality(${modifiedSymbols}::text[]) > 0
                  AND e."toSymbol" = ANY(${modifiedSymbols}::text[]))
              )

            UNION ALL

            SELECT
              e."fromFile" AS from_file,
              e."fromSymbol" AS from_symbol,
              e."fromLine" AS from_line,
              eg.hop_depth + 1 AS hop_depth,
              eg.from_symbol AS via_symbol,
              eg.path || (e."fromFile" || '::' || e."fromSymbol")
            FROM "SymbolEdge" e
            INNER JOIN edge_graph eg
              ON e."toFile" = eg.from_file
              AND e."toSymbol" = eg.from_symbol
            WHERE e."repositoryId" = ${repositoryId}
              AND eg.hop_depth < 3
              AND NOT ((e."fromFile" || '::' || e."fromSymbol") = ANY(eg.path))
          )
          SELECT DISTINCT ON (from_file, from_symbol)
            from_file,
            from_symbol,
            from_line,
            hop_depth,
            via_symbol
          FROM edge_graph
          WHERE cardinality(${plan.tsJsFiles}::text[]) = 0
             OR NOT (from_file = ANY(${plan.tsJsFiles}::text[]))
          ORDER BY from_file, from_symbol, hop_depth ASC;
        `;

        tsMorphResults = edgeRows.map((row) => ({
          id: `${row.from_file}::${row.from_symbol}::L${row.from_line}`,
          filePath: row.from_file,
          symbolName: row.from_symbol,
          nodeType: 'symbol',
          hopDepth: Number(row.hop_depth),
          reason: Number(row.hop_depth) <= 1 ? 'direct_call' : 'transitive',
          viaSymbol: row.via_symbol,
          referenceLine: Number(row.from_line),
          resolution: 'ts-morph',
        }));
      } catch {
        // Ignore query error and allow returning empty / fallback results below.
      }
    }

    if (!plan.shouldRunBasicFallback) {
      return tsMorphResults;
    }

    const native = plan.nonTsJsFiles.length > 0
      ? await this.traceNative(repositoryId, plan.nonTsJsFiles, (file) =>
          symbolsByFile ? symbolsByFile.get(file) ?? [] : modifiedSymbols,
        )
      : [];
    const jsFiles = plan.fallbackFiles.filter(isTsOrJsFile);
    if (jsFiles.length === 0 && modifiedFiles.length > 0) {
      return [...tsMorphResults, ...native];
    }

    const targetKeys = [...buildTargetKeys(jsFiles)];
    // With no files given, the caller is asking about a bare name in any language.
    const allowAllLangs = modifiedFiles.length === 0;
    const names = symbolsByFile && !allowAllLangs ? [...new Set(jsFiles.flatMap((f) => symbolsByFile.get(f) ?? []))] : modifiedSymbols;

    const rows = await prisma.$queryRaw<RecursiveBlastRow[]>`
      WITH RECURSIVE blast_graph AS (
        SELECT
          id,
          "filePath",
          "symbolName",
          "nodeType",
          "startLine",
          1 AS hop_depth,
          CASE
            WHEN cardinality(${names}::text[]) > 0
              AND "calls" && ${names}::text[]
              THEN 'direct_call'
            ELSE 'direct_import'
          END AS match_reason,
          NULL::text AS via_symbol,
          ARRAY[id] AS path
        FROM "CodeChunk"
        WHERE "repositoryId" = ${repositoryId}
          AND (${allowAllLangs} OR "filePath" !~* ${NATIVE_FILE_REGEX})
          AND (
            (cardinality(${targetKeys}::text[]) > 0 AND "resolvedImports" && ${targetKeys}::text[])
            OR (cardinality(${names}::text[]) > 0 AND "calls" && ${names}::text[])
          )

        UNION ALL

        SELECT
          c.id,
          c."filePath",
          c."symbolName",
          c."nodeType",
          c."startLine",
          bg.hop_depth + 1 AS hop_depth,
          'transitive' AS match_reason,
          bg."symbolName" AS via_symbol,
          bg.path || c.id
        FROM "CodeChunk" c
        INNER JOIN blast_graph bg
          ON c."calls" @> ARRAY[bg."symbolName"]
        WHERE c."repositoryId" = ${repositoryId}
          AND (${allowAllLangs} OR c."filePath" !~* ${NATIVE_FILE_REGEX})
          AND bg.hop_depth < 3
          AND NOT (c.id = ANY(bg.path))
      )
      SELECT DISTINCT ON (id)
        id,
        "filePath",
        "symbolName",
        "nodeType",
        "startLine",
        hop_depth,
        match_reason,
        via_symbol
      FROM blast_graph
      ORDER BY id, hop_depth ASC;
    `;

    const basicResults: ImpactedChunk[] = dedupeBasicBlastResults(
      rows.map((row) => ({
        id: row.id,
        filePath: row.filePath,
        symbolName: row.symbolName,
        nodeType: row.nodeType,
        hopDepth: Number(row.hop_depth),
        reason:
          row.match_reason === 'direct_import'
            ? 'direct_import'
            : row.match_reason === 'direct_call'
              ? 'direct_call'
              : 'transitive',
        viaSymbol: row.via_symbol,
        referenceLine: Number(row.startLine) > 0 ? Number(row.startLine) : null,
        resolution: 'basic',
      })),
    );

    // The query above only runs for JavaScript when there are no verified edges to return.
    return [...tsMorphResults, ...native, ...basicResults];
  }

  private async traceNative(
    repositoryId: string,
    changedFiles: string[],
    symbolsOf: (file: string) => string[],
  ): Promise<ImpactedChunk[]> {
    const chunks = await prisma.codeChunk.findMany({
      where: { repositoryId, OR: NATIVE_SUFFIXES.map((ext) => ({ filePath: { endsWith: ext, mode: 'insensitive' as const } })) },
      select: {
        id: true, filePath: true, symbolName: true, nodeType: true, startLine: true,
        imports: true, resolvedImports: true, calls: true,
      },
      orderBy: { id: 'asc' },
    });
    return traceNativeImpact(chunks, changedFiles, symbolsOf).map(({ chunk, hop, kind, via }) => ({
      id: chunk.id,
      filePath: chunk.filePath,
      symbolName: kind === 'import' ? FILE_IMPORT : chunk.symbolName === MODULE_SYMBOL ? '(top-level code)' : chunk.symbolName,
      nodeType: chunk.nodeType,
      hopDepth: hop,
      reason: kind === 'import' ? 'direct_import' : hop === 1 ? 'direct_call' : 'transitive',
      viaSymbol: via,
      referenceLine: kind === 'import' ? null : chunk.startLine,
      resolution: 'basic',
    }));
  }
}

export const blastRadiusService = new BlastRadiusService();
