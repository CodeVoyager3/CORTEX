import { prisma } from '../../../package/db/prisma';
import { buildTargetKeys, normalizePath } from '../../../package/ast/imports';
import { EDGE_ENGINES, engineFor, type Resolution } from '../../../package/ast/edgeEngines';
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
  resolution?: Resolution;
}

const FILE_IMPORT = '(file import)';
const TOP_LEVEL = '(top-level code)';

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
  import_only: boolean;
  uncertain: boolean;
}

/** What is being looked up, in a list of links. */
export const ROOT = 'root';

export interface ImpactLink {
  /** The one that depends on `to`. Both are ids from the list, or `ROOT`. */
  from: string;
  to: string;
  /** False where the code leaves open what is called. */
  certain: boolean;
}

type StoredLink = { fromFile: string; fromSymbol: string; toFile: string; toSymbol: string; kind: string };

const symbolKey = (file: string, symbol: string) => `${file}::${symbol}`;
/** Results that come from stored edges carry their own symbol in the id, before the line. */
const keyOfNode = (node: Pick<ImpactedChunk, 'id'>) => node.id.replace(/::L\d+$/, '');

/**
 * Who depends on whom among the affected code. Where no stored edge explains why something is listed,
 * which is always so when names were matched, it hangs on whatever it was reached through.
 */
