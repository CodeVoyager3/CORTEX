'use client';

import Link from 'next/link';
import type { AccountUsage, UsageInfo } from '@/lib/api';
import { plural } from './bits';
import styles from './dashboard.module.css';
import { useWorkspace } from './workspace';

/** From here on people are told, so a limit never comes as a surprise. */
const WARN_FROM = 0.8;

/** 1 MB is a million bytes here, as in most storage plans. */
export function size(bytes: number): string {
  if (bytes < 100_000) return bytes <= 0 ? '0 MB' : '<0.1 MB';
  const [value, unit] = bytes < 1e9 ? [bytes / 1e6, 'MB'] : [bytes / 1e9, 'GB'];
  return `${value.toLocaleString(undefined, { maximumFractionDigits: value < 10 ? 1 : 0 })} ${unit}`;
}

export const resetDay = (usage: UsageInfo) =>
  new Date(usage.resetsAt).toLocaleDateString(undefined, { day: 'numeric', month: 'long', timeZone: 'UTC' });

/** Pro is on sale, and this account isn't on it. */
export const canUpgrade = (account: AccountUsage) => Boolean(account.billing && !account.billing.subscription);

/** Limits are switched on and apply to this account. */
export const isLimited = (usage: UsageInfo | null, account: AccountUsage | undefined): account is AccountUsage =>
  Boolean(usage?.enforced && account && !account.unlimited);

export const checksUsedUp = (usage: UsageInfo | null, account: AccountUsage | undefined) =>
  isLimited(usage, account) && account.pullRequests >= account.limits.pullRequests;

function messagesFor(usage: UsageInfo, account: AccountUsage): string[] {
  const { limits } = account;
  const checks = `${limits.pullRequests} ${account.plan === 'Free' ? 'free ' : ''}checks`;
  const messages: string[] = [];
  if (account.pullRequests >= limits.pullRequests) {
    messages.push(`${account.account} has used its ${checks} this month. New pull requests aren’t checked until ${resetDay(usage)}.`);
  } else if (account.pullRequests >= WARN_FROM * limits.pullRequests) {
    messages.push(`${account.account} has used ${account.pullRequests} of its ${checks} this month.`);
  }
  if (account.storageBytes >= limits.storageBytes) {
    messages.push(`${account.account}’s storage is full. Cortex may stop updating its repositories until you remove one.`);
  } else if (account.storageBytes >= WARN_FROM * limits.storageBytes) {
    messages.push(`${account.account} has ${size(limits.storageBytes - account.storageBytes)} of storage left.`);
  }
  return messages;
}

/** Shown on every page of the dashboard once an account gets close to a limit. */
export function LimitNotice() {
  const { usage } = useWorkspace();
  if (!usage) return null;
  const limited = usage.accounts.filter((a) => isLimited(usage, a));
  const messages = limited.flatMap((a) => messagesFor(usage, a));
  if (messages.length === 0) return null;
  return (
    <div className={styles.banner} role="status">
      <div>{messages.map((text) => <p key={text}>{text}</p>)}</div>
      <Link href="/dashboard/usage">{limited.some(canUpgrade) ? 'See usage and upgrade' : 'See usage'}</Link>
    </div>
  );
}

/** What each account still has room for, next to where repositories are added. */
export function RoomLeft() {
  const { usage } = useWorkspace();
  const limited = usage?.accounts.filter((a) => isLimited(usage, a)) ?? [];
  if (!usage || limited.length === 0) return null;
  return (
    <ul className={styles.room}>
      {limited.map((account) => {
        const left = Math.max(0, account.limits.repositories - account.repositories);
        return (
          <li key={account.account}>
            {left > 0
              ? `${account.account} can add ${plural(left, 'more repository', 'more repositories')} and has ${size(Math.max(0, account.limits.storageBytes - account.storageBytes))} of storage left.`
              : `${account.account} uses all ${account.limits.repositories} repositories of the ${account.plan} plan. Remove one to add another.`}
          </li>
        );
      })}
    </ul>
  );
}
