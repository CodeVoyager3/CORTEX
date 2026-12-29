import type { Request, Response } from 'express';
import { getInstallUrl, listInstallationRepos } from '../../../package/github/client';
import { githubAppConfigured } from '../../../package/config/env';
import { prisma, upsertInstallation } from '../../../package/db/prisma';
import type { InstallStatus, UserInstallation } from '../../../package/github/user-access';
import { ragQueue } from '../queues';
import { clerkEnabled, getRequestGithub } from '../middleware/auth';

/** How long GitHub's webhook gets to record a new installation before we do it ourselves. */
const WEBHOOK_GRACE_MS = 2 * 60 * 1000;
const recovering = new Set<number>();

/**
 * Records installations whose webhook never reached us (server asleep or restarting), so
 * the user isn't left "installed" with no repositories.
 */
async function recoverMissedInstallations(
  installations: UserInstallation[],
  githubUserId: string,
): Promise<void> {
  for (const inst of installations) {
    if (Date.now() - new Date(inst.createdAt).getTime() < WEBHOOK_GRACE_MS) continue;
    if (recovering.has(inst.id)) continue;
    recovering.add(inst.id);
    try {
      const known = await prisma.installation.findUnique({
        where: { githubInstallationId: BigInt(inst.id) },
        select: { id: true },
      });
      if (known) continue;

      const repos = await listInstallationRepos(inst.id);
      const row = await upsertInstallation(inst.id, inst.account);
      if (inst.accountId === githubUserId) {
        await prisma.installation.update({ where: { id: row.id }, data: { githubUserId } });
      }
      for (const { owner, name } of repos) {
        await ragQueue.add('index-repo', { kind: 'install', installationId: inst.id, owner, repo: name });
      }
      console.log(`[api] Recovered installation ${inst.id}; queued ${repos.length} repo(s)`);
    } catch (err) {
      console.warn(`[api] Could not recover installation ${inst.id}: ${(err as Error).message}`);
    } finally {
      recovering.delete(inst.id);
    }
  }
}

/**
 * GET /api/install-url — the GitHub App install link and whether the CALLER has it installed.
 * `unknown` means we couldn't check; clients must not treat it as "not installed".
 */
export async function getInstall(req: Request, res: Response): Promise<void> {
  const installUrl = getInstallUrl();
  const configured = githubAppConfigured && Boolean(installUrl);
  const github = getRequestGithub(req);

  let status: InstallStatus = 'unknown';
  let accounts: string[] = [];

  if (configured && (github?.githubUserId || !clerkEnabled)) {
    try {
      const rows = await prisma.installation.findMany({
        // Without Clerk the server is single-tenant, so every installation is the caller's.
        where: github?.githubUserId ? { githubUserId: github.githubUserId } : {},
        select: { owner: true },
      });
      const live = github?.access.installations ?? [];
      accounts = [...new Set([...rows.map((r) => r.owner), ...live.map((i) => i.account)])].filter(Boolean);
      if (accounts.length > 0) status = 'installed';
      else status = clerkEnabled ? (github?.access.status ?? 'unknown') : 'not_installed';

      if (github?.githubUserId && live.length > 0) {
        void recoverMissedInstallations(live, github.githubUserId);
      }
    } catch (err) {
      console.error('[api] Error checking installation:', err);
    }
  }

  res.json({
    configured,
    installUrl,
    status,
    accounts,
    needsGithub: github?.linked === false,
  });
}
