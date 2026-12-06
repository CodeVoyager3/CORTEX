import type { Request, Response } from 'express';
import { getInstallUrl } from '../../../package/github/client';
import { githubAppConfigured } from '../../../package/config/env';
import { prisma } from '../../../package/db/prisma';

/**
 * GET /api/install-url — the GitHub App "Install CORTEX" link and live
 * connection status for the dashboard.
 */
export async function getInstall(_req: Request, res: Response): Promise<void> {
  const installUrl = getInstallUrl();
  const configured = githubAppConfigured && Boolean(installUrl);

  let installations: string[] = [];
  if (configured) {
    try {
      const rows = await prisma.installation.findMany({
        select: { owner: true },
        orderBy: { createdAt: 'desc' },
        take: 10,
      });
      installations = [...new Set(rows.map((r) => r.owner).filter(Boolean))];
    } catch {
      installations = [];
    }
  }

  res.json({
    configured,
    installUrl,
    connected: installations.length > 0,
    installations,
  });
}
