import type { NextFunction, Request, Response } from 'express';
import { clerkMiddleware, getAuth } from '@clerk/express';
import rateLimit from 'express-rate-limit';
import { env } from '../../../package/config/env';

export const clerkEnabled = Boolean(env.clerkSecretKey && env.clerkPublishableKey);

if (!clerkEnabled) {
  console.warn(
    '[auth] CLERK_SECRET_KEY / CLERK_PUBLISHABLE_KEY not set — API auth is running in permissive mode.',
  );
}

/** Attaches Clerk auth context when Clerk keys are configured. */
export const optionalClerkMiddleware = clerkEnabled
  ? clerkMiddleware()
  : (_req: Request, _res: Response, next: NextFunction) => next();

/** Returns the authenticated Clerk userId if present, or null for anonymous visitors. */
export function getRequestUserId(req: Request): string | null {
  if (!clerkEnabled) return null;
  return getAuth(req)?.userId ?? null;
}

/**
 * Prisma `where` filter scoping `Repository` records to the caller:
 * - Authenticated users see ONLY their own repos and public demo repos (never ownerless private repos).
 * - Anonymous visitors (when Clerk is enabled) only see `isPublicDemo: true` repos.
 * - Local permissive mode (Clerk keys unset) sees all repos.
 */
export function buildRepoAccessWhere(req: Request): Record<string, unknown> {
  if (!clerkEnabled) return {};
  const userId = getRequestUserId(req);
  if (userId) {
    return {
      OR: [{ ownerId: userId }, { isPublicDemo: true }],
    };
  }
  return { isPublicDemo: true };
}

/**
 * Checks whether the caller is allowed to mutate (delete / trigger re-index / review) a repository.
 * Fails closed when Clerk is enabled: ownerless repos and other users' repos are denied.
 */
export function canMutateRepo(
  req: Request,
  repo: { ownerId: string | null; isPublicDemo: boolean },
): boolean {
  if (!clerkEnabled) return true;
  const userId = getRequestUserId(req);
  if (!userId) return false;
  if (repo.isPublicDemo && repo.ownerId !== userId) return false;
  return Boolean(repo.ownerId && repo.ownerId === userId);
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
  max: 90,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests. Please try again in a minute.' },
});
