import { prisma, upsertInstallation } from '../../../package/db/prisma';
import { AUTO_ADD_MAX, addRepository } from '../../../package/repos/selection';
import type { InstallationEvent } from '../normalizers';

/**
 * Persists GitHub App installation lifecycle. Kept separate from the route
 * handler so webhook routing stays thin and DB effects are isolated/testable.
 */

/**
 * Records (or refreshes) an Installation row and returns the set of repositories
 * that should be fully indexed. For `created`/`added` that's the repos in the
 * payload when there are only a few; otherwise people pick them in the dashboard. For
 * `removed`/`deleted` we don't index anything.
 */
export async function recordInstallation(
  event: InstallationEvent,
): Promise<Array<{ owner: string; repo: string }>> {
  const { action, installationId, owner, repositories } = event;

  if (action === 'deleted') {
    const inst = await prisma.installation.findUnique({
      where: { githubInstallationId: BigInt(installationId) },
      select: { id: true },
    });
    if (inst) {
      await prisma.repository.deleteMany({ where: { installationId: inst.id } }).catch(() => undefined);
      await prisma.installation.delete({ where: { id: inst.id } }).catch(() => undefined);
    }
    return [];
  }

  if (action === 'removed') {
    // Repos were uninstalled; drop our index for them but keep the Installation.
    for (const { owner: repoOwner, repo } of repositories) {
      await prisma.repository
        .deleteMany({ where: { owner: repoOwner, name: repo } })
        .catch(() => undefined);
    }
    return [];
  }

  // created | added (or an unknown positive action): ensure the Installation exists.
  const resolvedOwner = owner || repositories[0]?.owner || '';
  if (resolvedOwner) {
    const inst = await upsertInstallation(installationId, resolvedOwner);
    if (event.githubUserId && !inst.githubUserId) {
      await prisma.installation
        .update({
          where: { id: inst.id },
          data: { githubUserId: event.githubUserId },
        })
        .catch(() => undefined);
    }
    // "All repositories" would fill the database with projects nobody asked about: let people pick.
    if (repositories.length <= AUTO_ADD_MAX) {
      for (const { owner: repoOwner, repo } of repositories) await addRepository(repoOwner, repo, inst.id);
      return repositories;
    }
  }

  return [];
}
