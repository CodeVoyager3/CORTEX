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

export interface GithubAccess {
  status: InstallStatus;
  installations: UserInstallation[];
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

function statusOf(err: unknown): number | undefined {
  return (err as { status?: number } | null)?.status;
}

/** Every installation the user can reach, including ones a teammate set up. Null when the token can't tell us. */
async function viaUserToken(token: string, clients: AccessClients): Promise<UserInstallation[] | null> {
  try {
    const octokit = clients.user(token);
    const request = { signal: AbortSignal.timeout(TIMEOUT_MS) };
    const all = await octokit.paginate(octokit.rest.apps.listInstallationsForAuthenticatedUser, {
      per_page: 100,
      request,
    });
    const ours = all.filter((i) => String(i.app_id) === clients.appId);
    return await Promise.all(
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
  } catch (err) {
    // 401/403: expired, or issued by a plain OAuth app. Anything else is transient.
    console.warn(`[github] User installation lookup unavailable (${statusOf(err) ?? 'network'})`);
    return null;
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
    return { status: statusOf(err) === 404 ? 'not_installed' : 'unknown', installations: [] };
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
    const installations = await viaUserToken(identity.userToken, clients);
    if (installations) {
      return { status: installations.length > 0 ? 'installed' : 'not_installed', installations };
    }
  }
  return viaApp(identity, clients);
}
