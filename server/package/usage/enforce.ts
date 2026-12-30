import type { Octokit } from '@octokit/rest';
import { env } from '../config/env';
import { prisma } from '../db/prisma';
import type { ResolvedSymbolEdge } from '../ast/tsEdges';
import { accountOfRepository, repositoriesOf, type Account } from './accounts';
import { billingOpen } from '../billing/subscriptions';
import { DATABASE_RESERVE, FREE, PRO, STORAGE_GRACE, formatBytes, isExempt, planOf, type Plan } from './limits';
import { countChecked, forgetStorage, measureStorage, monthsAround } from './usage';

/**
 * Where the limits are applied. If anything here can't be worked out (the database hasn't been
 * migrated, GitHub doesn't answer), the answer is always "go ahead": a fault on our side must
 * never stop someone's work.
 */
async function orGoAhead<T>(what: string, check: () => Promise<T | null>): Promise<T | null> {
  try {
    return await check();
  } catch (error) {
    console.warn(`[usage] ${what} not checked: ${(error as Error).message}`);
    return null;
  }
}

const monthName = (date: Date) => date.toLocaleDateString('en-GB', { month: 'long', timeZone: 'UTC' });
const dayName = (date: Date) => date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });

// ---------------------------------------------------------------------------
// Repositories
// ---------------------------------------------------------------------------

/** Why no more repositories can be added, or how many still can. */
export interface Room {
  left: number;
  /** Set when `left` is smaller than what was asked for. */
  problem: string | null;
}

export async function roomForRepositories(account: Account, wanted: number): Promise<Room> {
  const free: Room = { left: Infinity, problem: null };
  if (isExempt(account.login) || wanted <= 0) return free;
  const room = await orGoAhead<Room>('Repository limit', async () => {
    const plan = await planOf(account);
    if (!plan) return free;
    // Whoever pays is never turned away for lack of space: that is ours to solve.
    if (plan === FREE && (await databaseIsNearlyFull())) {
      return { left: 0, problem: 'Cortex can’t take on new repositories right now. We’re making room, so try again in a few days.' };
    }
    const used = (await repositoriesOf(account)).length;
    const left = Math.max(0, plan.limits.repositories - used);
    return { left, problem: wanted > left ? repositoryProblem(account.login, used, left, plan) : null };
  });
  return room ?? free;
}

export function repositoryProblem(login: string, used: number, left: number, plan: Plan): string {
  const { repositories } = plan.limits;
  return (left === 0
    ? `${login} already has ${used} ${used === 1 ? 'repository' : 'repositories'}, and the ${plan.name} plan includes ${repositories}. Remove one to add another.`
    : `The ${plan.name} plan includes ${repositories} repositories, so ${login} can add ${left} more.`) + upgradeHint(plan, `${PRO.limits.repositories}`);
}

/** A word about Pro, when someone on Free could buy it. */
const upgradeHint = (plan: Plan, amount: string) => (billingOpen && plan === FREE ? ` Pro includes ${amount}.` : '');

async function databaseIsNearlyFull(): Promise<boolean> {
  if (env.maxDatabaseMb <= 0) return false;
  const [row] = await prisma.$queryRaw<Array<{ bytes: number }>>`SELECT pg_database_size(current_database())::float8 AS bytes`;
  const full = (row?.bytes ?? 0) >= env.maxDatabaseMb * 1e6 * DATABASE_RESERVE;
  if (full) console.error('[usage] The database is nearly full. New repositories are refused until there is room.');
  return full;
}

// ---------------------------------------------------------------------------
// Pull requests
// ---------------------------------------------------------------------------

export interface CheckClaim {
  /** What to tell people when the check may not run. */
  refused: string | null;
  /** Gives the check back, for when it didn't work out. */
  release(): Promise<void>;
}

const ALLOWED: CheckClaim = { refused: null, release: async () => {} };

/** Counts a pull request for this month. One that was already counted can be checked again freely. */
export async function claimCheck(
  repo: { id: string; owner: string; name: string },
  prNumber: number,
  octokit?: Octokit,
  now = new Date(),
): Promise<CheckClaim> {
  const claim = await orGoAhead<CheckClaim>('Pull request limit', async () => {
    const account = await accountOfRepository(repo.id, octokit);
    if (!account) return ALLOWED;
    const { current, next } = monthsAround(now);
    const key = {
      accountId: account.id, month: current, repository: `${repo.owner}/${repo.name}`.toLowerCase(), prNumber,
    };
    if (await prisma.checkedPullRequest.findUnique({ where: { accountId_month_repository_prNumber: key } })) return ALLOWED;

    const plan = await planOf(account);
    if (plan) {
      const before = await prisma.pRReview.findFirst({
        where: { repositoryId: repo.id, prNumber, status: 'completed', createdAt: { gte: current } },
        select: { id: true },
      });
      const used = await countChecked(account.id, (await repositoriesOf(account)).map((r) => r.id), now);
      if (!before && used >= plan.limits.pullRequests) {
        return { ...ALLOWED, refused: checkProblem(account.login, plan, current, next) };
      }
    }
    await prisma.checkedPullRequest.createMany({ data: [key], skipDuplicates: true });
    return {
      refused: null,
      release: async () => {
        await prisma.checkedPullRequest.deleteMany({ where: key }).catch(() => undefined);
      },
    };
  });
  return claim ?? ALLOWED;
}

