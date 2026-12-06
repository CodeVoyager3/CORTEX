import { prisma } from '../../../package/db/prisma';
import { buildTargetKeys } from '../../../package/ast/imports';

export interface ImpactedChunk {
  id: string;
  filePath: string;
  symbolName: string;
  nodeType: string;
  hopDepth: number;
  reason: 'direct_import' | 'direct_call' | 'transitive';
  viaSymbol?: string | null;
}

interface RecursiveBlastRow {
  id: string;
  filePath: string;
  symbolName: string;
  nodeType: string;
  hop_depth: number;
  match_reason: string;
  via_symbol: string | null;
}

export function computeBlastRiskScore(
  blastRadius: ImpactedChunk[],
  issueCount = 0,
): number {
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

  const rawScore =
    directCount * 12 +
    hop2Count * 6 +
    hop3Count * 3 +
    impactedFiles.size * 4 +
    issueCount * 10;

  return Math.min(100, Math.max(0, Math.round(rawScore)));
}

export class BlastRadiusService {
  /**
   * Calculates up to 3-hop downstream blast radius using a single recursive
   * PostgreSQL CTE over GIN-indexed `calls` and `resolvedImports` arrays.
   */
  public async calculateBlastRadius(
    repositoryId: string,
    modifiedFiles: string[],
    modifiedSymbols: string[],
  ): Promise<ImpactedChunk[]> {
    if (modifiedFiles.length === 0 && modifiedSymbols.length === 0) {
      return [];
    }

    const targetKeys = [...buildTargetKeys(modifiedFiles)];

    const rows = await prisma.$queryRaw<RecursiveBlastRow[]>`
      WITH RECURSIVE blast_graph AS (
        SELECT
          id,
          "filePath",
          "symbolName",
          "nodeType",
          1 AS hop_depth,
          CASE
            WHEN cardinality(${targetKeys}::text[]) > 0
              AND "resolvedImports" && ${targetKeys}::text[]
              THEN 'direct_import'
            ELSE 'direct_call'
          END AS match_reason,
          NULL::text AS via_symbol,
          ARRAY[id] AS path
        FROM "CodeChunk"
        WHERE "repositoryId" = ${repositoryId}
          AND (
            (cardinality(${targetKeys}::text[]) > 0 AND "resolvedImports" && ${targetKeys}::text[])
            OR (cardinality(${modifiedSymbols}::text[]) > 0 AND "calls" && ${modifiedSymbols}::text[])
          )

        UNION ALL

        SELECT
          c.id,
          c."filePath",
          c."symbolName",
          c."nodeType",
          bg.hop_depth + 1 AS hop_depth,
          'transitive' AS match_reason,
          bg."symbolName" AS via_symbol,
          bg.path || c.id
        FROM "CodeChunk" c
        INNER JOIN blast_graph bg
          ON c."calls" @> ARRAY[bg."symbolName"]
        WHERE c."repositoryId" = ${repositoryId}
          AND bg.hop_depth < 3
          AND NOT (c.id = ANY(bg.path))
      )
      SELECT DISTINCT ON (id)
        id,
        "filePath",
        "symbolName",
        "nodeType",
        hop_depth,
        match_reason,
        via_symbol
      FROM blast_graph
      ORDER BY id, hop_depth ASC;
    `;

    return rows.map((row) => ({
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
    }));
  }
}

export const blastRadiusService = new BlastRadiusService();
