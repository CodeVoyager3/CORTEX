import type { Request, Response } from 'express';
import { getInstallUrl } from '../../../package/github/client';
import { githubAppConfigured } from '../../../package/config/env';
import { prisma } from '../../../package/db/prisma';
import type { InstallStatus } from '../../../package/github/user-access';
import { authDisabled, getRequestGithub, getSession, refreshGithubAccess } from '../middleware/auth';
import { syncInstallations } from '../services/install-sync';
import { parseGithubRepoInput } from './repos.controller';

/** Most repositories one request may add. */
const MAX_ADD = 100;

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

  if (configured && (github || authDisabled)) {
    try {
      const rows = await prisma.installation.findMany({
        // With auth disabled the server is single-tenant, so every installation is the caller's.
        where: github ? { githubUserId: github.githubUserId } : {},
        select: { owner: true },
      });
      const live = github?.access.installations ?? [];
      accounts = [...new Set([...rows.map((r) => r.owner), ...live.map((i) => i.account)])].filter(Boolean);
      // GitHub's answer wins. Our own record may be out of date, so it only fills in when GitHub couldn't say.
      if (github && github.access.status !== 'unknown') status = github.access.status;
      else if (accounts.length > 0) status = 'installed';
      else status = github ? 'unknown' : 'not_installed';
      if (status === 'not_installed') accounts = [];
    } catch (err) {
      console.error('[api] Error checking installation:', err);
    }
  }

  res.json({
    configured,
    installUrl,
    status,
    accounts,
  });
}

/**
 * POST /api/installations/sync - asks GitHub which repositories the caller gave Cortex. Works even
 * when GitHub's webhooks never reach us. `add` (["owner/name"]) also adds and reads those.
 */
export async function syncInstall(req: Request, res: Response): Promise<void> {
  const session = getSession(req);
  if (!session || !githubAppConfigured) {
    res.json({ status: 'unknown', accounts: [], repos: [], jobs: [] });
    return;
  }
  try {
    const names: unknown[] = Array.isArray(req.body?.add) ? req.body.add.slice(0, MAX_ADD) : [];
    const add = names.flatMap((n) => (typeof n === 'string' ? (parseGithubRepoInput(n) ?? []) : []));
    const access = await refreshGithubAccess(session);
    res.json(await syncInstallations(access, session.githubUserId, add));
  } catch (err) {
    console.error('[api] Could not sync installations:', err);
    res.status(502).json({ error: 'GitHub didn’t answer. Please try again.' });
  }
}
