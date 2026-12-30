import { PgBoss, type JobWithMetadata } from 'pg-boss';
import { assertPresent, env } from '../config/env';
import { prisma } from '../db/prisma';

/**
 * Shared queue contract backed by PostgreSQL (`pg-boss` / `SKIP LOCKED`).
 *
 * Replaces BullMQ + Redis so all background job state lives inside the
 * existing PostgreSQL database with zero idle Redis polling commands.
 */

export const QUEUE_NAMES = {
  // Historical name: renaming it would strand jobs already queued in production.
  index: 'rag-queue',
  review: 'review-queue',
} as const;

export type QueueName = (typeof QUEUE_NAMES)[keyof typeof QUEUE_NAMES];

const DEFAULT_QUEUE_POLICY = {
  retryLimit: 3,
  retryDelay: 2,
  retryBackoff: true,
  deleteAfterSeconds: 3 * 24 * 3600,
} as const;

let bossInstance: PgBoss | null = null;
let initPromise: Promise<PgBoss> | null = null;

export function getBoss(): PgBoss {
  if (!bossInstance) {
    bossInstance = new PgBoss({
      connectionString: assertPresent(env.databaseUrl, 'DATABASE_URL'),
      schema: 'pgboss',
    });
    bossInstance.on('error', (err) => {
      console.error('[pg-boss] Error:', err);
    });
  }
  return bossInstance;
}

/** Starts pg-boss once and ensures both CORTEX queues exist. */
export async function initQueues(): Promise<PgBoss> {
  if (!initPromise) {
    initPromise = (async () => {
      const boss = getBoss();
      await boss.start();
      await boss.createQueue(QUEUE_NAMES.index, DEFAULT_QUEUE_POLICY);
      await boss.createQueue(QUEUE_NAMES.review, DEFAULT_QUEUE_POLICY);
      return boss;
    })().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}

/** A file changed in a push, normalized from the GitHub commit list. */
export interface ChangedFileRef {
  path: string;
  status: 'added' | 'modified' | 'removed';
}

export type IndexJobData =
  | { kind: 'install'; installationId?: number; owner: string; repo: string }
  | { kind: 'manual'; installationId?: number; owner: string; repo: string }
  | {
      kind: 'push';
      installationId?: number;
      owner: string;
      repo: string;
      headSha: string;
      changedFiles: ChangedFileRef[];
    };

export interface ReviewJobData {
  installationId?: number;
  owner: string;
  repo: string;
  prNumber: number;
  /** Someone pressed Check and is waiting for this very job. */
  requested?: boolean;
}

export interface EnqueueOptions {
  jobId?: string;
  singletonKey?: string;
}

export interface QueueCounts {
  waiting: number;
  active: number;
  completed: number;
  failed: number;
}

export interface NormalizedJobInfo<T = unknown> {
  id: string;
  name: string;
  data: T;
  state: 'waiting' | 'active' | 'completed' | 'failed';
  failedReason: string | null;
  returnValue: unknown;
}

function mapPgBossState(state: JobWithMetadata['state']): NormalizedJobInfo['state'] {
  switch (state) {
    case 'active':
      return 'active';
    case 'completed':
      return 'completed';
    case 'failed':
    case 'cancelled':
      return 'failed';
    case 'created':
    case 'retry':
    default:
      return 'waiting';
  }
}

/**
 * Takes turns between GitHub accounts: the more jobs an account already has waiting, the further
 * back its next one goes. Someone adding fifty repositories can't hold up everyone else.
 */
async function fairPriority(queueName: QueueName, owner: string): Promise<number> {
  try {
    const [row] = await prisma.$queryRaw<Array<{ waiting: number }>>`
      SELECT COUNT(*)::int AS waiting FROM pgboss.job
      WHERE name = ${queueName} AND state IN ('created', 'retry') AND lower(data->>'owner') = ${owner.toLowerCase()}
    `;
    return -(row?.waiting ?? 0);
  } catch (error) {
    console.warn('[queue] Could not take turns:', (error as Error).message);
    return 0;
  }
}

/**
 * Whether a later job makes this one pointless: a newer push to the same repository, or to the
 * same pull request. Also stops a retried old push from replacing newer code.
 */
export async function isSuperseded(queueName: QueueName, jobId: string, data: { owner: string; repo: string; prNumber?: number }): Promise<boolean> {
  try {
    const pullRequest = data.prNumber === undefined ? null : String(data.prNumber);
    const rows = await prisma.$queryRaw<Array<{ id: string }>>`
      SELECT later.id::text AS id FROM pgboss.job later
      JOIN pgboss.job this ON this.name = later.name AND this.id = ${jobId}::uuid
      WHERE later.name = ${queueName} AND later.created_on > this.created_on
        AND later.state NOT IN ('failed', 'cancelled')
        AND later.data->>'owner' = ${data.owner} AND later.data->>'repo' = ${data.repo}
        AND (${pullRequest}::text IS NULL OR later.data->>'prNumber' = ${pullRequest}::text)
      LIMIT 1
    `;
    return rows.length > 0;
  } catch (error) {
    console.warn('[queue] Could not look for a newer job:', (error as Error).message);
    return false;
  }
}

export function createQueueClient<T extends { owner: string }>(queueName: QueueName) {
  return {
    name: queueName,

    async add(
      _jobName: string,
      data: T,
      options?: EnqueueOptions,
    ): Promise<{ id: string }> {
      const boss = await initQueues();
      const singletonKey = options?.singletonKey ?? options?.jobId;
      const id = await boss.send(queueName, data, {
        priority: await fairPriority(queueName, data.owner),
        ...(singletonKey ? { singletonKey } : {}),
      });
      if (!id) {
        if (singletonKey) {
          return { id: singletonKey };
        }
        throw new Error(`Failed to enqueue job on ${queueName}`);
      }
      return { id };
    },

    async getJob(id: string): Promise<NormalizedJobInfo<T> | null> {
      const boss = await initQueues();
      const job = await boss.getJobById<T>(queueName, id);
      if (!job) return null;
      return {
        id: job.id,
        name: job.name,
        data: job.data,
        state: mapPgBossState(job.state),
        failedReason:
          job.state === 'failed' && job.output
            ? JSON.stringify(job.output)
            : null,
        returnValue: job.state === 'completed' ? job.output ?? null : null,
      };
    },

    async getCounts(): Promise<QueueCounts> {
      const boss = await initQueues();
      const stats = await boss.getQueue(queueName);
      if (!stats) {
        return { waiting: 0, active: 0, completed: 0, failed: 0 };
      }
      const waiting = (stats.queuedCount ?? 0) + (stats.deferredCount ?? 0);
      const active = stats.activeCount ?? 0;
      const failed = stats.failedCount ?? 0;
      const completed = Math.max(0, (stats.totalCount ?? 0) - waiting - active - failed);
      return { waiting, active, completed, failed };
    },
  };
}
