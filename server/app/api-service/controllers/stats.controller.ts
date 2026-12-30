import type { Request, Response } from 'express';
import { prisma } from '../../../package/db/prisma';
import { buildRepoAccessWhere } from '../middleware/auth';

/**
 * GET /api/stats - dashboard overview counters scoped to accessible repositories.
 */
export async function getStats(req: Request, res: Response): Promise<void> {
  try {
    const repoWhere = buildRepoAccessWhere(req);
    const accessibleRepos = await prisma.repository.findMany({
      where: repoWhere,
      select: { id: true },
    });
    const repoIds = accessibleRepos.map((r) => r.id);

    if (repoIds.length === 0) {
      res.json({
        totalRepos: 0,
        totalReviews: 0,
        totalIssues: 0,
        criticalIssues: 0,
        filesIndexed: 0,
        chunks: 0,
        relationships: 0,
        installations: 0,
      });
      return;
    }

    const [totalReviews, totalIssues, criticalIssues, chunks, installations] = await Promise.all([
      prisma.pRReview.count({ where: { repositoryId: { in: repoIds }, status: { not: 'limited' } } }),
      prisma.issue.count({ where: { review: { repositoryId: { in: repoIds } } } }),
      prisma.issue.count({ where: { severity: 'critical', review: { repositoryId: { in: repoIds } } } }),
      prisma.codeChunk.count({ where: { repositoryId: { in: repoIds } } }),
      prisma.installation.count(),
    ]);

    const [fileRows, relationshipRows] = await Promise.all([
      prisma.$queryRaw<Array<{ count: number }>>`
        SELECT COUNT(DISTINCT ("repositoryId", "filePath"))::int AS count
        FROM "CodeChunk"
        WHERE "repositoryId" = ANY(${repoIds}::text[])
      `,
      prisma.$queryRaw<Array<{ total: number }>>`
        SELECT COALESCE(SUM(COALESCE(cardinality("imports"), 0) + COALESCE(cardinality("calls"), 0)), 0)::int AS total
        FROM "CodeChunk"
        WHERE "repositoryId" = ANY(${repoIds}::text[])
      `,
    ]);

    res.json({
      totalRepos: repoIds.length,
      totalReviews,
      totalIssues,
      criticalIssues,
      filesIndexed: fileRows[0]?.count ?? 0,
      chunks,
      relationships: relationshipRows[0]?.total ?? 0,
      installations,
    });
  } catch (error) {
    console.error('[api] Error fetching dashboard stats:', error);
    res.status(500).json({ error: 'Failed to fetch dashboard statistics' });
  }
}
