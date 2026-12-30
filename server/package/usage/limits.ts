import { env } from '../config/env';

/** What the Free plan includes. The only place these numbers are set. */
export const FREE_LIMITS = {
  repositories: 3,
  storageBytes: 50_000_000,
  pullRequests: 50,
} as const;

export type Limits = { repositories: number; storageBytes: number; pullRequests: number };

/** A repository already being watched may grow this far past the limit before updates stop. */
export const STORAGE_GRACE = 1.1;
/** New repositories are refused once the whole database is this full. */
export const DATABASE_RESERVE = 0.8;

/** The limits for an account, or null when it has none. */
export function limitsFor(login: string): Limits | null {
  return env.freeLimits && !env.unlimitedAccounts.has(login.toLowerCase()) ? FREE_LIMITS : null;
}

/** 1,234,567 bytes as "1.2 MB". A MB is a million bytes, as in most storage plans. */
export function formatBytes(bytes: number): string {
  const [value, unit] = bytes < 1e9 ? [bytes / 1e6, 'MB'] : [bytes / 1e9, 'GB'];
  return `${value.toLocaleString('en-US', { maximumFractionDigits: value < 10 ? 1 : 0 })} ${unit}`;
}
