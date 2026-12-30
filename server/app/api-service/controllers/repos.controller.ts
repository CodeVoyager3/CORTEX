import { HELPER_NODE_TYPES } from '../../../package/ast/languages';
import type { Request, Response } from 'express';
import { prisma, upsertRepository, upsertInstallation } from '../../../package/db/prisma';
import { env, githubAppConfigured } from '../../../package/config/env';
import { createAppOctokit } from '../../../package/github/app-auth';
import { getPublicOctokit } from '../../../package/github/client';
import { QUEUE_NAMES } from '../../../package/queue';
import { indexQueue } from '../queues';
import { roomForRepositories } from '../../../package/usage/enforce';
import {
  REPO_INSTALLATION_SELECT,
  buildRepoAccessWhere,
  canMutateRepo,
  authDisabled,
  getRequestUserId,
  getSession,
  hasRetiredOwner,
} from '../middleware/auth';

/**
 * Parses user input from the dashboard index form.
 * Accepts "https://github.com/owner/name(.git)" and the "owner/name" shorthand;
 * returns null for anything else (including local paths, which the GitHub-based
 * indexing pipeline does not support).
 */
export function parseGithubRepoInput(input: string): { owner: string; name: string } | null {
  let value = input.trim();
  if (!value) return null;

  value = value.replace(/\/+$/, '').replace(/\.git$/i, '').replace(/\/+$/, '');
  if (!value) return null;

  const urlMatch = value.match(/^https?:\/\/(?:www\.)?github\.com\/([^/\s]+)\/([^/\s]+)$/i);
  if (urlMatch && urlMatch[1] && urlMatch[2]) {
    return { owner: urlMatch[1], name: urlMatch[2] };
  }

  const shorthandMatch = value.match(/^([A-Za-z0-9][A-Za-z0-9-_.]*)\/([A-Za-z0-9][A-Za-z0-9-_.]*)$/);
  if (shorthandMatch && shorthandMatch[1] && shorthandMatch[2]) {
    if (shorthandMatch[1].toLowerCase() === 'github.com') return null;
    return { owner: shorthandMatch[1], name: shorthandMatch[2] };
  }

  return null;
}

type ReadState = 'waiting' | 'active' | 'failed';

/** What the queue is doing with repositories that haven't been read yet. */
async function readStates(repos: Array<{ owner: string; name: string; lastIndexedSha: string | null }>): Promise<Map<string, ReadState>> {
  const names = repos.filter((r) => !r.lastIndexedSha).map((r) => `${r.owner}/${r.name}`);
  if (names.length === 0) return new Map();
  try {
    const rows = await prisma.$queryRaw<Array<{ repo: string; state: string }>>`
      SELECT DISTINCT ON (repo) repo, state FROM (
        SELECT (data->>'owner') || '/' || (data->>'repo') AS repo, state::text AS state, created_on
        FROM pgboss.job WHERE name = ${QUEUE_NAMES.index}
      ) jobs
      WHERE repo = ANY(${names}::text[])
      ORDER BY repo, created_on DESC
    `;
    return new Map(
      rows.flatMap(({ repo, state }): Array<[string, ReadState]> =>
        state === 'active' ? [[repo, 'active']] : state === 'failed' || state === 'cancelled' ? [[repo, 'failed']] : state === 'completed' ? [] : [[repo, 'waiting']],
      ),
    );
  } catch (err) {
    console.warn('[api] Could not read queue states:', (err as Error).message);
    return new Map();
  }
}

