import type { Request, Response } from 'express';
import { getHistory, getLive } from '../../uptime-service/monitor';

/** GET /api/uptime - which parts work right now, and how the last 30 days went. Public. */
export async function getUptime(_req: Request, res: Response): Promise<void> {
  const live = await getLive();
  res.json({ live: { server: true, ...live }, history: live.database ? await getHistory() : null });
}

/** GET /api/ready - 200 when Cortex can do its work, otherwise 503. For monitors that only look at the status. */
export async function getReady(_req: Request, res: Response): Promise<void> {
  const { database, jobs } = await getLive();
  res.status(database && jobs ? 200 : 503).json({ ready: database && jobs, database, jobs });
}
