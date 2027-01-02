import { env } from '../../package/config/env';
import { prisma } from '../../package/db/prisma';
import { KEEP_DAYS, MINUTE, slotStart, summarize, type History, type Slot } from './history';

export interface Live {
  database: boolean;
  jobs: boolean;
  github: boolean;
  /** How long the database took to answer, in milliseconds. */
  databaseMs: number | null;
  checkedAt: string;
}

const TIMEOUT_MS = 5_000;
/** Visitors share one look at the parts instead of causing one each. */
const LIVE_FOR_MS = 10_000;
const HISTORY_FOR_MS = 30_000;

async function within<T>(ms: number, work: Promise<T>): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([work, new Promise<never>((_, fail) => { timer = setTimeout(() => fail(new Error('timeout')), ms); })]);
  } finally {
    clearTimeout(timer);
  }
}

async function databaseMs(): Promise<number | null> {
  const started = performance.now();
  try {
    await within(TIMEOUT_MS, prisma.$queryRaw`SELECT 1`);
    return Math.round(performance.now() - started);
  } catch {
    return null;
  }
}

/** Stuck means work has waited for ten minutes while none was being done. A long queue alone is fine. */
async function jobsMove(): Promise<boolean> {
  try {
    const [row] = await within(TIMEOUT_MS, prisma.$queryRaw<Array<{ stuck: boolean }>>`
      SELECT
        EXISTS (SELECT 1 FROM pgboss.job WHERE state IN ('created', 'retry') AND start_after < now() - interval '10 minutes')
        AND NOT EXISTS (SELECT 1 FROM pgboss.job WHERE state = 'active' AND started_on > now() - interval '30 minutes')
        AND NOT EXISTS (SELECT 1 FROM pgboss.job WHERE completed_on > now() - interval '10 minutes')
        AS stuck
    `);
    return row?.stuck !== true;
  } catch {
    return false;
  }
}

/** Any answer that isn't a server error will do. This address doesn't count against GitHub's limits. */
async function githubAnswers(): Promise<boolean> {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetch('https://api.github.com/rate_limit', {
        headers: { 'User-Agent': 'cortex-uptime' },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      await response.body?.cancel();
      if (response.status < 500) return true;
    } catch {
      // Tried once more, so a single lost request isn't reported as an outage.
    }
  }
  return false;
}

async function look(): Promise<Live> {
  const [ms, github] = await Promise.all([databaseMs(), githubAnswers()]);
  return { database: ms !== null, jobs: ms !== null && (await jobsMove()), github, databaseMs: ms, checkedAt: new Date().toISOString() };
}

let latest: { at: number; live: Promise<Live> } | null = null;
export function getLive(maxAge = LIVE_FOR_MS): Promise<Live> {
  if (!latest || Date.now() - latest.at > maxAge) latest = { at: Date.now(), live: look() };
  return latest.live;
}

let cached: { at: number; history: History } | null = null;
/** Null while the history can't be read: the database is down, or its table hasn't been added yet. */
export async function getHistory(): Promise<History | null> {
  if (cached && Date.now() - cached.at < HISTORY_FOR_MS) return cached.history;
  try {
    const slots = await within(TIMEOUT_MS, prisma.uptimeSlot.findMany({ where: { start: { gte: new Date(Date.now() - KEEP_DAYS * 24 * 60 * MINUTE) } } }));
    cached = { at: Date.now(), history: summarize(slots, Date.now()) };
    return cached.history;
  } catch {
    return cached?.history ?? null;
  }
}

type Counts = Omit<Slot, 'start'>;
/** Checks that couldn't be stored yet, because the database itself was down. */
const waiting = new Map<number, Counts>();

async function store(): Promise<void> {
  for (const [start, counts] of [...waiting].sort(([a], [b]) => a - b)) {
    const add = { checks: { increment: counts.checks }, database: { increment: counts.database }, jobs: { increment: counts.jobs }, github: { increment: counts.github } };
    await prisma.uptimeSlot.upsert({ where: { start: new Date(start) }, create: { start: new Date(start), ...counts }, update: add });
    waiting.delete(start);
  }
}

let warned = false;
async function check(): Promise<void> {
  const at = slotStart(Date.now());
  const live = await getLive(MINUTE / 4);
  const counts = waiting.get(at) ?? { checks: 0, database: 0, jobs: 0, github: 0 };
  counts.checks += 1;
  for (const part of ['database', 'jobs', 'github'] as const) counts[part] += Number(live[part]);
  waiting.set(at, counts);
  // A database that stays away must not fill the memory.
  while (waiting.size > 24 * 6) waiting.delete(Math.min(...waiting.keys()));
  if (!live.database) return;
  try {
    await store();
    if (new Date().getMinutes() === 0) await prisma.uptimeSlot.deleteMany({ where: { start: { lt: new Date(Date.now() - (KEEP_DAYS + 1) * 24 * 60 * MINUTE) } } });
  } catch (error) {
    if (!warned) console.warn(`[Uptime] History isn't being recorded. Has the database been updated? ${(error as Error).message.split('\n').at(-1)}`);
    warned = true;
  }
}

let savedFor = 0;
/**
 * The website keeps a copy of the history for when this server is down. Opening the page once in every
 * slot keeps that copy fresh, even when nobody visits.
 */
async function refreshCopy(): Promise<void> {
  const slot = slotStart(Date.now());
  if (!env.siteUrl || slot === savedFor) return;
  savedFor = slot;
  try {
    const response = await fetch(`${env.siteUrl}/uptime`, { headers: { 'User-Agent': 'cortex-uptime' }, signal: AbortSignal.timeout(TIMEOUT_MS * 2) });
    await response.body?.cancel();
  } catch {
    // The copy just stays as it was.
  }
}

let running = false;
/** Checks every part once a minute for as long as the server runs. */
export function startUptimeMonitor(): void {
  const tick = async () => {
    if (running) return;
    running = true;
    await check().catch((error: Error) => console.warn(`[Uptime] ${error.message}`));
    running = false;
    await refreshCopy();
  };
  // The job queue needs a moment to start.
  setTimeout(() => void tick(), 15_000).unref();
  setInterval(() => void tick(), MINUTE).unref();
}
