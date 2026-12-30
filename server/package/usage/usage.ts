import { cacheDelete, cacheGetJson, cacheSetJson } from '../cache/redis';
import { prisma } from '../db/prisma';

/**
 * How much of Cortex each GitHub account uses.
 *
 * The account is a person or an organization on GitHub, not whoever is signed in: pull requests
 * arrive without anyone being signed in, and a team shares its repositories.
 */

export interface RepoRow {
  id: string;
  owner: string;
  name: string;
  /** The account that installed Cortex, or null for a public repository added by its address. */
  installedBy: string | null;
}

export interface RepoUsage {
  storageBytes: number;
  pullRequests: number;
  pullRequestsLastMonth: number;
}

export interface AccountUsage extends RepoUsage {
  account: string;
  /** Checked this month in repositories that have been removed since. */
  removedPullRequests: number;
  repositories: number;
  repos: Array<RepoUsage & Pick<RepoRow, 'id' | 'owner' | 'name'>>;
  /** Repositories in this account the viewer can't open. They count, but aren't named. */
  hidden: { repositories: number; storageBytes: number; pullRequests: number } | null;
}

/** Usage is counted per calendar month in UTC, the same for everyone. */
export function monthsAround(now: Date): { last: Date; current: Date; next: Date } {
  const month = (offset: number) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, 1));
  return { last: month(-1), current: month(0), next: month(1) };
}

const STORAGE_TTL_SECONDS = 10 * 60;

/**
 * Bytes each repository takes in the database, its share of the indexes included. Measuring reads
 * every row, so the result is kept for a while.
 */
export async function measureStorage(ids: readonly string[]): Promise<Map<string, number>> {
  const key = (id: string) => `usage:storage:${id}`;
  const sizes = new Map<string, number>();
  await Promise.all(
    ids.map(async (id) => {
      const known = await cacheGetJson<number>(key(id));
      if (known !== null) sizes.set(id, known);
    }),
  );
  const missing = ids.filter((id) => !sizes.has(id));
  if (missing.length === 0) return sizes;

  // Sizes are taken column by column where values can be large: PostgreSQL then reports what is
  // stored, compressed, without having to load it. 28 bytes is what every row costs on its own.
  const rows = await prisma.$queryRaw<Array<{ id: string; bytes: number }>>`
    WITH share AS (
      SELECT name, pg_total_relation_size(name::regclass)::float8 / GREATEST(pg_table_size(name::regclass), 1) AS factor
      FROM unnest(ARRAY['"CodeChunk"', '"SymbolEdge"', '"PRReview"', '"Issue"']) AS name
    ), used AS (
      SELECT "repositoryId" AS id, '"CodeChunk"' AS name, SUM(
        28 + pg_column_size("id") + pg_column_size("repositoryId") + pg_column_size("filePath") + pg_column_size("symbolName")
        + pg_column_size("nodeType") + 8 + pg_column_size("content") + pg_column_size("imports")
        + pg_column_size("resolvedImports") + pg_column_size("calls")) AS bytes
      FROM "CodeChunk" WHERE "repositoryId" = ANY(${missing}::text[]) GROUP BY 1
      UNION ALL
      SELECT "repositoryId", '"SymbolEdge"', SUM(4 + pg_column_size(e.*))
      FROM "SymbolEdge" e WHERE "repositoryId" = ANY(${missing}::text[]) GROUP BY 1
      UNION ALL
      SELECT "repositoryId", '"PRReview"', SUM(60 + pg_column_size("id") + pg_column_size("repositoryId")
        + pg_column_size("changedSymbols") + COALESCE(pg_column_size("blastRadius"), 0))
      FROM "PRReview" WHERE "repositoryId" = ANY(${missing}::text[]) GROUP BY 1
      UNION ALL
      SELECT r."repositoryId", '"Issue"', SUM(4 + pg_column_size(i.*))
      FROM "Issue" i JOIN "PRReview" r ON r."id" = i."reviewId"
      WHERE r."repositoryId" = ANY(${missing}::text[]) GROUP BY 1
    )
    SELECT used.id, SUM(used.bytes * share.factor)::float8 AS bytes
    FROM used JOIN share USING (name) GROUP BY used.id
  `;
  const measured = new Map(rows.map((row) => [row.id, Math.round(row.bytes)]));
  for (const id of missing) {
    const bytes = measured.get(id) ?? 0;
    sizes.set(id, bytes);
    // Nothing stored yet usually means it's being read right now, so look again next time.
    if (bytes > 0) void cacheSetJson(key(id), bytes, STORAGE_TTL_SECONDS);
  }
  return sizes;
}

