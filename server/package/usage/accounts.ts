import type { Octokit } from '@octokit/rest';
import { prisma } from '../db/prisma';
import { getPublicOctokit } from '../github/client';

/** A person or organization on GitHub. */
export interface Account {
  /** GitHub's permanent number for it. */
  id: string;
  login: string;
}

/** Notes the account behind a name, whenever GitHub tells us. */
export async function rememberAccount(id: string | number, login: string): Promise<void> {
  if (!id || !login) return;
  const key = String(id);
  try {
    await prisma.githubAccount.upsert({ where: { id: key }, create: { id: key, login }, update: { login } });
  } catch (error) {
    console.warn(`[usage] Could not note account ${login}: ${(error as Error).message}`);
  }
}

async function accountByLogin(login: string, octokit: Octokit): Promise<Account> {
  const known = await prisma.githubAccount.findFirst({
    where: { login: { equals: login, mode: 'insensitive' } },
    // After a rename an old row can still hold the name; the newest one is right.
    orderBy: { createdAt: 'desc' },
  });
  if (known) return { id: known.id, login: known.login };
  const { data } = await octokit.rest.users.getByUsername({ username: login });
  await rememberAccount(data.id, data.login);
  return { id: String(data.id), login: data.login };
}

/**
 * The account a repository counts for: the one that installed Cortex, or the person who added a
 * public repository by its address. Null when nobody owns it.
 */
export async function accountOfRepository(repositoryId: string, octokit: Octokit = getPublicOctokit()): Promise<Account | null> {
  const repo = await prisma.repository.findUnique({
    where: { id: repositoryId },
    select: { ownerId: true, installation: { select: { owner: true } } },
  });
  if (repo?.installation?.owner) return accountByLogin(repo.installation.owner, octokit);
  const id = /^github:(\d+)$/.exec(repo?.ownerId ?? '')?.[1];
  if (!id) return null;
  const known = await prisma.githubAccount.findUnique({ where: { id } });
  return { id, login: known?.login ?? `github:${id}` };
}

/** Every repository that counts for an account. */
export function repositoriesOf(account: Account) {
  return prisma.repository.findMany({
    where: {
      OR: [
        { installation: { owner: { equals: account.login, mode: 'insensitive' } } },
        { installationId: null, ownerId: `github:${account.id}` },
      ],
    },
    select: { id: true, owner: true, name: true },
  });
}
