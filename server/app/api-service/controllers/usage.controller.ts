import type { Request, Response } from 'express';
import { prisma } from '../../../package/db/prisma';
import { FREE_LIMITS, LIMITS_ENFORCED } from '../../../package/usage/limits';
import { groupByAccount, measureRepos, monthsAround, type RepoRow } from '../../../package/usage/usage';
import { REPO_INSTALLATION_SELECT, buildRepoAccessWhere, canMutateRepo, getRequestGithub, getSession } from '../middleware/auth';

const SELECT = {
  id: true, owner: true, name: true, ownerId: true, isPublicDemo: true,
  installation: { select: { ...REPO_INSTALLATION_SELECT.select, owner: true } },
} as const;

/** GET /api/usage - what each of the caller's GitHub accounts uses, next to the planned limits. */
export async function getUsage(req: Request, res: Response): Promise<void> {
  try {
    const now = new Date();
    const open = (await prisma.repository.findMany({ where: buildRepoAccessWhere(req), select: SELECT }))
      // Everyone can open the demo, but it only counts for whoever runs it.
      .filter((repo) => !repo.isPublicDemo || canMutateRepo(req, repo, 'run'));
    const accounts = [
      ...new Set([
        ...open.flatMap((repo) => (repo.installation ? [repo.installation.owner] : [])),
        ...(getRequestGithub(req)?.access.installations.map((i) => i.account) ?? []),
      ]),
    ].filter(Boolean);
    const others = await prisma.repository.findMany({
      where: {
        id: { notIn: open.map((repo) => repo.id) },
        OR: accounts.map((account) => ({ installation: { owner: { equals: account, mode: 'insensitive' as const } } })),
      },
      select: SELECT,
    });

    const all = [...open, ...others];
    const rows: RepoRow[] = all.map(({ id, owner, name, installation }) => ({
      id, owner, name, installedBy: installation?.owner ?? null,
    }));
    const usage = await measureRepos(all.map((repo) => repo.id), now);
    res.json({
      accounts: groupByAccount(rows, usage, new Set(open.map((repo) => repo.id)), getSession(req)?.login ?? null, accounts),
      limits: FREE_LIMITS,
      enforced: LIMITS_ENFORCED,
      resetsAt: monthsAround(now).next.toISOString(),
    });
  } catch (error) {
    console.error('[api] Error measuring usage:', error);
    res.status(500).json({ error: 'Your usage couldn’t be measured. Try again in a minute.' });
  }
}
