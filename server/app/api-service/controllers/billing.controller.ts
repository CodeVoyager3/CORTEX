import type { Request, Response } from 'express';
import type { Subscription } from '@prisma/client';
import {
  BillingProblem, billingOpen, confirmPayment, endSubscription, isConfirming, isEntitled, monthlyPrices, startSubscription,
  subscriptionOf,
} from '../../../package/billing/subscriptions';
import { CURRENCIES, type Currency } from '../../../package/billing/razorpay';
import { env } from '../../../package/config/env';
import type { Account } from '../../../package/usage/accounts';
import { FREE, PRO } from '../../../package/usage/limits';
import { getRequestGithub, getSession } from '../middleware/auth';

/** Paying for an account takes someone who runs it: the person it belongs to, or a repository admin. */
export function mayPayFor(req: Request, account: Account): boolean {
  if (getSession(req)?.githubUserId === account.id) return true;
  return Boolean(
    getRequestGithub(req)?.access.installations.some((i) => i.accountId === account.id && i.repos.some((repo) => repo.canAdmin)),
  );
}

/** Ending Pro is for whoever pays, or the person the account belongs to. */
const mayEnd = (req: Request, subscription: Subscription): boolean => {
  const me = getSession(req)?.githubUserId;
  return Boolean(me) && (subscription.payerId === me || subscription.accountId === me);
};

/** What the dashboard needs to know about an account's subscription. */
export async function billingOf(req: Request, account: Account | null) {
  if (!billingOpen || !account) return null;
  const subscription = await subscriptionOf(account.id);
  const shown = subscription && (isEntitled(subscription) || isConfirming(subscription)) ? subscription : null;
  return {
    canPay: mayPayFor(req, account),
    subscription: shown && {
      confirming: !isEntitled(shown),
      paidUntil: shown.paidUntil?.toISOString() ?? null,
      cancelling: shown.cancelling,
      failing: isEntitled(shown) && shown.status !== 'active',
      paidBy: shown.payerLogin,
      canEnd: mayEnd(req, shown),
      // Leads to the payer's own payment page, so nobody else gets it.
      payUrl: getSession(req)?.githubUserId === shown.payerId ? shown.payUrl : null,
    },
  };
}

/** The account named in the request, if the caller belongs to it. */
function accountIn(req: Request): Account | null {
  const wanted = typeof req.body?.account === 'string' ? req.body.account.toLowerCase() : '';
  const session = getSession(req);
  if (session && session.login.toLowerCase() === wanted) return { id: session.githubUserId, login: session.login };
  const installation = getRequestGithub(req)?.access.installations.find((i) => i.accountId && i.account.toLowerCase() === wanted);
  return installation ? { id: installation.accountId, login: installation.account } : null;
}

function answerProblem(res: Response, error: unknown, what: string): void {
  if (error instanceof BillingProblem) {
    res.status(409).json({ error: error.message });
    return;
  }
  console.error(`[billing] ${what}:`, error);
  res.status(502).json({ error: 'Our payment provider didn’t answer. Nothing was charged. Try again in a minute.' });
}

/** GET /api/plans - what each plan includes and costs. Public. */
export async function getPlans(_req: Request, res: Response): Promise<void> {
  res.json({ limited: env.freeLimits, free: FREE.limits, pro: { limits: PRO.limits, prices: await monthlyPrices() } });
}

/** POST /api/billing/subscribe - prepares a subscription for Razorpay's checkout. */
export async function subscribe(req: Request, res: Response): Promise<void> {
  const session = getSession(req);
  const account = accountIn(req);
  const currency = CURRENCIES.find((c) => c === req.body?.currency) as Currency | undefined;
  if (!session || !account || !mayPayFor(req, account)) {
    res.status(403).json({ error: 'Only someone who manages this account on GitHub can buy Pro for it.' });
    return;
  }
  if (!currency) {
    res.status(400).json({ error: 'Choose a currency.' });
    return;
  }
  try {
    const subscriptionId = await startSubscription(account, { id: session.githubUserId, login: session.login }, currency);
    res.json({ subscriptionId, keyId: env.razorpayKeyId });
  } catch (error) {
    answerProblem(res, error, 'Could not start a subscription');
  }
}

/** POST /api/billing/confirm - the checkout's receipt. Never trusted without its signature. */
export async function confirm(req: Request, res: Response): Promise<void> {
  const session = getSession(req);
  const { razorpay_payment_id: paymentId, razorpay_subscription_id: subscriptionId, razorpay_signature: signature } = req.body ?? {};
  if (!session || typeof paymentId !== 'string' || typeof subscriptionId !== 'string') {
    res.status(400).json({ error: 'The payment details are incomplete.' });
    return;
  }
  try {
    const subscription = await confirmPayment(session.githubUserId, paymentId, subscriptionId, signature);
    res.json({ active: isEntitled(subscription) });
  } catch (error) {
    answerProblem(res, error, 'Could not confirm a payment');
  }
}

/** POST /api/billing/cancel - ends Pro with the period that is already paid. */
export async function cancel(req: Request, res: Response): Promise<void> {
  const account = accountIn(req);
  const subscription = account && (await subscriptionOf(account.id));
  if (!subscription || !isEntitled(subscription) || !mayEnd(req, subscription)) {
    res.status(403).json({ error: 'Only the person who pays for this plan can cancel it.' });
    return;
  }
  try {
    await endSubscription(subscription);
    res.json({ ok: true });
  } catch (error) {
    answerProblem(res, error, 'Could not cancel a subscription');
  }
}
