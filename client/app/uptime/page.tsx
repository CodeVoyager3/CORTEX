import type { Metadata } from 'next';
import type { UptimeInfo } from '@/lib/api';
import { Uptime } from './uptime';

export const metadata: Metadata = {
  title: 'Uptime | Cortex',
  description: 'Whether Cortex is ready right now, and how it has been running over the last 30 days.',
};

// Rebuilt at most once a minute. When the server doesn't answer, the last good page stays, so the
// history can still be read exactly when people come looking for it.
export const revalidate = 60;

async function lastKnown(): Promise<UptimeInfo | null> {
  const server = (process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001').replace(/\/+$/, '');
  try {
    const response = await fetch(`${server}/api/uptime`, { next: { revalidate: 60 }, signal: AbortSignal.timeout(8_000) });
    const info = response.ok ? ((await response.json()) as UptimeInfo) : null;
    if (info?.history) return info;
    throw new Error('The uptime history isn’t available right now.');
  } catch (error) {
    // Throwing keeps the page that was there before. In development, and while the website is being
    // built, there is none.
    if (process.env.NODE_ENV === 'production' && process.env.NEXT_PHASE !== 'phase-production-build') throw error;
    return null;
  }
}

export default async function UptimePage() {
  return <Uptime known={await lastKnown()} />;
}
