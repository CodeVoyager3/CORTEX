import type { Request, Response } from 'express';
import { prisma } from '../../../package/db/prisma';
import { env, githubAppConfigured, upstashConfigured } from '../../../package/config/env';
import type { QueueCounts } from '../../../package/queue';
import { indexQueue, reviewQueue } from '../queues';

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    promise,
    new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), ms)),
  ]);
}

async function checkDatabase(): Promise<boolean> {
  try {
    await withTimeout(prisma.$queryRaw`SELECT 1`, 3000);
    return true;
  } catch {
    return false;
  }
}

async function safeQueueCounts(queue: typeof indexQueue | typeof reviewQueue): Promise<QueueCounts | null> {
  try {
    return await withTimeout(queue.getCounts(), 3000);
  } catch {
    return null;
  }
}

/**
 * GET /api/health - component-level status for the dashboard. Always answers
 * 200 when the API process itself is up; each dependency reports its own flag
 * so the UI can render precise online/offline states.
 */
export async function getHealth(_req: Request, res: Response): Promise<void> {
  const database = await checkDatabase();

  let queues: { rag: QueueCounts | null; review: QueueCounts | null } | null = null;
  if (database) {
    const [rag, review] = await Promise.all([
      safeQueueCounts(indexQueue),
      safeQueueCounts(reviewQueue),
    ]);
    queues = { rag, review };
  }

  res.json({
    ok: database,
    database,
    redis: database,
    queueBackend: 'pg-boss',
    upstashConfigured,
    cacheBackend: upstashConfigured ? 'upstash-redis' : 'memory',
    githubConfigured: Boolean(env.githubToken) || githubAppConfigured,
    queues,
  });
}
