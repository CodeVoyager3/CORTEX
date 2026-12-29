import type { Request, Response } from 'express';
import { Octokit } from '@octokit/rest';
import { prisma } from '../../../package/db/prisma';
import { cacheGetJson, cacheSetJson } from '../../../package/cache/redis';
import { getOctokit, getPublicOctokit } from '../../../package/github/client';
import { authDisabled, buildRepoAccessWhere, getSession } from '../middleware/auth';

const MAX_REPOS = 30;
const MAX_OPEN = 100;
const MAX_CLOSED = 30;
const TIMEOUT_MS = 8_000;
const CACHE_SECONDS = 45;

export interface PullSummary {
  repositoryId: string;
  number: number;
  title: string;
  author: string | null;
  avatarUrl: string | null;
  state: 'open' | 'draft' | 'merged' | 'closed';
  headSha: string;
  updatedAt: string;
}

export interface GithubPull {
  number: number;
  title: string;
  state: string;
  draft?: boolean | undefined;
  merged_at: string | null;
  updated_at: string;
  user: { login: string; avatar_url: string } | null;
  head: { sha: string };
}

export function toPullSummary(repositoryId: string, pull: GithubPull): PullSummary {
  const state = pull.merged_at ? 'merged' : pull.state !== 'open' ? 'closed' : pull.draft ? 'draft' : 'open';
  return {
    repositoryId,
    number: pull.number,
    title: pull.title,
    author: pull.user?.login ?? null,
    avatarUrl: pull.user?.avatar_url ?? null,
    state,
    headSha: pull.head.sha,
    updatedAt: pull.updated_at,
  };
}

/** Repos without an installation are read as the visitor, never with the server's own token. */
function octokitFor(req: Request, installationId: bigint | undefined): Octokit {
  if (installationId !== undefined) return getOctokit(Number(installationId));
  if (authDisabled) return getOctokit();
  const token = getSession(req)?.token;
  return token ? new Octokit({ auth: token }) : getPublicOctokit();
}

/**
 * GET /api/pulls?repoId= - recent pull requests, live from GitHub. A repository GitHub won't
 * answer for is listed in `failed` instead of failing the whole request.
 */
export async function listPulls(req: Request, res: Response): Promise<void> {
  const { repoId } = req.query;
  try {
    const repos = await prisma.repository.findMany({
      where: { AND: [buildRepoAccessWhere(req), ...(repoId ? [{ id: String(repoId) }] : [])] },
      select: {
        id: true,
        owner: true,
        name: true,
        installation: { select: { githubInstallationId: true } },
      },
      orderBy: { name: 'asc' },
      take: MAX_REPOS,
    });

    const failed: string[] = [];
    const lists = await Promise.all(
      repos.map(async (repo) => {
        const cacheKey = `pulls:${repo.id}`;
        const cached = await cacheGetJson<PullSummary[]>(cacheKey);
        if (cached) return cached;
        try {
          const { pulls } = octokitFor(req, repo.installation?.githubInstallationId).rest;
          const common = {
            owner: repo.owner,
            repo: repo.name,
            sort: 'updated',
            direction: 'desc',
            request: { signal: AbortSignal.timeout(TIMEOUT_MS) },
          } as const;
          const [open, closed] = await Promise.all([
            pulls.list({ ...common, state: 'open', per_page: MAX_OPEN }),
            pulls.list({ ...common, state: 'closed', per_page: MAX_CLOSED }),
          ]);
          const summaries = [...open.data, ...closed.data].map((p) => toPullSummary(repo.id, p));
          void cacheSetJson(cacheKey, summaries, CACHE_SECONDS);
          return summaries;
        } catch (err) {
          console.warn(`[api] Could not list pull requests for ${repo.owner}/${repo.name}: ${(err as Error).message}`);
          failed.push(repo.id);
          return [];
        }
      }),
    );
    res.json({ pulls: lists.flat(), failed });
  } catch (error) {
    console.error('[api] Error listing pull requests:', error);
    res.status(500).json({ error: 'Failed to list pull requests' });
  }
}
