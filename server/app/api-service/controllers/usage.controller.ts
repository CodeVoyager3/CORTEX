import type { Request, Response } from 'express';
import { prisma } from '../../../package/db/prisma';
import { env } from '../../../package/config/env';
import { FREE, isExempt, planOf } from '../../../package/usage/limits';
import { billingOf } from './billing.controller';
import { countChecked, groupByAccount, measureRepos, monthsAround, type RepoRow } from '../../../package/usage/usage';
import { REPO_INSTALLATION_SELECT, buildRepoAccessWhere, canMutateRepo, getRequestGithub, getSession } from '../middleware/auth';

const SELECT = {
  id: true, owner: true, name: true, ownerId: true, isPublicDemo: true,
  installation: { select: { ...REPO_INSTALLATION_SELECT.select, owner: true } },
} as const;

/** GitHub's permanent number for each account name. */
async function accountIds(req: Request, logins: string[]): Promise<Map<string, string>> {
  const ids = new Map<string, string>();
  try {
    const known = await prisma.githubAccount.findMany({
      where: { login: { in: logins, mode: 'insensitive' } }, orderBy: { createdAt: 'asc' },
    });
    for (const { id, login } of known) ids.set(login.toLowerCase(), id);
  } catch {
    // Before the migration has run there is nothing extra to count.
  }
  for (const i of getRequestGithub(req)?.access.installations ?? []) if (i.accountId) ids.set(i.account.toLowerCase(), i.accountId);
  const session = getSession(req);
  if (session) ids.set(session.login.toLowerCase(), session.githubUserId);
  return ids;
}

/** GET /api/usage - what each of the caller's GitHub accounts uses, next to the limits of its plan. */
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
    const session = getSession(req);
    const groups = groupByAccount(rows, usage, new Set(open.map((repo) => repo.id)), session?.login ?? null, accounts);
    const ids = await accountIds(req, groups.map((group) => group.account));
    await Promise.all(
      groups.map(async (group) => {
        const id = ids.get(group.account.toLowerCase());
        if (!id) return;
        const mine = rows.filter((row) => (row.installedBy ?? session?.login ?? row.owner).toLowerCase() === group.account.toLowerCase());
        // The count that decides also has what was checked in repositories removed since.
        const checked = await countChecked(id, mine.map((row) => row.id), now).catch(() => group.pullRequests);
        group.removedPullRequests = Math.max(0, checked - group.pullRequests);
        group.pullRequests += group.removedPullRequests;
      }),
    );
    res.json({
      accounts: await Promise.all(
        groups.map(async (group) => {
          const id = ids.get(group.account.toLowerCase());
          const account = id ? { id, login: group.account } : null;
          const plan = (account && env.freeLimits ? await planOf(account).catch(() => FREE) : null) ?? FREE;
          const unlimited = env.freeLimits && isExempt(group.account);
          return {
            ...group, unlimited, plan: plan.name, limits: plan.limits,
            billing: unlimited ? null : await billingOf(req, account).catch(() => null),
          };
        }),
      ),
      enforced: env.freeLimits,
      resetsAt: monthsAround(now).next.toISOString(),
    });
  } catch (error) {
    console.error('[api] Error measuring usage:', error);
    res.status(500).json({ error: 'Your usage couldn’t be measured. Try again in a minute.' });
  }
}
