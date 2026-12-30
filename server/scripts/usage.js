/**
 * Prints what every GitHub account uses, largest first, to help choose limits.
 *
 *   npm run build && npm run usage
 *
 * Only reads the database in DATABASE_URL.
 */
const { prisma } = require('../dist/package/db/prisma');
const { FREE_LIMITS } = require('../dist/package/usage/limits');
const { groupByAccount, measureRepos } = require('../dist/package/usage/usage');

async function main() {
  const repos = await prisma.repository.findMany({
    select: { id: true, owner: true, name: true, ownerId: true, installation: { select: { owner: true } } },
  });
  const usage = await measureRepos(repos.map((r) => r.id));
  const rows = repos.map((r) => ({
    id: r.id, owner: r.owner, name: r.name,
    installedBy: r.installation?.owner ?? `${r.ownerId ?? 'nobody'} (added by address)`,
  }));
  const accounts = groupByAccount(rows, usage, new Set(), null).sort((a, b) => b.storageBytes - a.storageBytes);
  const over = (a) =>
    [
      a.repositories > FREE_LIMITS.repositories && 'repositories',
      a.storageBytes > FREE_LIMITS.storageBytes && 'storage',
      a.pullRequests > FREE_LIMITS.pullRequests && 'pull requests',
    ].filter(Boolean).join(', ');
  console.table(
    accounts.map((a) => ({
      account: a.account,
      repositories: a.repositories,
      'storage MB': Number((a.storageBytes / 1e6).toFixed(1)),
      'pull requests this month': a.pullRequests,
      'last month': a.pullRequestsLastMonth,
      'above planned Free': over(a),
    })),
  );
  const total = accounts.reduce((sum, a) => sum + a.storageBytes, 0);
  console.log(`${accounts.length} account(s), ${(total / 1e6).toFixed(1)} MB in total.`);
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
