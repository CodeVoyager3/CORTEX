import type { NextFunction, Request, Response } from 'express';
import { clerkMiddleware, getAuth } from '@clerk/express';
import rateLimit from 'express-rate-limit';
import { env } from '../../../package/config/env';

const clerkEnabled = Boolean(env.clerkSecretKey && env.clerkPublishableKey);

if (!clerkEnabled) {
  console.warn(
    '[auth] CLERK_SECRET_KEY / CLERK_PUBLISHABLE_KEY not set — API auth is running in permissive mode.',
  );
}

/** Attaches Clerk auth context when Clerk keys are configured. */
export const optionalClerkMiddleware = clerkEnabled
  ? clerkMiddleware()
  : (_req: Request, _res: Response, next: NextFunction) => next();

/** Enforces an authenticated Clerk session on protected API routes when Clerk is configured. */
export function requireApiAuth(req: Request, res: Response, next: NextFunction): void {
  if (!clerkEnabled) {
    next();
    return;
  }

  const auth = getAuth(req);
  if (!auth?.userId) {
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
