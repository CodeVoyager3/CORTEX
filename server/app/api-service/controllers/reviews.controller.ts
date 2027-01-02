import type { Request, Response } from 'express';
import { prisma } from '../../../package/db/prisma';
import type { ImpactedChunk } from '../../worker-service/services/blastRadius.service';
import { findOpenable, graphOfReview } from '../graph';
import { reviewQueue } from '../queues';
import {
  REPO_INSTALLATION_SELECT,
  buildRepoAccessWhere,
  canMutateRepo,
  authDisabled,
} from '../middleware/auth';

/** GET /api/reviews - all PR reviews, optionally filtered by ?repoId=. */
export async function listReviews(req: Request, res: Response): Promise<void> {
  const { repoId } = req.query;
  try {
    const accessibleRepos = await prisma.repository.findMany({
      where: {
        AND: [
          buildRepoAccessWhere(req),
          ...(repoId ? [{ id: String(repoId) }] : []),
        ],
      },
      select: { id: true },
    });
    const repoIds = accessibleRepos.map((r) => r.id);

    const reviews =
      repoIds.length > 0
        ? await prisma.pRReview.findMany({
            where: { repositoryId: { in: repoIds } },
            include: {
              _count: { select: { issues: true } },
              repository: { select: { owner: true, name: true } },
            },
            orderBy: { createdAt: 'desc' },
            take: 200,
          })
        : [];
    // The list only needs how many callers are affected; the full trace comes with one review.
    res.json(
      reviews.map(({ blastRadius, ...review }) => ({
        ...review,
        affectedCount: Array.isArray(blastRadius) ? blastRadius.length : 0,
      })),
    );
  } catch (error) {
    console.error('[api] Error fetching PR reviews:', error);
    res.status(500).json({ error: 'Failed to fetch PR reviews' });
  }
}

/** GET /api/findings - findings from the latest finished review of each pull request. */
export async function listFindings(req: Request, res: Response): Promise<void> {
  const { repoId } = req.query;
  try {
    const repos = await prisma.repository.findMany({
      where: { AND: [buildRepoAccessWhere(req), ...(repoId ? [{ id: String(repoId) }] : [])] },
      select: { id: true },
    });
    const reviews = await prisma.pRReview.findMany({
      where: { repositoryId: { in: repos.map((r) => r.id) }, status: 'completed' },
      distinct: ['repositoryId', 'prNumber'],
      orderBy: { createdAt: 'desc' },
      take: 200,
      select: { id: true, repositoryId: true, prNumber: true, headSha: true, issues: true },
    });
    res.json(
      reviews.flatMap(({ issues, id, ...review }) =>
        issues.map((issue) => ({ ...issue, reviewId: id, ...review, id: issue.id })),
      ),
    );
  } catch (error) {
    console.error('[api] Error fetching findings:', error);
    res.status(500).json({ error: 'Failed to fetch findings' });
  }
}

/** GET /api/reviews/:id - one review with its issues and parent repo. */
export async function getReview(req: Request<{ id: string }>, res: Response): Promise<void> {
  const { id } = req.params;
  try {
    const review = await prisma.pRReview.findUnique({
      where: { id },
      include: { issues: true },
    });

    if (!review) {
      res.status(404).json({ error: 'Review report not found' });
      return;
    }

    const repo = await prisma.repository.findFirst({
      where: { AND: [{ id: review.repositoryId }, buildRepoAccessWhere(req)] },
      select: { owner: true, name: true, lastIndexedSha: true },
    });

    if (!repo) {
      res.status(404).json({ error: 'Review report not found' });
      return;
    }

    const results = (Array.isArray(review.blastRadius) ? review.blastRadius : []) as unknown as ImpactedChunk[];
    const { changed, links } = graphOfReview(results, review.changedSymbols);
    const opens = await findOpenable(review.repositoryId, [...results, ...changed.map((c) => ({ filePath: c.file, symbolName: c.name }))]);
    res.json({
      ...review,
      blastRadius: results.map(({ links: _saved, ...result }) => ({ ...result, opens: opens(result) })),
      graph: { changed: changed.map((c) => ({ ...c, opens: opens({ filePath: c.file, symbolName: c.name }) })), links },
      repository: repo,
    });
  } catch (error) {
    console.error(`[api] Error fetching review ${id}:`, error);
    res.status(500).json({ error: 'Failed to fetch review report' });
  }
}

/**
 * POST /api/reviews - queue a PR review from the dashboard. The review worker
 * fetches the diff, computes the blast radius, checks the rules and posts the CORTEX comment on GitHub.
 */
export async function createReview(req: Request, res: Response): Promise<void> {
  try {
    const owner = typeof req.body?.owner === 'string' ? req.body.owner.trim() : '';
    const repoName = typeof req.body?.repo === 'string' ? req.body.repo.trim() : '';
    const prNumber = Number(req.body?.prNumber);

    if (!owner || !repoName) {
      res.status(400).json({ error: 'owner and repo are required.' });
      return;
    }
    if (!Number.isInteger(prNumber) || prNumber <= 0) {
      res.status(400).json({ error: 'prNumber must be a positive integer.' });
      return;
    }

    const repo = await prisma.repository.findUnique({
      where: { owner_name: { owner, name: repoName } },
      select: {
        id: true,
        owner: true,
        name: true,
        ownerId: true,
        installationId: true,
        installation: REPO_INSTALLATION_SELECT,
      },
    });

    if (!authDisabled) {
      if (!repo || !canMutateRepo(req, repo, 'run')) {
        res.status(403).json({ error: 'Not authorized to review this repository' });
        return;
      }
    }

    let installationId: number | undefined;
    if (repo?.installationId) {
      const inst = await prisma.installation.findUnique({
        where: { id: repo.installationId },
        select: { githubInstallationId: true },
      });
      if (inst) installationId = Number(inst.githubInstallationId);
    }

    const job = await reviewQueue.add('review-pr', {
      owner,
      repo: repoName,
      prNumber,
      requested: true,
      ...(installationId !== undefined ? { installationId } : {}),
    });
    res.status(202).json({ jobId: String(job.id) });
  } catch (error) {
    console.error('[api] Error queueing PR review:', error);
    res.status(500).json({ error: 'Failed to queue PR review' });
  }
}
