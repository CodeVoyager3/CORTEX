import type { CheckoutReceipt } from './api';

/** Razorpay's checkout. People enter their payment details there, never on our pages. */
const SCRIPT = 'https://checkout.razorpay.com/v1/checkout.js';

interface CheckoutOptions {
  key: string;
  subscription_id: string;
  name: string;
  description: string;
  prefill?: { name?: string };
  theme?: { color: string };
  handler: (receipt: CheckoutReceipt) => void;
  modal?: { ondismiss?: () => void };
}

declare global {
  interface Window {
    Razorpay?: new (options: CheckoutOptions) => { open(): void };
  }
}

let loading: Promise<void> | undefined;

/** Loaded only when someone is about to pay. */
function load(): Promise<void> {
  if (window.Razorpay) return Promise.resolve();
  loading ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SCRIPT;
    script.onload = () => resolve();
    script.onerror = () => {
      loading = undefined;
      script.remove();
      reject(new Error('The payment window couldn’t be opened. Check your connection, or an ad blocker, and try again.'));
    };
    document.head.append(script);
  });
  return loading;
}

/** Resolves with the receipt, or null when the window was closed without paying. */
export async function openCheckout(options: Omit<CheckoutOptions, 'handler' | 'modal'>): Promise<CheckoutReceipt | null> {
  await load();
  return new Promise((resolve) => {
    new window.Razorpay!({ ...options, handler: resolve, modal: { ondismiss: () => resolve(null) } }).open();
  });
}

const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
/** Rupees for people in India, where UPI works; dollars for everyone else. Only a first guess. */
export const likelyCurrency = () => (/^Asia\/(Kolkata|Calcutta)$/.test(zone()) ? 'INR' : 'USD');

export const formatPrice = ({ currency, amount }: { currency: string; amount: number }) =>
  (amount / 100).toLocaleString(currency === 'INR' ? 'en-IN' : 'en-US', {
    style: 'currency', currency, minimumFractionDigits: amount % 100 === 0 ? 0 : 2,
  });

/** How each currency is offered. */
export const CURRENCY_LABEL = { INR: 'Pay in rupees', USD: 'Pay in dollars' } as const;