export function linkImpact(roots: ReadonlySet<string>, nodes: readonly ImpactedChunk[], edges: readonly StoredLink[]): ImpactLink[] {
  const byKey = new Map(nodes.map((node) => [keyOfNode(node), node]));
  const links = new Map<string, ImpactLink>();
  const closer = new Set<string>();
  for (const edge of edges) {
    const from = byKey.get(symbolKey(edge.fromFile, edge.fromSymbol));
    const toKey = symbolKey(edge.toFile, edge.toSymbol);
    const target = byKey.get(toKey);
    const to = roots.has(toKey) ? ROOT : target?.id;
    if (!from || !to || from.id === to) continue;
    const certain = edge.kind !== 'maybe' && edge.kind !== 'implements';
    const key = `${from.id}>${to}`;
    links.set(key, { from: from.id, to, certain: certain || Boolean(links.get(key)?.certain) });
    if ((target?.hopDepth ?? 0) < from.hopDepth) closer.add(from.id);
  }
  for (const node of nodes) {
    if (closer.has(node.id)) continue;
    const via = node.hopDepth > 1 ? nodes.find((n) => n.hopDepth === node.hopDepth - 1 && n.symbolName === node.viaSymbol) : undefined;
    const to = via?.id ?? ROOT;
    links.set(`${node.id}>${to}`, { from: node.id, to, certain: node.resolution !== 'basic' });
  }
  return [...links.values()];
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

const CPP_EXTENSIONS = SOURCE_EXTENSIONS.filter((ext) => languageOf(`x${ext}`) === 'cpp');

/** The names a file and its header or source file can have. Edges point at only one of the two. */
function sameUnit(file: string): string[] {
  if (languageOf(file) !== 'cpp') return [file];
  const stem = normalizePath(file);
  return [...new Set([file, ...CPP_EXTENSIONS.map((ext) => stem + ext)])];
}

export interface BlastPlan {
  /** Followed through stored edges. */
  preciseFiles: string[];
  /** Python and C/C++ matched by name between linked files. */
  nativeFiles: string[];
  /** JavaScript and TypeScript matched by name. */
  jsFiles: string[];
}

/** Picks a method per file. `hasEdges` tells whether a file's language has stored edges. */
export function planBlastRadius(modifiedFiles: string[], hasEdges: (file: string) => boolean): BlastPlan {
  const { tsJsFiles, nonTsJsFiles } = partitionModifiedFiles(modifiedFiles);
  return {
    preciseFiles: [...tsJsFiles, ...nonTsJsFiles].filter(hasEdges),
    nativeFiles: nonTsJsFiles.filter((f) => !hasEdges(f)),
    jsFiles: tsJsFiles.filter((f) => !hasEdges(f)),
  };
}

export class BlastRadiusService {
  /**
   * Finds what depends on a change, up to three steps away.
   *
   * Languages with stored edges (`SymbolEdge`, from ts-morph, Pyright or clangd) are followed exactly, by
   * file and symbol. Otherwise Python and C/C++ are matched by name among files linked by imports,
   * and JavaScript by name through the `calls`/`resolvedImports` query. Files that aren't code
   * (README.md, JSON, YAML) never match anything.
   */
  public async calculateBlastRadius(
    repositoryId: string,
    modifiedFiles: string[],
    modifiedSymbols: string[],
    symbolsByFile?: Map<string, string[]>,
    /** Also list what depends on the change inside the changed files. A pull request shows those anyway. */
    includeOwnFiles = false,
  ): Promise<ImpactedChunk[]> {
    if (modifiedFiles.length === 0 && modifiedSymbols.length === 0) {
      return [];
    }

    // Edges come from one engine per language, so one language can have them while another doesn't.
    const engines = new Set<string>();
    try {
      await Promise.all(
        EDGE_ENGINES.map(async (engine) => {
          const files = SOURCE_EXTENSIONS.filter((ext) => engine.covers(`x${ext}`)).map((ext) => ({
            fromFile: { endsWith: ext, mode: 'insensitive' as const },
          }));
          const edge = await prisma.symbolEdge.findFirst({ where: { repositoryId, OR: files }, select: { id: true } });
          if (edge) engines.add(engine.name);
        }),
      );
    } catch {
      // SymbolEdge table may not exist yet on unmigrated databases: match by name.
    }
    const plan = planBlastRadius(modifiedFiles, (file) => engines.has(engineFor(file)?.name ?? ''));
    const byNameOnly = modifiedFiles.length === 0;
    let preciseResults: ImpactedChunk[] = [];

    // Each changed file is filtered by its own changed symbols. A file where no symbol was
    // identified counts all of its dependents, instead of being hidden by another file's names.
    const symbolKeys: string[] = [];
    const wholeFiles: string[] = [];
    const targetFiles = plan.preciseFiles.flatMap(sameUnit);
    const looseNames = symbolsByFile ? [] : modifiedSymbols;
    for (const file of plan.preciseFiles) {
      const names = symbolsByFile ? symbolsByFile.get(file) ?? [] : modifiedSymbols;
      for (const place of sameUnit(file)) {
        if (names.length === 0) wholeFiles.push(place);
        else for (const name of names) symbolKeys.push(`${place}::${name}`);
      }
    }

    if (plan.preciseFiles.length > 0 || (byNameOnly && engines.size > 0)) {
      try {
        const edgeRows = await prisma.$queryRaw<SymbolEdgeBlastRow[]>`
          WITH RECURSIVE edge_graph AS (
            SELECT
              e."fromFile" AS from_file,
              e."fromSymbol" AS from_symbol,
              e."fromLine" AS from_line,
              1 AS hop_depth,
              e."toSymbol" AS via_symbol,
              e."kind" = 'import' AS import_only,
              e."kind" IN ('maybe', 'implements') AS uncertain,
              e."kind" = 'implements' AS last,
              ARRAY[e."fromFile" || '::' || e."fromSymbol"] AS path
            FROM "SymbolEdge" e
            WHERE e."repositoryId" = ${repositoryId}
              AND (
                (cardinality(${targetFiles}::text[]) > 0 AND e."toFile" = ANY(${targetFiles}::text[])
                  AND (e."toFile" = ANY(${wholeFiles}::text[])
                    OR (e."toFile" || '::' || e."toSymbol") = ANY(${symbolKeys}::text[])
                    -- Someone looking up a plain name also means "Class.name" or "Class::name".
                    OR regexp_replace(e."toSymbol", '^.*([.]|::)', '') = ANY(${looseNames}::text[])))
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
              e."kind" = 'import' AS import_only,
              eg.uncertain OR e."kind" = 'maybe' AS uncertain,
              false AS last,
              eg.path || (e."fromFile" || '::' || e."fromSymbol")
            FROM "SymbolEdge" e
            INNER JOIN edge_graph eg
              ON e."toFile" = eg.from_file
              AND e."toSymbol" = eg.from_symbol
            WHERE e."repositoryId" = ${repositoryId}
              AND eg.hop_depth < 3
              -- Nothing calls a file's top-level code, and importing it is not using it.
              AND eg.from_symbol <> ${MODULE_SYMBOL}
              AND e."kind" NOT IN ('import', 'implements')
              -- Filling in a changed method doesn't affect those who call the replacement.
              AND NOT eg.last
              AND NOT ((e."fromFile" || '::' || e."fromSymbol") = ANY(eg.path))
          )
          SELECT DISTINCT ON (from_file, from_symbol)
            from_file,
            from_symbol,
            from_line,
            hop_depth,
            via_symbol,
            import_only,
            uncertain
          FROM edge_graph
          WHERE cardinality(${plan.preciseFiles}::text[]) = 0
             OR ${includeOwnFiles}
             OR NOT (from_file = ANY(${plan.preciseFiles}::text[]))
          ORDER BY from_file, from_symbol, hop_depth, uncertain, import_only;
        `;

        const listed = new Set(edgeRows.filter((r) => !r.import_only).map((r) => r.from_file));
        preciseResults = edgeRows
          // "This file imports it" adds nothing once something in that file is listed.
          .filter((row) => !row.import_only || !listed.has(row.from_file))
          .map((row): ImpactedChunk => ({
            id: `${row.from_file}::${row.from_symbol}::L${row.from_line}`,
            filePath: row.from_file,
            symbolName: row.import_only ? FILE_IMPORT : row.from_symbol === MODULE_SYMBOL ? TOP_LEVEL : row.from_symbol,
            nodeType: 'symbol',
            hopDepth: Number(row.hop_depth),
            reason: row.import_only ? 'direct_import' : Number(row.hop_depth) <= 1 ? 'direct_call' : 'transitive',
            viaSymbol: row.via_symbol,
            referenceLine: row.import_only ? null : Number(row.from_line),
            resolution: row.uncertain ? 'basic' : engineFor(row.from_file)?.name ?? 'basic',
          }))
          // Closest first, and certain before possible.
          .sort((a, b) => a.hopDepth - b.hopDepth || Number(a.resolution === 'basic') - Number(b.resolution === 'basic'));
      } catch {
        // Ignore query error and allow returning empty / fallback results below.
      }
    }

    const native = plan.nativeFiles.length > 0
      ? await this.traceNative(repositoryId, plan.nativeFiles, (file) =>
          // Names are matched without their class here.
          (symbolsByFile ? symbolsByFile.get(file) ?? [] : modifiedSymbols).map((name) =>
            languageOf(file) === 'py' ? name.slice(name.lastIndexOf('.') + 1) : name.slice(name.lastIndexOf(':') + 1),
          ),
        )
      : [];
    const { jsFiles } = plan;
    if (byNameOnly ? engines.size > 0 : jsFiles.length === 0) {
      return [...preciseResults, ...native];
    }

    const targetKeys = [...buildTargetKeys(jsFiles)];
    // With no files given, the caller is asking about a bare name in any language.
    const allowAllLangs = byNameOnly;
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
    return [...preciseResults, ...native, ...basicResults];
  }

  /** The links between what `calculateBlastRadius` listed, and to the code it was asked about. */
  public async findLinks(repositoryId: string, file: string, symbols: string[], nodes: ImpactedChunk[]): Promise<ImpactLink[]> {
    const roots = new Set(symbols.map((symbol) => symbolKey(file, symbol)));
    const from = nodes.map(keyOfNode);
    const files = [...new Set([file, ...nodes.map((n) => n.filePath)])];
    const edges = nodes.length === 0 ? [] : await prisma.$queryRaw<StoredLink[]>`
      SELECT DISTINCT "fromFile", "fromSymbol", "toFile", "toSymbol", "kind"
      FROM "SymbolEdge"
      WHERE "repositoryId" = ${repositoryId}
        AND "fromFile" = ANY(${files}::text[])
        AND "toFile" = ANY(${files}::text[])
        AND ("fromFile" || '::' || "fromSymbol") = ANY(${from}::text[])
        AND ("toFile" || '::' || "toSymbol") = ANY(${[...from, ...roots]}::text[])
    `;
    return linkImpact(roots, nodes, edges);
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
      symbolName: kind === 'import' ? FILE_IMPORT : chunk.symbolName === MODULE_SYMBOL ? TOP_LEVEL : chunk.symbolName,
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