export function checkProblem(login: string, plan: Plan, current: Date, next: Date): string {
  const checks = `${plan.limits.pullRequests} ${plan === FREE ? 'free ' : ''}checks`;
  return `${login} has used its ${checks} for ${monthName(current)}. They start again on ${dayName(next)}.${upgradeHint(plan, `${PRO.limits.pullRequests} a month`)}`;
}

// ---------------------------------------------------------------------------
// Storage
// ---------------------------------------------------------------------------

/**
 * What a row takes: a fixed part, and its text times a factor (text is compressed, names are
 * repeated in the indexes). Fitted to seven real projects, which it meets within about 12%.
 */
const CHUNK_ROW_BYTES = 850;
const CHUNK_FACTOR = 0.75;
const EDGE_ROW_BYTES = 120;
const EDGE_FACTOR = 2.6;

type StoredChunk = {
  id: string; filePath: string; symbolName: string; nodeType: string; content: string;
  imports: string[]; resolvedImports: string[]; calls: string[];
};

const length = (list: readonly string[]) => list.reduce((sum, text) => sum + text.length + 4, 0);

/** About how much space a repository will take, before any of it is stored. */
export function estimateBytes(chunks: readonly StoredChunk[], edges: readonly ResolvedSymbolEdge[]): number {
  let chunkBytes = 0;
  for (const c of chunks) {
    chunkBytes += CHUNK_ROW_BYTES + CHUNK_FACTOR * (c.id.length + c.filePath.length + c.symbolName.length + c.content.length
      + length(c.imports) + length(c.resolvedImports) + length(c.calls));
  }
  let edgeBytes = 0;
  for (const e of edges) {
    edgeBytes += EDGE_ROW_BYTES + EDGE_FACTOR * (e.fromFile.length + e.fromSymbol.length + e.toFile.length + e.toSymbol.length);
  }
  return Math.round(chunkBytes + edgeBytes);
}

/**
 * Whether a repository's newest code fits its account. When it doesn't, that is noted so the
 * dashboard and reviews can say so, and the caller must leave what is stored as it is.
 */
export async function claimStorage(repositoryId: string, neededBytes: number, firstRead: boolean): Promise<boolean> {
  const fits = await orGoAhead('Storage limit', async () => {
    const account = await accountOfRepository(repositoryId);
    const plan = account && (await planOf(account));
    if (account && plan) {
      const sizes = await measureStorage((await repositoriesOf(account)).map((r) => r.id));
      const now = sizes.get(repositoryId) ?? 0;
      const others = [...sizes.values()].reduce((sum, bytes) => sum + bytes, 0) - now;
      const cap = plan.limits.storageBytes * (firstRead ? 1 : STORAGE_GRACE);
      // Shrinking is always welcome, also above the limit.
      if (others + neededBytes > cap && (firstRead || neededBytes > now)) {
        console.log(`[usage] ${account.login} has no room: ${formatBytes(neededBytes)} needed, ${formatBytes(Math.max(0, cap - others))} left`);
        await prisma.repositoryHold.upsert({
          where: { repositoryId },
          create: { repositoryId, neededBytes: BigInt(neededBytes) },
          update: { neededBytes: BigInt(neededBytes), createdAt: new Date() },
        });
        return false;
      }
    }
    await prisma.repositoryHold.deleteMany({ where: { repositoryId } });
    return true;
  });
  return fits ?? true;
}

/** Call after a repository's rows changed. */
export const storageChanged = forgetStorage;

/** What reviews must say about a repository whose newest code isn't stored. */
export async function holdOf(repositoryId: string): Promise<{ neededBytes: number } | null> {
  if (!env.freeLimits) return null;
  return orGoAhead('Storage hold', async () => {
    const hold = await prisma.repositoryHold.findUnique({ where: { repositoryId } });
    const account = hold && (await accountOfRepository(repositoryId));
    return account && !isExempt(account.login) ? { neededBytes: Number(hold.neededBytes) } : null;
  });
}