/** GET /api/repos - all tracked repositories with counts for the dashboard. */
export async function listRepos(req: Request, res: Response): Promise<void> {
  try {
    const repos = await prisma.repository.findMany({
      where: buildRepoAccessWhere(req),
      include: { _count: { select: { chunks: { where: { nodeType: { notIn: HELPER_NODE_TYPES } } }, reviews: { where: { status: { not: 'limited' } } } } } },
      orderBy: { name: 'asc' },
    });

    const repoIds = repos.map((r) => r.id);
    const fileRows =
      repoIds.length > 0
        ? await prisma.codeChunk.findMany({
            where: { repositoryId: { in: repoIds } },
            distinct: ['repositoryId', 'filePath'],
            select: { repositoryId: true },
          })
        : [];
    const fileCounts = new Map<string, number>();
    for (const row of fileRows) {
      fileCounts.set(row.repositoryId, (fileCounts.get(row.repositoryId) ?? 0) + 1);
    }

    const edgeCounts = new Map<string, number>();
    if (repoIds.length > 0) {
      try {
        const grouped = await prisma.symbolEdge.groupBy({
          by: ['repositoryId'],
          where: { repositoryId: { in: repoIds } },
          _count: { _all: true },
        });
        for (const row of grouped) {
          edgeCounts.set(row.repositoryId, row._count._all);
        }
      } catch {
        // SymbolEdge table may not exist yet on unmigrated databases
      }
    }

    const states = await readStates(repos);
    // Only the newest code of these isn't stored; see `claimStorage`.
    const holds = new Map(
      env.freeLimits
        ? (await prisma.repositoryHold.findMany({ where: { repositoryId: { in: repoIds } } }).catch(() => []))
            .map((hold) => [hold.repositoryId, Number(hold.neededBytes)])
        : [],
    );
    res.json(
      repos.map((repo) => ({
        id: repo.id,
        owner: repo.owner,
        name: repo.name,
        lastIndexedSha: repo.lastIndexedSha,
        readState: states.get(`${repo.owner}/${repo.name}`) ?? null,
        neededBytes: holds.get(repo.id) ?? null,
        installationId: repo.installationId,
        isPublicDemo: repo.isPublicDemo,
        fileCount: fileCounts.get(repo.id) ?? 0,
        chunkCount: repo._count.chunks,
        edgeCount: edgeCounts.get(repo.id) ?? 0,
        reviewCount: repo._count.reviews,
      })),
    );
  } catch (error) {
    console.error('[api] Error fetching repositories:', error);
    res.status(500).json({ error: 'Failed to fetch repositories' });
  }
}

/** GET /api/repos/:id - one repository with a sample of chunks + recent reviews. */
export async function getRepo(req: Request<{ id: string }>, res: Response): Promise<void> {
  const { id } = req.params;
  try {
    const repo = await prisma.repository.findFirst({
      where: { AND: [{ id }, buildRepoAccessWhere(req)] },
      include: {
        chunks: {
          take: 10,
          select: { id: true, filePath: true, symbolName: true, nodeType: true },
        },
      },
    });

    if (!repo) {
      res.status(404).json({ error: 'Repository not found' });
      return;
    }

    const reviews = await prisma.pRReview.findMany({
      where: { repositoryId: id },
      include: { issues: true },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });

    res.json({ repo, reviews });
  } catch (error) {
    console.error(`[api] Error fetching repo ${id}:`, error);
    res.status(500).json({ error: 'Failed to fetch repository details' });
  }
}

/**
 * POST /api/repos/index - queue a full GitHub index for the dashboard.
 * The worker resolves the default branch, downloads the zipball and stores the
 * AST chunks; the client polls GET /api/jobs/rag/:jobId for progress.
 */
