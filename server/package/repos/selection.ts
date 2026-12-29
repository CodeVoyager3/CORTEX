import { prisma, upsertRepository } from '../db/prisma';

/**
 * Cortex only reads repositories someone added. A few granted ones are clearly meant to be
 * watched, so those are added straight away; beyond that ("All repositories") people pick.
 */
export const AUTO_ADD_MAX = 3;

/** GitHub names ignore case, so "EigenPlot" and "eigenplot" are the same repository. */
export function findAdded(owner: string, name: string) {
  return prisma.repository.findFirst({
    where: { owner: { equals: owner, mode: 'insensitive' }, name: { equals: name, mode: 'insensitive' } },
    orderBy: { installationId: { sort: 'desc', nulls: 'last' } },
  });
}

/** Creates the repository, or takes over an existing row, and ties it to its installation. */
export async function addRepository(owner: string, name: string, installationRowId: string) {
  const existing =
    (await prisma.repository.findUnique({ where: { owner_name: { owner, name } } })) ?? (await findAdded(owner, name));
  const row = existing ?? (await upsertRepository(owner, name));
  if (row.installationId === installationRowId && row.owner === owner && row.name === name) return row;
  return prisma.repository.update({
    where: { id: row.id },
    data: { installationId: installationRowId, owner, name },
  });
}
