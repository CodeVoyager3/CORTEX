import type { NextFunction, Request, Response } from 'express';
import { clerkClient, clerkMiddleware, getAuth } from '@clerk/express';
import rateLimit from 'express-rate-limit';
import { env } from '../../../package/config/env';

export const clerkEnabled = Boolean(env.clerkSecretKey && env.clerkPublishableKey);

if (!clerkEnabled) {
  console.warn(
    '[auth] CLERK_SECRET_KEY / CLERK_PUBLISHABLE_KEY not set — API auth is running in permissive mode.',
  );
}

const githubIdCache = new Map<string, { value: string | null; expiresAt: number }>();
const GITHUB_ID_TTL_MS = 5 * 60 * 1000;

async function resolveClerkGithubUserId(clerkUserId: string): Promise<string | null> {
  const now = Date.now();
  const cached = githubIdCache.get(clerkUserId);
  if (cached && cached.expiresAt > now) return cached.value;

  try {
    const user = await clerkClient.users.getUser(clerkUserId);
    const gh = user.externalAccounts.find(
      (acct) => acct.provider === 'oauth_github' || acct.provider === 'github',
    );
    const value = gh?.providerUserId ?? null;
    githubIdCache.set(clerkUserId, { value, expiresAt: now + GITHUB_ID_TTL_MS });
    return value;
  } catch {
    githubIdCache.set(clerkUserId, { value: null, expiresAt: now + 30_000 });
    return null;
  }
}

/** Attaches Clerk auth context and resolved GitHub numeric user ID when Clerk keys are configured. */
const attachGithubUserId = async (req: Request, _res: Response, next: NextFunction) => {
  try {
    const userId = getAuth(req)?.userId ?? null;
    if (userId) {
      (req as Request & { githubUserId?: string | null }).githubUserId =
        await resolveClerkGithubUserId(userId);
    }
  } catch {
    // Non-fatal — access simply falls back to Clerk userId only.
  }
  next();
};

export const optionalClerkMiddleware = clerkEnabled
  ? [clerkMiddleware(), attachGithubUserId]
  : (_req: Request, _res: Response, next: NextFunction) => next();

/** Returns the authenticated Clerk userId if present, or null for anonymous visitors. */
export function getRequestUserId(req: Request): string | null {
  if (!clerkEnabled) return null;
  return getAuth(req)?.userId ?? null;
}

/** Returns the authenticated user's linked GitHub numeric ID if available. */
export function getRequestGithubUserId(req: Request): string | null {
  if (!clerkEnabled) return null;
  return (req as Request & { githubUserId?: string | null }).githubUserId ?? null;
}

/**
 * Prisma `where` filter scoping `Repository` records to the caller:
 * - Authenticated users see their own repos, repos installed via their linked GitHub account,
 *   and public demo repos (never unowned/other users' private repos).
 * - Anonymous visitors (when Clerk is enabled) only see `isPublicDemo: true` repos.
 * - Local permissive mode (Clerk keys unset) sees all repos.
 */
export function buildRepoAccessWhere(req: Request): Record<string, unknown> {
  if (!clerkEnabled) return {};
  const userId = getRequestUserId(req);
  const githubUserId = getRequestGithubUserId(req);
  if (userId) {
    return {
      OR: [
        { ownerId: userId },
        ...(githubUserId ? [{ installation: { githubUserId } }] : []),
        { isPublicDemo: true },
      ],
    };
  }
  return { isPublicDemo: true };
}

/**
 * Checks whether the caller is allowed to mutate (delete / trigger re-index / review) a repository.
 * Fails closed when Clerk is enabled: ownerless repos and other users' repos are denied unless
 * linked via the caller's verified GitHub App installation.
 */
export function canMutateRepo(
  req: Request,
  repo: {
    ownerId: string | null;
    isPublicDemo: boolean;
    installation?: { githubUserId: string | null } | null;
  },
): boolean {
  if (!clerkEnabled) return true;
  const userId = getRequestUserId(req);
  if (!userId) return false;
  if (repo.ownerId && repo.ownerId === userId) return true;

  const githubUserId = getRequestGithubUserId(req);
  if (
    githubUserId &&
    repo.installation?.githubUserId &&
    repo.installation.githubUserId === githubUserId
  ) {
    return true;
  }

  return false;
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
