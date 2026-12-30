import { env } from '../config/env';
import { hasPro } from '../billing/subscriptions';
import type { Account } from './accounts';

export type Limits = { repositories: number; storageBytes: number; pullRequests: number };
export interface Plan {
  id: 'free' | 'pro';
  name: string;
  limits: Limits;
}

/** What each plan includes. The only place these numbers are set. */
export const FREE: Plan = { id: 'free', name: 'Free', limits: { repositories: 3, storageBytes: 50_000_000, pullRequests: 50 } };
export const PRO: Plan = { id: 'pro', name: 'Pro', limits: { repositories: 15, storageBytes: 500_000_000, pullRequests: 500 } };

/** A repository already being watched may grow this far past the limit before updates stop. */
export const STORAGE_GRACE = 1.1;
/** On the Free plan, new repositories are refused once the whole database is this full. */
export const DATABASE_RESERVE = 0.8;

export const isExempt = (login: string): boolean => !env.freeLimits || env.unlimitedAccounts.has(login.toLowerCase());

/** The plan an account is on, or null when no limits apply to it. */
export async function planOf(account: Account): Promise<Plan | null> {
  if (isExempt(account.login)) return null;
  return (await hasPro(account.id)) ? PRO : FREE;
}

/** 1,234,567 bytes as "1.2 MB". A MB is a million bytes, as in most storage plans. */
export function formatBytes(bytes: number): string {
  const [value, unit] = bytes < 1e9 ? [bytes / 1e6, 'MB'] : [bytes / 1e9, 'GB'];
  return `${value.toLocaleString('en-US', { maximumFractionDigits: value < 10 ? 1 : 0 })} ${unit}`;
}
