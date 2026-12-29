import { Octokit } from '@octokit/rest';
import { env, githubAppConfigured } from '../config/env';
import { createAppOctokit } from './app-auth';

/**
 * Answers "has THIS person installed the GitHub App, and which repos can they
 * open?" by asking GitHub, so one user's installation never leaks into another's.
 */

export type InstallStatus = 'installed' | 'not_installed' | 'unknown';

export interface AccessibleRepo {
  owner: string;
  name: string;
  /** Can push code, so may re-index and run reviews. */
  canPush: boolean;
  /** Administers the repo, so may remove it from Cortex. */
  canAdmin: boolean;
}

export interface UserInstallation {
  id: number;
  account: string;
  accountId: string;
  createdAt: string;
  repos: AccessibleRepo[];
}

/**
 * Why GitHub couldn't give a full answer:
 * `signin`: the user's own sign-in was refused; signing in again fixes it.
 * `app_mismatch`: the server's client ID and App ID belong to different GitHub Apps.
 * `app_key_format`: the server's private key can't be read at all.
 * `app_key`: the App ID is right, but the private key isn't one of this App's.
 * `app_credentials`: GitHub refused the App ID and private key, and we can't tell which is wrong.
 */
export type AccessProblem = 'signin' | 'app_mismatch' | 'app_key_format' | 'app_key' | 'app_credentials';

export interface GithubAccess {
  status: InstallStatus;
  installations: UserInstallation[];
  problem?: AccessProblem;
}

export interface GithubIdentity {
  githubUserId: string;
  username: string | null;
  /** The user's own GitHub token. Lists installations only if a GitHub App issued it. */
  userToken: string | null;
}

/** The GitHub calls this module needs; swapped for fakes in tests. */
export interface AccessClients {
  user: (token: string) => Pick<Octokit, 'paginate' | 'rest'>;
  app: () => Pick<Octokit, 'rest'>;
  appId: string | undefined;
}

const TIMEOUT_MS = 8_000;

const defaultClients: AccessClients = {
  user: (token) => new Octokit({ auth: token }),
  app: createAppOctokit,
  appId: env.githubAppId,
};

export function statusOf(err: unknown): number | undefined {
  return (err as { status?: number } | null)?.status;
}

/** Every installation the user can reach, including ones a teammate set up. */
async function viaUserToken(
  token: string,
  clients: AccessClients,
): Promise<{ installations: UserInstallation[] } | { installations: null; problem?: AccessProblem }> {
  try {
    const octokit = clients.user(token);
    const request = { signal: AbortSignal.timeout(TIMEOUT_MS) };
    const all = await octokit.paginate(octokit.rest.apps.listInstallationsForAuthenticatedUser, {
      per_page: 100,
      request,
    });
    const ours = all.filter((i) => String(i.app_id) === clients.appId);
    // A user token only ever lists the App that issued it, so other IDs mean the settings disagree.
    if (all.length > 0 && ours.length === 0) return { installations: null, problem: 'app_mismatch' };
    const installations = await Promise.all(
      ours.map(async (i) => {
        const repos = await octokit.paginate(
          octokit.rest.apps.listInstallationReposForAuthenticatedUser,
          { installation_id: i.id, per_page: 100, request },
        );
        return {
          id: i.id,
          account: i.account && 'login' in i.account ? i.account.login : '',
          accountId: String(i.account?.id ?? ''),
          createdAt: i.created_at,
          repos: repos.map((r) => ({
            owner: r.owner.login,
            name: r.name,
            canPush: Boolean(r.permissions?.push),
            canAdmin: Boolean(r.permissions?.admin),
          })),
        };
      }),
    );
    return { installations };
  } catch (err) {
    const status = statusOf(err);
    console.warn(`[github] User installation lookup unavailable (${status ?? 'network'})`);
    // 401: expired or revoked. 403: the token came from an OAuth app, not from this GitHub App.
    if (status === 401) return { installations: null, problem: 'signin' };
    if (status === 403) return { installations: null, problem: 'app_mismatch' };
    return { installations: null };
  }
}

/** Fallback without a usable user token: only sees an installation on the user's personal account. */
async function viaApp(identity: GithubIdentity, clients: AccessClients): Promise<GithubAccess> {
  if (!identity.username) return { status: 'unknown', installations: [] };
  try {
    const { data } = await clients.app().rest.apps.getUserInstallation({
      username: identity.username,
      request: { signal: AbortSignal.timeout(TIMEOUT_MS) },
    });
    // Usernames can be renamed and reused; the numeric ID can't.
    if (String(data.account?.id) !== identity.githubUserId) {
      return { status: 'unknown', installations: [] };
    }
    return {
      status: 'installed',
      installations: [
        {
          id: data.id,
          account: identity.username,
          accountId: identity.githubUserId,
          createdAt: data.created_at,
          repos: [],
        },
      ],
    };
  } catch (err) {
    const status = statusOf(err);
    return {
      status: status === 404 ? 'not_installed' : 'unknown',
      installations: [],
      ...(status === 401 ? { problem: 'app_credentials' as const } : {}),
    };
  }
}

export async function resolveGithubAccess(
  identity: GithubIdentity,
  clients: AccessClients = defaultClients,
): Promise<GithubAccess> {
  if (clients === defaultClients && !githubAppConfigured) {
    return { status: 'unknown', installations: [] };
  }
  if (identity.userToken) {
    const { installations, ...rest } = await viaUserToken(identity.userToken, clients);
    if (installations) {
      return { status: installations.length > 0 ? 'installed' : 'not_installed', installations };
    }
    const access = await viaApp(identity, clients);
    // What the user's own sign-in told us is more specific, so it goes first.
    const problem = ('problem' in rest ? rest.problem : undefined) ?? access.problem;
    // Not on their own account, but they may have it through an organisation we couldn't ask about.
    if (problem && access.status === 'not_installed') return { status: 'unknown', installations: [], problem };
    return { ...access, ...(problem ? { problem } : {}) };
  }
  return viaApp(identity, clients);
}
