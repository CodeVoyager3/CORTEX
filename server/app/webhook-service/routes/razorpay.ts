import { Router, type Request, type Response } from 'express';
import { isGenuineWebhook } from '../../../package/billing/razorpay';
import { billingConfigured, onUpgrade, refreshSubscription } from '../../../package/billing/subscriptions';
import { prisma } from '../../../package/db/prisma';
import { indexQueue } from '../queues';

/**
 * Razorpay's notifications. Only used as a sign that a subscription changed: what it changed to is
 * then asked of Razorpay itself. An error makes Razorpay send the notification again later.
 */
export const razorpayRouter = Router();

razorpayRouter.post('/webhook/razorpay', async (req: Request, res: Response) => {
  if (!billingConfigured) {
    res.status(404).send('Payments are not set up');
    return;
  }
  if (!req.rawBody || !isGenuineWebhook(req.rawBody, req.headers['x-razorpay-signature'])) {
    res.status(401).send('Signature mismatch');
    return;
  }
  const subscriptionId = req.body?.payload?.subscription?.entity?.id;
  if (typeof subscriptionId !== 'string') {
    res.status(200).send('Nothing to do');
    return;
  }
  try {
    const subscription = await refreshSubscription(subscriptionId);
    console.log(`[billing] ${String(req.body.event)}: ${subscriptionId} is ${subscription?.status ?? 'not ours'}`);
    res.status(200).send('Noted');
  } catch (error) {
    console.error(`[billing] Could not refresh ${subscriptionId}: ${(error as Error).message}`);
    res.status(500).send('Try again later');
  }
});

// Repositories that didn't fit the Free plan are read as soon as there is room for them.
onUpgrade(async (accountId) => {
  const account = await prisma.githubAccount.findUnique({ where: { id: accountId } });
  const waiting = await prisma.repository.findMany({
    where: {
      hold: { isNot: null },
      OR: [
        ...(account ? [{ installation: { owner: { equals: account.login, mode: 'insensitive' as const } } }] : []),
        { installationId: null, ownerId: `github:${accountId}` },
      ],
    },
    select: { owner: true, name: true, installation: { select: { githubInstallationId: true } } },
  });
  for (const { owner, name, installation } of waiting) {
    await indexQueue.add('index-repo', {
      kind: 'manual', owner, repo: name,
      ...(installation ? { installationId: Number(installation.githubInstallationId) } : {}),
    });
  }
});
