import type { NextFunction, Request, Response } from 'express';
import { clerkClient, clerkMiddleware, getAuth } from '@clerk/express';
import rateLimit from 'express-rate-limit';
import { env } from '../../../package/config/env';
import { resolveGithubAccess, type GithubAccess } from '../../../package/github/user-access';

export const clerkEnabled = Boolean(env.clerkSecretKey && env.clerkPublishableKey);

if (!clerkEnabled) {
  console.warn(
    '[auth] CLERK_SECRET_KEY / CLERK_PUBLISHABLE_KEY not set — API auth is running in permissive mode.',
  );
}

export interface GithubContext {
  /** False when the account has no GitHub login linked; null when we couldn't find out. */
  linked: boolean | null;
  githubUserId: string | null;
  access: GithubAccess;
}

const NO_ACCESS: GithubAccess = { status: 'unknown', installations: [] };
const contextCache = new Map<string, { value: Promise<GithubContext>; expiresAt: number }>();
const INSTALLED_TTL_MS = 5 * 60 * 1000;
/** Short, so a new installation shows up right after the user returns from GitHub. */
const PENDING_TTL_MS = 5 * 1000;
const MAX_CACHED_USERS = 5_000;

async function loadGithubContext(clerkUserId: string): Promise<GithubContext> {
  try {
    const user = await clerkClient.users.getUser(clerkUserId);
    const gh = user.externalAccounts.find(
      (acct) => acct.provider === 'oauth_github' || acct.provider === 'github',
    );
    if (!gh?.providerUserId) return { linked: false, githubUserId: null, access: NO_ACCESS };

    const userToken = await clerkClient.users
      .getUserOauthAccessToken(clerkUserId, 'github')
      .then((tokens) => tokens.data[0]?.token ?? null)
      .catch(() => null);
    const access = await resolveGithubAccess({
      githubUserId: gh.providerUserId,
      username: gh.username,
      userToken,
    });
    return { linked: true, githubUserId: gh.providerUserId, access };
  } catch (err) {
    console.warn(`[auth] Could not load GitHub account: ${(err as Error).message}`);
    return { linked: null, githubUserId: null, access: NO_ACCESS };
  }
}

function resolveGithubContext(clerkUserId: string): Promise<GithubContext> {
  const cached = contextCache.get(clerkUserId);
  if (cached && cached.expiresAt > Date.now()) return cached.value;

  if (contextCache.size >= MAX_CACHED_USERS) contextCache.clear();
  const entry = { value: loadGithubContext(clerkUserId), expiresAt: Infinity };
  contextCache.set(clerkUserId, entry);
  void entry.value.then(({ access }) => {
    entry.expiresAt = Date.now() + (access.status === 'installed' ? INSTALLED_TTL_MS : PENDING_TTL_MS);
  });
  return entry.value;
}

type GithubRequest = Request & { github?: GithubContext };

/** Attaches the caller's linked GitHub account and what it can access. */
const attachGithubContext = async (req: Request, _res: Response, next: NextFunction) => {
  try {
    const userId = getAuth(req)?.userId ?? null;
    if (userId) (req as GithubRequest).github = await resolveGithubContext(userId);
  } catch {
    // Non-fatal — access simply falls back to Clerk userId only.
  }
  next();
};

export const optionalClerkMiddleware = clerkEnabled
  ? [clerkMiddleware(), attachGithubContext]
  : (_req: Request, _res: Response, next: NextFunction) => next();

/** Returns the authenticated Clerk userId if present, or null for anonymous visitors. */
export function getRequestUserId(req: Request): string | null {
  if (!clerkEnabled) return null;
  return getAuth(req)?.userId ?? null;
}

/** Returns the caller's GitHub account and app installations, or null for anonymous visitors. */
export function getRequestGithub(req: Request): GithubContext | null {
  if (!clerkEnabled) return null;
  return (req as GithubRequest).github ?? null;
}

/**
 * Prisma `where` filter scoping `Repository` records to the caller:
 * - Authenticated users see their own repos, repos they installed the App on, repos GitHub says
 *   they can open through a teammate's installation, and public demo repos.
 * - Anonymous visitors (when Clerk is enabled) only see `isPublicDemo: true` repos.
 * - Local permissive mode (Clerk keys unset) sees all repos.
 */
export function buildRepoAccessWhere(req: Request): Record<string, unknown> {
  if (!clerkEnabled) return {};
  const userId = getRequestUserId(req);
  if (!userId) return { isPublicDemo: true };
  const github = getRequestGithub(req);
  return {
    OR: [
      { ownerId: userId },
      ...(github?.githubUserId ? [{ installation: { githubUserId: github.githubUserId } }] : []),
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
 * Fails closed when Clerk is enabled: allowed for the repo's Cortex owner, the person who
 * installed the App, or a teammate whose GitHub permission covers the action.
 */
export function canMutateRepo(req: Request, repo: MutableRepo, action: 'run' | 'delete'): boolean {
  if (!clerkEnabled) return true;
  const userId = getRequestUserId(req);
  if (!userId) return false;
  if (repo.ownerId === userId) return true;

  const github = getRequestGithub(req);
  if (github?.githubUserId && repo.installation?.githubUserId === github.githubUserId) return true;
  return teamAllows(github?.access, repo, action);
}

/** Enforces an authenticated Clerk session on mutating API routes when Clerk is configured. */
export function requireApiAuth(req: Request, res: Response, next: NextFunction): void {
  if (!clerkEnabled) {
    next();
    return;
  }

  const userId = getRequestUserId(req);
  if (!userId) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  next();
}

/** Basic per-IP rate limit to protect GitHub/Groq/Pinecone quotas. */
export const apiRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests. Please try again in a minute.' },
});
