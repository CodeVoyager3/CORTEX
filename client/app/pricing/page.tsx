'use client';

import '@fontsource-variable/inter-tight';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { CortexLogo } from '@/components/brand/cortex-logo';
import { getPlans, type Currency, type Limits, type PlansInfo } from '@/lib/api';
import { POLICIES, policiesReady } from '@/lib/business';
import { formatPrice, likelyCurrency } from '@/lib/checkout';
import styles from './pricing.module.css';

const storage = (bytes: number) => (bytes >= 1e9 ? `${bytes / 1e9} GB` : `${bytes / 1e6} MB`);

const includes = (limits: Limits) => [
  `${limits.repositories} repositories`,
  `${storage(limits.storageBytes)} of storage`,
  `${limits.pullRequests} pull requests a month`,
];

export default function PricingPage() {
  const [plans, setPlans] = useState<PlansInfo | null>(null);
  const [failed, setFailed] = useState(false);
  const [currency, setCurrency] = useState<Currency | null>(null);

  useEffect(() => {
    getPlans()
      .then((next) => {
        setPlans(next);
        setCurrency(likelyCurrency());
      })
      .catch(() => setFailed(true));
  }, []);

  const prices = plans?.pro.prices ?? [];
  const price = prices.find((p) => p.currency === currency) ?? prices[0];

  return (
    <div className={styles.page}>
      <header>
        <Link href="/" aria-label="Cortex home"><CortexLogo /></Link>
        <Link href="/dashboard">Dashboard</Link>
      </header>

      <main>
        <h1>{plans && !plans.limited ? 'Free, without limits for now.' : 'One price for the whole team.'}</h1>
        {failed && <p role="alert">Our prices couldn’t be loaded. Reload the page in a minute.</p>}
        {!plans && !failed && <p role="status">Loading prices…</p>}
        {plans && !plans.limited && <p>Paid plans aren’t on sale yet. Everything in Cortex is open to everyone.</p>}
        {plans?.limited && (
          <>
            <p>Plans belong to a GitHub account, a person or an organization. However many people are in it, the price stays the same.</p>
            <div className={styles.plans}>
              <section>
                <h2>Free</h2>
                <p className={styles.price}><b>{price ? formatPrice({ ...price, amount: 0 }) : '0'}</b></p>
                <ul>{includes(plans.free).map((line) => <li key={line}>{line}</li>)}</ul>
                <Link href="/dashboard">Start free</Link>
              </section>
              <section data-pro>
                <h2>Pro</h2>
                <p className={styles.price}>{price ? <><b>{formatPrice(price)}</b> a month</> : 'Not on sale yet'}</p>
                <ul>{includes(plans.pro.limits).map((line) => <li key={line}>{line}</li>)}</ul>
                {price && <Link href="/dashboard/usage">Upgrade to Pro</Link>}
              </section>
            </div>
            {prices.length > 1 && (
              <p className={styles.currency}>
                Prices in{' '}
                {prices.map((p) => (
                  <button key={p.currency} type="button" aria-pressed={p.currency === price?.currency} onClick={() => setCurrency(p.currency)}>
                    {p.currency === 'INR' ? 'rupees' : 'US dollars'}
                  </button>
                ))}
              </p>
            )}
            <dl>
              <div><dt>What counts as a pull request?</dt><dd>Each one counts once a month, however often it’s pushed to.</dd></div>
              <div><dt>What happens at a limit?</dt><dd>Nothing is deleted. New pull requests aren’t checked until the next month, and Cortex says so on each one.</dd></div>
              <div><dt>Can I cancel?</dt><dd>Any time, on the Usage page. You keep Pro until the end of the month you paid for.</dd></div>
              <div><dt>How do I pay?</dt><dd>Through Razorpay: with a card anywhere, or UPI in India. Cortex never sees your card.</dd></div>
            </dl>
          </>
        )}
      </main>
      {policiesReady && (
        <footer>
          {POLICIES.map(([href, label]) => <Link key={href} href={href}>{label}</Link>)}
        </footer>
      )}
    </div>
  );
}
