import { createHmac, timingSafeEqual } from 'node:crypto';
import { env } from '../config/env';

/**
 * The few Razorpay calls Cortex needs. Card and bank details never come near this server: people
 * enter them in Razorpay's own checkout.
 */

const API = 'https://api.razorpay.com/v1';

export type Currency = 'INR' | 'USD';
export const CURRENCIES: readonly Currency[] = ['INR', 'USD'];

/** https://razorpay.com/docs/api/payments/subscriptions/entity */
export interface RazorpaySubscription {
  id: string;
  plan_id: string;
  status: 'created' | 'authenticated' | 'active' | 'pending' | 'halted' | 'cancelled' | 'completed' | 'expired' | 'paused';
  /** Seconds since 1970, or null before the first charge. */
  current_end?: number | null;
  short_url?: string;
  notes?: Record<string, string> | unknown[];
}

export interface RazorpayPlan {
  id: string;
  period: string;
  interval: number;
  /** `amount` is in the smallest unit: paise or cents. */
  item: { amount: number; currency: string };
}

export class RazorpayError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

async function call<T>(method: 'GET' | 'POST', path: string, body?: object): Promise<T> {
  const response = await fetch(`${API}${path}`, {
    method,
    headers: {
      Authorization: `Basic ${Buffer.from(`${env.razorpayKeyId}:${env.razorpayKeySecret}`).toString('base64')}`,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(20_000),
  });
  const data = (await response.json().catch(() => null)) as (T & { error?: { description?: string } }) | null;
  if (!response.ok || !data) {
    throw new RazorpayError(response.status, data?.error?.description ?? `Razorpay answered ${response.status}`);
  }
  return data;
}

const id = encodeURIComponent;
export const fetchPlan = (planId: string) => call<RazorpayPlan>('GET', `/plans/${id(planId)}`);
export const fetchSubscription = (subscriptionId: string) =>
  call<RazorpaySubscription>('GET', `/subscriptions/${id(subscriptionId)}`);
export const createSubscription = (body: { plan_id: string; total_count: number; customer_notify: 1; notes: Record<string, string> }) =>
  call<RazorpaySubscription>('POST', '/subscriptions', body);
export const cancelSubscription = (subscriptionId: string, atPeriodEnd: boolean) =>
  call<RazorpaySubscription>('POST', `/subscriptions/${id(subscriptionId)}/cancel`, { cancel_at_cycle_end: atPeriodEnd });

/** Compares without revealing, through timing, how much of a forged signature was right. */
function signed(content: string | Buffer, signature: unknown, secret: string | undefined): boolean {
  // An empty secret is one everybody knows.
  if (!secret || typeof signature !== 'string') return false;
  const expected = Buffer.from(createHmac('sha256', secret).update(content).digest('hex'));
  const given = Buffer.from(signature);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

/** What the checkout hands the browser after a payment. */
export const isGenuinePayment = (paymentId: string, subscriptionId: string, signature: unknown): boolean =>
  signed(`${paymentId}|${subscriptionId}`, signature, env.razorpayKeySecret);

/** Signs the body exactly as it was sent, so pass the raw bytes. */
export const isGenuineWebhook = (rawBody: Buffer, signature: unknown): boolean =>
  signed(rawBody, signature, env.razorpayWebhookSecret);
