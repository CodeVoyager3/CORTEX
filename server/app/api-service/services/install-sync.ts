import { prisma, upsertInstallation } from '../../../package/db/prisma';
import { githubAppKeyReadable } from '../../../package/config/env';
import { createAppOctokit } from '../../../package/github/app-auth';
import { listInstallationRepos } from '../../../package/github/client';
import { statusOf, type AccessProblem, type GithubAccess, type InstallStatus, type UserInstallation } from '../../../package/github/user-access';
import { rememberAccount } from '../../../package/usage/accounts';
import { roomForRepositories } from '../../../package/usage/enforce';
import { AUTO_ADD_MAX, addRepository } from '../../../package/repos/selection';
import { indexQueue } from '../queues';

/** A repository that is already queued isn't queued again within this time. */
const REQUEUE_MS = 10 * 60 * 1000;
const queuedAt = new Map<string, number>();

export type RepoName = { owner: string; name: string };

export interface SyncResult {
  status: InstallStatus;
  accounts: string[];
  /** Repositories GitHub says the caller has given Cortex, added or not. Nothing is stored for the rest. */
  repos: RepoName[];
  /** Reading jobs started by this call. */
  jobs: Array<{ repo: string; jobId: string }>;
  problem?: AccessProblem;
  /** Why some or all of `add` wasn't added: the account's limit. */
  limit?: string;
}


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

/** Starts reading a repository unless it was read before or is already queued. */
async function read(repo: { owner: string; name: string; lastIndexedSha: string | null }, installationId: number, jobs: SyncResult['jobs']) {
  const key = `${repo.owner}/${repo.name}`;
  if (repo.lastIndexedSha || Date.now() - (queuedAt.get(key) ?? 0) < REQUEUE_MS) return;
  const job = await indexQueue.add('index-repo', { kind: 'install', installationId, owner: repo.owner, repo: repo.name });
  queuedAt.set(key, Date.now());
  jobs.push({ repo: key, jobId: job.id });
}

const sameRepo = (a: RepoName, b: RepoName) =>
  a.owner.toLowerCase() === b.owner.toLowerCase() && a.name.toLowerCase() === b.name.toLowerCase();

/**
 * Asks GitHub what the caller gave Cortex. Repositories already added are linked and read if
 * needed; new ones are only listed, unless there are so few that adding them is clearly the point.
 * `add` names repositories to add now; anything the caller wasn't granted is ignored.
 */
export async function syncInstallations(
  access: GithubAccess,
  githubUserId: string,
  add: RepoName[] = [],
): Promise<SyncResult> {
  const result: SyncResult = {
    status: access.status,
    accounts: access.installations.map((i) => i.account).filter(Boolean),
    repos: [],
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
    const granted = await grantedRepos(installation, githubUserId);
    result.repos.push(...granted);

    const row = await upsertInstallation(installation.id, installation.account);
    await rememberAccount(installation.accountId, installation.account);
    if (installation.accountId === githubUserId && row.githubUserId !== githubUserId) {
      await prisma.installation.update({ where: { id: row.id }, data: { githubUserId } });
    }

    const stored = await prisma.repository.findMany({
      where: { owner: { in: [...new Set(granted.map((r) => r.owner))], mode: 'insensitive' } },
      select: { owner: true, name: true },
    });
    const added = granted.filter((repo) => stored.some((s) => sameRepo(s, repo)));
    const chosen = granted.filter((repo) => add.some((a) => sameRepo(a, repo)));
    const obvious = added.length === 0 && granted.length <= AUTO_ADD_MAX ? granted : [];

    // What is already watched stays, also above the limit. Someone's own choice is taken whole or
    // not at all, so they decide which ones to leave out.
    const fresh = chosen.length > 0 ? chosen.filter((repo) => !added.includes(repo)) : obvious;
    const { left, problem } = await roomForRepositories({ id: installation.accountId, login: installation.account }, fresh.length);
    if (problem && chosen.length > 0) result.limit = problem;
    const accepted = problem && chosen.length > 0 ? [] : fresh.slice(0, left);

    for (const repo of new Set([...added, ...accepted])) {
      await read(await addRepository(repo.owner, repo.name, row.id), installation.id, result.jobs);
    }
  }
  result.repos.sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }));
  return result;
}
