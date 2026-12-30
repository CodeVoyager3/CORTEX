import type { Subscription } from '@prisma/client';
import { env } from '../config/env';
import { prisma } from '../db/prisma';
import {
  CURRENCIES, RazorpayError, cancelSubscription, createSubscription, fetchPlan, fetchSubscription, isGenuinePayment,
  type Currency, type RazorpaySubscription,
} from './razorpay';

/**
 * Who is on Pro.
 *
 * Razorpay decides. Everything here copies its answer: a notification, a finished checkout or an
 * overdue date all lead to asking it for the subscription as it is now. Messages that arrive late,
 * twice or out of order therefore can't do any harm.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
/** Razorpay retries a failed payment for days. Pro goes on meanwhile, and a little longer. */
const GRACE_MS = 7 * DAY_MS;
/** How long a finished checkout may take to become a payment before it can be started again. */
const CONFIRMING_MS = DAY_MS;
/** Ten years of months. Razorpay wants an end; anyone can cancel long before it. */
const MONTHS = 120;
const RECHECK_MS = 60 * 60 * 1000;

export const billingConfigured = Boolean(
  env.razorpayKeyId && env.razorpayKeySecret && env.razorpayWebhookSecret && (env.razorpayPlans.INR || env.razorpayPlans.USD),
);
/** Without limits there is nothing to sell. */
export const billingOpen = billingConfigured && env.freeLimits;

// ---------------------------------------------------------------------------
// Prices
// ---------------------------------------------------------------------------

export interface Price {
  currency: Currency;
  /** In paise or cents. */
  amount: number;
}

let prices: { value: Promise<Price[]>; until: number } | undefined;

/** The monthly prices, read from the plans in Razorpay so they can't differ from what is charged. */
export function monthlyPrices(): Promise<Price[]> {
  if (!billingOpen) return Promise.resolve([]);
  if (prices && prices.until > Date.now()) return prices.value;
  const value = Promise.all(
    CURRENCIES.map(async (currency): Promise<Price | null> => {
      const planId = env.razorpayPlans[currency];
      if (!planId) return null;
      try {
        const plan = await fetchPlan(planId);
        if (plan.period !== 'monthly' || plan.interval !== 1 || plan.item.currency !== currency) {
          console.error(`[billing] RAZORPAY_PLAN_PRO_${currency} must be a plan billed every month in ${currency}. It isn't offered.`);
          return null;
        }
        return { currency, amount: plan.item.amount };
      } catch (error) {
        console.error(`[billing] Could not read the ${currency} plan: ${(error as Error).message}`);
        return null;
      }
    }),
  ).then((all) => all.filter((price): price is Price => price !== null));
  const entry = { value, until: Infinity };
  prices = entry;
  // A failed read is tried again soon; a good one is kept for an hour.
  void value.then((found) => {
    entry.until = Date.now() + (found.length > 0 ? RECHECK_MS : 60_000);
  });
  return value;
}

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

type State = Pick<Subscription, 'status' | 'paidUntil' | 'confirmedAt' | 'cancelling'>;

/** Paid for, or within the days a failed payment is still being retried. */
export function isEntitled({ status, paidUntil, cancelling }: State, now = Date.now()): boolean {
  // Whoever cancels keeps what they paid for, even if Razorpay already calls it cancelled.
  if (status === 'cancelled') return cancelling && paidUntil !== null && paidUntil.getTime() > now;
  return /^(active|pending|halted)$/.test(status) && paidUntil !== null && paidUntil.getTime() + GRACE_MS > now;
}

/** The checkout was finished, but Razorpay hasn't confirmed the money yet. */
export function isConfirming(subscription: State, now = Date.now()): boolean {
  return /^(created|authenticated)$/.test(subscription.status)
    && subscription.confirmedAt !== null && subscription.confirmedAt.getTime() + CONFIRMING_MS > now;
}

/** Runs when an account becomes Pro. Set by whoever can start jobs, so this file needs no queue. */
let whenUpgraded: (accountId: string) => Promise<void> = async () => {};
export function onUpgrade(run: typeof whenUpgraded): void {
  whenUpgraded = run;
}

const ourPlan = (planId: string): Currency | undefined => CURRENCIES.find((currency) => env.razorpayPlans[currency] === planId);

