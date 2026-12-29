import type { NextFunction, Request, Response } from 'express';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import { env } from '../../../package/config/env';
import { readCookie, unseal, type Session } from '../../../package/auth/session';
import { resolveGithubAccess, type GithubAccess } from '../../../package/github/user-access';

export const SESSION_COOKIE = 'cortex_session';

/** Local development only: everyone sees everything. Must be asked for explicitly. */
export const authDisabled = env.authDisabled;
export const signInConfigured = Boolean(env.githubClientId && env.githubClientSecret);

if (authDisabled) {
  console.warn('[auth] AUTH_DISABLED=true — anyone who can reach this API can see every repository.');
} else if (!signInConfigured) {
  console.warn(
    '[auth] GITHUB_APP_CLIENT_ID / GITHUB_APP_CLIENT_SECRET not set — nobody can sign in; only public demo repositories are visible.',
  );
}

const accessCache = new Map<string, { value: Promise<GithubAccess>; expiresAt: number }>();
const INSTALLED_TTL_MS = 5 * 60 * 1000;
/** Short, so a new installation shows up right after the user returns from GitHub. */
const PENDING_TTL_MS = 5 * 1000;
const MAX_CACHED_USERS = 5_000;

function cachedGithubAccess(session: Session): Promise<GithubAccess> {
  const key = session.githubUserId;
  const cached = accessCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.value;

  if (accessCache.size >= MAX_CACHED_USERS) accessCache.clear();
  const value = resolveGithubAccess({
    githubUserId: session.githubUserId,
    username: session.login,
    userToken: session.token,
  }).catch((err): GithubAccess => {
    console.warn(`[auth] Could not check GitHub access: ${(err as Error).message}`);
    return { status: 'unknown', installations: [] };
  });
  const entry = { value, expiresAt: Infinity };
  accessCache.set(key, entry);
  void value.then(({ status }) => {
    entry.expiresAt = Date.now() + (status === 'installed' ? INSTALLED_TTL_MS : PENDING_TTL_MS);
  });
  return value;
}

/** Asks GitHub again instead of using what we remember, e.g. right after someone installs the App. */
export function refreshGithubAccess(session: Session): Promise<GithubAccess> {
  accessCache.delete(session.githubUserId);
  return cachedGithubAccess(session);
}

export function forgetGithubAccess(githubUserId: string): void {
  accessCache.delete(githubUserId);
}

export interface GithubContext {
  githubUserId: string;
  access: GithubAccess;
}

type AuthedRequest = Request & { session?: Session | null; github?: GithubContext };

/** Reads the session cookie. */
export function attachSession(req: Request, _res: Response, next: NextFunction): void {
  (req as AuthedRequest).session =
    signInConfigured && !authDisabled
      ? unseal<Session>('session', env.githubClientSecret!, readCookie(req.headers.cookie, SESSION_COOKIE))
      : null;
  next();
}

/** Attaches what GitHub says the signed-in user can access. */
export async function attachGithubAccess(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const session = getSession(req);
  if (session) {
    (req as AuthedRequest).github = {
      githubUserId: session.githubUserId,
      access: await cachedGithubAccess(session),
    };
  }
  next();
}

export function getSession(req: Request): Session | null {
  return (req as AuthedRequest).session ?? null;
}

/** The value stored in `Repository.ownerId`, or null for anonymous visitors. */
export function getRequestUserId(req: Request): string | null {
  const session = getSession(req);
  return session ? `github:${session.githubUserId}` : null;
}

/** Returns the caller's GitHub account and app installations, or null for anonymous visitors. */
export function getRequestGithub(req: Request): GithubContext | null {
  return (req as AuthedRequest).github ?? null;
}

/**
 * Repos added by hand before GitHub sign-in are owned by an account ID from the old
 * provider ("user_…") that nobody can hold any more, so the next person to add one may claim it.
 */
export function hasRetiredOwner(repo: { ownerId: string | null; installationId: string | null }): boolean {
  return Boolean(repo.ownerId?.startsWith('user_')) && !repo.installationId;
}

/**
 * Prisma `where` filter scoping `Repository` records to the caller:
 * - Authenticated users see their own repos, repos they installed the App on, repos GitHub says
 *   they can open through a teammate's installation, and public demo repos.
 * - Anonymous visitors only see `isPublicDemo: true` repos.
 * - With AUTH_DISABLED (local development) the caller sees all repos.
 */
export function buildRepoAccessWhere(req: Request): Record<string, unknown> {
  if (authDisabled) return {};
  const userId = getRequestUserId(req);
  if (!userId) return { isPublicDemo: true };
  const github = getRequestGithub(req);
  return {
    OR: [
      { ownerId: userId },
      ...(github ? [{ installation: { githubUserId: github.githubUserId } }] : []),
      ...buildTeamRepoWhere(github?.access),
      { isPublicDemo: true },
    ],
  };
}

/** Per-repo, not per-installation: a teammate may only be allowed into some of an org's repos. */
export function buildTeamRepoWhere(access: GithubAccess | undefined): Record<string, unknown>[] {
  return (access?.installations ?? [])
    .filter((i) => i.repos.length > 0)
    .map((i) => ({
      installation: { githubInstallationId: BigInt(i.id) },
      owner: i.account,
      name: { in: i.repos.map((r) => r.name) },
    }));
}

export interface MutableRepo {
  owner: string;
  name: string;
  ownerId: string | null;
  installation?: { githubUserId: string | null; githubInstallationId: bigint } | null;
}

/** Selects the installation fields `canMutateRepo` needs. */
export const REPO_INSTALLATION_SELECT = {
  select: { githubUserId: true, githubInstallationId: true },
} as const;

/** True when GitHub says a teammate's own permission on this repo allows the action. */
export function teamAllows(
  access: GithubAccess | undefined,
  repo: MutableRepo,
  action: 'run' | 'delete',
): boolean {
  const installation = access?.installations.find(
    (i) => BigInt(i.id) === repo.installation?.githubInstallationId,
  );
  const match = installation?.repos.find((r) => r.owner === repo.owner && r.name === repo.name);
  return Boolean(action === 'delete' ? match?.canAdmin : match?.canPush);
}

/**
 * Checks whether the caller may re-index/review (`run`) or `delete` a repository.
 * Fails closed: allowed for the repo's Cortex owner, the person who
 * installed the App, or a teammate whose GitHub permission covers the action.
 */
export function canMutateRepo(req: Request, repo: MutableRepo, action: 'run' | 'delete'): boolean {
  if (authDisabled) return true;
  const userId = getRequestUserId(req);
  if (!userId) return false;
  if (repo.ownerId === userId) return true;

  const github = getRequestGithub(req);
  if (github && repo.installation?.githubUserId === github.githubUserId) return true;
  return teamAllows(github?.access, repo, action);
}

/** Rejects callers who aren't signed in. */
export function requireApiAuth(req: Request, res: Response, next: NextFunction): void {
  if (!authDisabled && !getSession(req)) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  next();
}

/**
 * Protects the server and its GitHub quota. Counted per user, because requests proxied by the
 * site all share its IP address.
 */
export const apiRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => getRequestUserId(req) ?? ipKeyGenerator(req.ip ?? ''),
  message: { error: 'Too many requests. Please try again in a minute.' },
});
