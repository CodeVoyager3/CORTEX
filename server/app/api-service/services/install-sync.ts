import { prisma, upsertInstallation, upsertRepository } from '../../../package/db/prisma';
import { githubAppKeyReadable } from '../../../package/config/env';
import { createAppOctokit } from '../../../package/github/app-auth';
import { listInstallationRepos } from '../../../package/github/client';
import { statusOf, type AccessProblem, type GithubAccess, type InstallStatus, type UserInstallation } from '../../../package/github/user-access';
import { indexQueue } from '../queues';

/** A repository that is already queued isn't queued again within this time. */
const REQUEUE_MS = 10 * 60 * 1000;
const queuedAt = new Map<string, number>();

export interface SyncResult {
  status: InstallStatus;
  accounts: string[];
  /** Repositories GitHub says the caller has given Cortex. */
  total: number;
  /** Reading jobs started by this call. */
  jobs: Array<{ repo: string; jobId: string }>;
  problem?: AccessProblem;
}

type RepoName = { owner: string; name: string };

/** Which repositories to take on: the ones this person could already run checks on. */
export async function grantedRepos(
  installation: UserInstallation,
  githubUserId: string,
  listAll: (installationId: number) => Promise<RepoName[]> = listInstallationRepos,
): Promise<RepoName[]> {
  if (installation.repos.length > 0) {
    return installation.repos.filter((r) => r.canPush).map(({ owner, name }) => ({ owner, name }));
  }
  // Without a usable user token we only know the account, so ask as the App, for their own account only.
  return installation.accountId === githubUserId ? listAll(installation.id) : [];
}

export async function syncInstallations(access: GithubAccess, githubUserId: string): Promise<SyncResult> {
  const result: SyncResult = {
    status: access.status,
    accounts: access.installations.map((i) => i.account).filter(Boolean),
    total: 0,
    jobs: [],
    ...(access.problem ? { problem: access.problem } : {}),
  };
  if (access.installations.length === 0) return result;

  // Reading needs the App's own key. Find out now rather than leave repositories "reading" forever.
  if (!githubAppKeyReadable) return { ...result, problem: 'app_key_format' };
  try {
    await createAppOctokit().rest.apps.getAuthenticated();
  } catch (err) {
    if (statusOf(err) !== 401) throw err;
    // The user's token already listed this App, so its ID is right and only the key can be wrong.
    console.error(`[api] GitHub refused the App private key: ${(err as Error).message}`);
    return { ...result, problem: 'app_key' };
  }

  for (const installation of access.installations) {
    const repos = await grantedRepos(installation, githubUserId);
    result.total += repos.length;

    const row = await upsertInstallation(installation.id, installation.account);
    if (installation.accountId === githubUserId && row.githubUserId !== githubUserId) {
      await prisma.installation.update({ where: { id: row.id }, data: { githubUserId } });
    }

    const known = await prisma.repository.findMany({
      where: { OR: repos.map(({ owner, name }) => ({ owner, name })) },
      select: { owner: true, name: true, installationId: true, lastIndexedSha: true },
    });
    const byName = new Map(known.map((r) => [`${r.owner}/${r.name}`, r]));

    for (const { owner, name } of repos) {
      const key = `${owner}/${name}`;
      const existing = byName.get(key);
      if (existing?.installationId !== row.id) {
        const repository = await upsertRepository(owner, name);
        await prisma.repository.update({ where: { id: repository.id }, data: { installationId: row.id } });
      }
      if (existing?.lastIndexedSha || Date.now() - (queuedAt.get(key) ?? 0) < REQUEUE_MS) continue;
      const job = await indexQueue.add('index-repo', { kind: 'install', installationId: installation.id, owner, repo: name });
      queuedAt.set(key, Date.now());
      result.jobs.push({ repo: key, jobId: job.id });
    }
  }
  if (result.jobs.length > 0) console.log(`[api] Synced installations; reading ${result.jobs.length} new repo(s)`);
  return result;
}
