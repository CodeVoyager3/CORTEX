import { isClerkAPIResponseError } from '@clerk/nextjs/errors';

/** Clerk's own explanation when it rejects a request, e.g. GitHub not being enabled. */
export function clerkErrorMessage(err: unknown, fallback: string): string {
  if (!isClerkAPIResponseError(err)) return fallback;
  const reason = err.errors[0];
  console.error('[clerk]', reason?.code, reason?.longMessage ?? reason?.message);
  return reason?.longMessage || reason?.message || fallback;
}