export async function indexRepo(req: Request, res: Response): Promise<void> {
  try {
    const raw = typeof req.body?.repo === 'string' ? req.body.repo.trim() : '';
    const parsed = raw ? parseGithubRepoInput(raw) : null;

    if (!parsed) {
      res.status(400).json({
        error:
          'Provide a GitHub repository URL (https://github.com/owner/name) or owner/name. Local paths are not supported.',
      });
      return;
    }

    if (!env.githubToken && !githubAppConfigured) {
      res.status(400).json({
        error:
          'GitHub authentication is not configured on the server (set GITHUB_TOKEN or GitHub App credentials).',
      });
      return;
    }

    const userId = getRequestUserId(req);
    const existingRepo = await prisma.repository.findUnique({
      where: { owner_name: { owner: parsed.owner, name: parsed.name } },
      include: { installation: REPO_INSTALLATION_SELECT },
    });

    if (existingRepo && !hasRetiredOwner(existingRepo) && !canMutateRepo(req, existingRepo, 'run')) {
      res.status(403).json({ error: 'Not authorized to index this repository' });
      return;
    }

    // Prevent signed-in users from indexing private repos using the server's fallback GITHUB_TOKEN.
    if (!authDisabled && (!existingRepo || !existingRepo.installationId)) {
      try {
        const probe = getPublicOctokit();
        const { data: ghRepo } = await probe.rest.repos.get({
          owner: parsed.owner,
          repo: parsed.name,
        });
        if (ghRepo.private) {
          res.status(403).json({
            error:
              'Private repositories require installing the GitHub App on that repository.',
          });
          return;
        }
      } catch (err: any) {
        const status = err?.status ?? err?.response?.status;
        if (status === 404 || status === 403 || status === 401) {
          res.status(403).json({
            error:
              'Repository is private or inaccessible. Install the GitHub App or check the URL.',
          });
          return;
        }
        console.error(
          `[api] GitHub visibility check failed for ${parsed.owner}/${parsed.name}:`,
          err?.message ?? err,
        );
        res.status(502).json({
          error:
            'Could not verify repository visibility with GitHub. Please try again.',
        });
        return;
      }
    }

    // Reading again what is already watched is fine; taking on something new needs room.
    const session = getSession(req);
    if (session && (!existingRepo || hasRetiredOwner(existingRepo))) {
      const { problem } = await roomForRepositories({ id: session.githubUserId, login: session.login }, 1);
      if (problem) {
        res.status(403).json({ error: problem });
        return;
      }
    }

    const repo = existingRepo ?? (await upsertRepository(parsed.owner, parsed.name));
    if (userId && (!repo.ownerId || hasRetiredOwner(repo))) {
      await prisma.repository.update({
        where: { id: repo.id },
        data: { ownerId: userId },
      });
    }

    let installationId: number | undefined;
    if (repo.installationId) {
      const installation = await prisma.installation.findUnique({
        where: { id: repo.installationId },
        select: { githubInstallationId: true },
      });
      if (installation) installationId = Number(installation.githubInstallationId);
    } else if (githubAppConfigured && authDisabled) {
      // Only attach App installations automatically in single-tenant local mode;
      // multi-tenant deployments link installations via verified GitHub webhooks.
      try {
        const appOctokit = createAppOctokit();
        const { data: inst } = await appOctokit.rest.apps.getRepoInstallation({
          owner: parsed.owner,
          repo: parsed.name,
        });
        if (inst?.id) {
          installationId = inst.id;
          const accountLogin = (inst.account && 'login' in inst.account) ? (inst.account as any).login : parsed.owner;
          const dbInst = await upsertInstallation(inst.id, accountLogin);
          await prisma.repository.update({
            where: { id: repo.id },
            data: { installationId: dbInst.id },
          });
        }
      } catch (err) {
        console.warn(`[api] Could not resolve App installation for ${parsed.owner}/${parsed.name}:`, (err as Error).message);
      }
    }

    const job = await indexQueue.add('manual-index', {
      kind: 'manual',
      owner: parsed.owner,
      repo: parsed.name,
      ...(installationId !== undefined ? { installationId } : {}),
    });

    res.status(202).json({
      jobId: String(job.id),
      repository: { id: repo.id, owner: repo.owner, name: repo.name },
    });
  } catch (error) {
    console.error('[api] Error queueing repository index:', error);
    res.status(500).json({ error: 'Failed to queue repository indexing' });
  }
}

/**
 * DELETE /api/repos/:id - drop a repository; its index, reviews and issues cascade.
 */
export async function deleteRepo(req: Request<{ id: string }>, res: Response): Promise<void> {
  const { id } = req.params;
  try {
    const repo = await prisma.repository.findUnique({
      where: { id },
      include: { installation: REPO_INSTALLATION_SELECT },
    });
    if (!repo) {
      res.status(404).json({ error: 'Repository not found' });
      return;
    }

    if (!canMutateRepo(req, repo, 'delete')) {
      res.status(403).json({ error: 'Not authorized to delete this repository' });
      return;
    }

    await prisma.repository.delete({ where: { id } });
    res.json({ ok: true });
  } catch (error) {
    console.error(`[api] Error deleting repository ${id}:`, error);
    res.status(500).json({ error: 'Failed to delete repository' });
  }
}