/** Pull requests checked, each counted once a month however often it was pushed to. */
async function countPullRequests(ids: readonly string[], since: Date, until: Date): Promise<Map<string, number>> {
  const rows = await prisma.$queryRaw<Array<{ id: string; count: number }>>`
    SELECT "repositoryId" AS id, COUNT(DISTINCT "prNumber")::int AS count
    FROM "PRReview"
    WHERE "repositoryId" = ANY(${[...ids]}::text[])
      AND "status" = 'completed' AND "createdAt" >= ${since} AND "createdAt" < ${until}
    GROUP BY 1
  `;
  return new Map(rows.map((row) => [row.id, row.count]));
}

/** Forget a repository's measured size, because its rows just changed. */
export function forgetStorage(id: string): Promise<void> {
  return cacheDelete(`usage:storage:${id}`);
}

/**
 * Pull requests an account had checked this month. Includes repositories it has since removed,
 * and checks from before they were counted separately.
 */
export async function countChecked(accountId: string, repoIds: readonly string[], now = new Date()): Promise<number> {
  const { current, next } = monthsAround(now);
  const [row] = await prisma.$queryRaw<Array<{ count: number }>>`
    SELECT COUNT(*)::int AS count FROM (
      SELECT "repository", "prNumber" FROM "CheckedPullRequest" WHERE "accountId" = ${accountId} AND "month" = ${current}::date
      UNION
      SELECT lower(r."owner" || '/' || r."name"), p."prNumber"
      FROM "PRReview" p JOIN "Repository" r ON r."id" = p."repositoryId"
      WHERE p."repositoryId" = ANY(${[...repoIds]}::text[])
        AND p."status" = 'completed' AND p."createdAt" >= ${current} AND p."createdAt" < ${next}
    ) AS checked
  `;
  return row?.count ?? 0;
}

export async function measureRepos(ids: readonly string[], now = new Date()): Promise<Map<string, RepoUsage>> {
  if (ids.length === 0) return new Map();
  const { last, current, next } = monthsAround(now);
  const [storage, pulls, before] = await Promise.all([
    measureStorage(ids),
    countPullRequests(ids, current, next),
    countPullRequests(ids, last, current),
  ]);
  return new Map(
    ids.map((id) => [
      id,
      {
        storageBytes: storage.get(id) ?? 0,
        pullRequests: pulls.get(id) ?? 0,
        pullRequestsLastMonth: before.get(id) ?? 0,
      },
    ]),
  );
}

/**
 * Adds repositories up per account. `visible` are the ones the viewer may open; the rest of an
 * account still counts towards its totals but is never named.
 */
export function groupByAccount(
  repos: readonly RepoRow[],
  usage: ReadonlyMap<string, RepoUsage>,
  visible: ReadonlySet<string>,
  /** The viewer's own account: takes on public repositories they added, and is listed first. */
  self: string | null,
  /** Accounts to list even with nothing in them. */
  accounts: readonly string[] = [],
): AccountUsage[] {
  const groups = new Map<string, AccountUsage>();
  const groupFor = (account: string): AccountUsage => {
    // GitHub names ignore case.
    const key = account.toLowerCase();
    let group = groups.get(key);
    if (!group) {
      group = { account, removedPullRequests: 0, repositories: 0, storageBytes: 0, pullRequests: 0, pullRequestsLastMonth: 0, repos: [], hidden: null };
      groups.set(key, group);
    }
    return group;
  };
  for (const account of accounts) if (account) groupFor(account);

  for (const { id, owner, name, installedBy } of repos) {
    const group = groupFor(installedBy ?? self ?? owner);
    const used = usage.get(id) ?? { storageBytes: 0, pullRequests: 0, pullRequestsLastMonth: 0 };
    group.repositories += 1;
    group.storageBytes += used.storageBytes;
    group.pullRequests += used.pullRequests;
    group.pullRequestsLastMonth += used.pullRequestsLastMonth;
    if (visible.has(id)) group.repos.push({ id, owner, name, ...used });
    else {
      group.hidden ??= { repositories: 0, storageBytes: 0, pullRequests: 0 };
      group.hidden.repositories += 1;
      group.hidden.storageBytes += used.storageBytes;
      group.hidden.pullRequests += used.pullRequests;
    }
  }

  const isSelf = (group: AccountUsage) => group.account.toLowerCase() === self?.toLowerCase();
  return [...groups.values()]
    .map((group) => ({ ...group, repos: group.repos.sort((a, b) => b.storageBytes - a.storageBytes || a.name.localeCompare(b.name)) }))
    .sort((a, b) => Number(isSelf(b)) - Number(isSelf(a)) || a.account.localeCompare(b.account));
}