/** Copies what Razorpay says about a subscription. Null when it isn't one of ours. */
export async function refreshSubscription(subscriptionId: string): Promise<Subscription | null> {
  const [known, live] = await Promise.all([
    prisma.subscription.findUnique({ where: { id: subscriptionId } }),
    fetchSubscription(subscriptionId).catch((error: Error) => {
      // Razorpay doesn't know it, so there is nothing to copy and no use in trying again.
      if (error instanceof RazorpayError && (error.status === 400 || error.status === 404)) return null;
      throw error;
    }),
  ]);
  if (!live) return null;
  const currency = ourPlan(live.plan_id) ?? (known?.currency as Currency | undefined);
  const notes = Array.isArray(live.notes) ? {} : live.notes ?? {};
  const accountId = known?.accountId ?? notes.cortex_account_id;
  if (!currency || !accountId) return null;

  const state = {
    status: live.status,
    payUrl: live.short_url ?? null,
    checkedAt: new Date(),
    // Once a payment fails, Razorpay already shows the period that isn't paid. Keep the last that was.
    ...(live.status === 'active' && live.current_end ? { paidUntil: new Date(live.current_end * 1000) } : {}),
  };
  const saved = await prisma.subscription.upsert({
    where: { id: subscriptionId },
    create: {
      id: subscriptionId, accountId, plan: 'pro', currency,
      payerId: notes.cortex_payer_id ?? accountId, payerLogin: notes.cortex_payer ?? '', ...state,
    },
    update: state,
  });
  if (isEntitled(saved) && !(known && isEntitled(known))) {
    console.log(`[billing] Account ${accountId} is on Pro (${subscriptionId})`);
    await whenUpgraded(accountId).catch((error: Error) => console.warn(`[billing] After the upgrade: ${error.message}`));
  }
  return saved;
}

/** The subscription that counts for an account: the one that is paid, else the latest. */
export async function subscriptionOf(accountId: string): Promise<Subscription | null> {
  const all = await prisma.subscription.findMany({ where: { accountId }, orderBy: { createdAt: 'desc' } });
  return all.find((s) => isEntitled(s)) ?? all.find((s) => isConfirming(s)) ?? all[0] ?? null;
}

export async function hasPro(accountId: string): Promise<boolean> {
  if (!billingConfigured) return false;
  const current = await subscriptionOf(accountId);
  if (!current || !isEntitled(current)) return false;
  // Past its date without news: a notification may have been lost, so ask. The answer is for next time.
  if (current.paidUntil!.getTime() < Date.now() && current.checkedAt.getTime() < Date.now() - RECHECK_MS) {
    void refreshSubscription(current.id).catch((error: Error) => console.warn(`[billing] Could not recheck ${current.id}: ${error.message}`));
  }
  return true;
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

export class BillingProblem extends Error {}

interface Person {
  id: string;
  login: string;
}

/** Prepares a subscription for the checkout. Nothing is charged until someone pays there. */
export async function startSubscription(account: Person, payer: Person, currency: Currency): Promise<string> {
  const planId = env.razorpayPlans[currency];
  if (!billingOpen || !planId) throw new BillingProblem('Pro can’t be bought in this currency right now.');

  const current = await subscriptionOf(account.id);
  if (current && isEntitled(current)) throw new BillingProblem(`${account.login} is already on Pro.`);
  if (current && isConfirming(current)) throw new BillingProblem('A payment for this account is still being confirmed. Give it a few minutes.');
  // Pro ran out after failed payments. End that one, so it can't start charging next to the new one.
  if (current && /^(pending|halted)$/.test(current.status)) await endSubscription(current);
  // Someone closed the checkout and came back: carry on with the same subscription.
  if (current?.status === 'created' && current.payerId === payer.id && current.currency === currency) {
    const live = await refreshSubscription(current.id).catch(() => null);
    if (live?.status === 'created') return live.id;
    if (live && isEntitled(live)) throw new BillingProblem(`${account.login} is already on Pro.`);
  }

  const created: RazorpaySubscription = await createSubscription({
    plan_id: planId,
    total_count: MONTHS,
    // Razorpay sends the receipts and payment reminders.
    customer_notify: 1,
    notes: { cortex_account_id: account.id, cortex_account: account.login, cortex_payer_id: payer.id, cortex_payer: payer.login },
  });
  await prisma.subscription.create({
    data: {
      id: created.id, accountId: account.id, plan: 'pro', status: created.status, currency,
      payerId: payer.id, payerLogin: payer.login, payUrl: created.short_url ?? null,
    },
  });
  return created.id;
}

/** After the checkout: checks the payment is genuine, then asks Razorpay where it stands. */
export async function confirmPayment(payerId: string, paymentId: string, subscriptionId: string, signature: unknown): Promise<Subscription> {
  const known = await prisma.subscription.findUnique({ where: { id: subscriptionId } });
  if (!known || known.payerId !== payerId || !isGenuinePayment(paymentId, known.id, signature)) {
    throw new BillingProblem('This payment couldn’t be verified, so nothing changed. If you were charged, Pro switches on by itself once Razorpay confirms it.');
  }
  const confirmed = await prisma.subscription.update({ where: { id: known.id }, data: { confirmedAt: new Date() } });
  // Genuine, so never answer "failed" just because Razorpay is slow: its notification follows.
  return (await refreshSubscription(known.id).catch(() => null)) ?? confirmed;
}

/** Ends Pro with the period that is paid. One whose payments already fail ends at once. */
export async function endSubscription(subscription: Subscription): Promise<Subscription> {
  const atPeriodEnd = subscription.status === 'active';
  await cancelSubscription(subscription.id, atPeriodEnd);
  if (atPeriodEnd) await prisma.subscription.update({ where: { id: subscription.id }, data: { cancelling: true } });
  return (await refreshSubscription(subscription.id).catch(() => null)) ?? subscription;
}
