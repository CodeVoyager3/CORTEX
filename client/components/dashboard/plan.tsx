'use client';

import * as Dialog from '@radix-ui/react-dialog';
import { useEffect, useState } from 'react';
import { cancelPlan, confirmPayment, getPlans, startSubscription, type AccountUsage, type Currency, type PlansInfo } from '@/lib/api';
import { policiesReady } from '@/lib/business';
import { CURRENCY_LABEL, formatPrice, likelyCurrency, openCheckout } from '@/lib/checkout';
import { Tabs } from './bits';
import styles from './dashboard.module.css';
import { size } from './limits';
import { errorText, useWorkspace } from './workspace';

const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });

/** Looking again this often, and this long, after a payment. Most are confirmed within seconds. */
const WAIT_MS = 4_000;

function Upgrade({ account }: { account: AccountUsage }) {
  const { user, measureAgain, say } = useWorkspace();
  const [plans, setPlans] = useState<PlansInfo | null>(null);
  const [currency, setCurrency] = useState<Currency>(likelyCurrency);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let stopped = false;
    getPlans().then((next) => !stopped && setPlans(next)).catch(() => {});
    return () => {
      stopped = true;
    };
  }, []);

  const prices = plans?.pro.prices ?? [];
  const price = prices.find((p) => p.currency === currency) ?? prices[0];
  if (!plans || !price) return null;
  const { limits } = plans.pro;

  const pay = async () => {
    setBusy(true);
    setError('');
    try {
      const { subscriptionId, keyId } = await startSubscription(account.account, price.currency);
      const receipt = await openCheckout({
        key: keyId,
        subscription_id: subscriptionId,
        name: 'Cortex',
        description: `Pro for ${account.account}, every month`,
        prefill: user.name ? { name: user.name } : {},
        theme: { color: '#cdb4f5' },
      });
      if (receipt) {
        const { active } = await confirmPayment(receipt);
        if (active) say(`${account.account} is on Pro.`);
        measureAgain();
      }
    } catch (err) {
      setError(errorText(err, 'The payment couldn’t start. Nothing was charged.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className={styles.plan}>
      <div>
        <h2>Go further with Pro</h2>
        <p>{limits.repositories} repositories, {size(limits.storageBytes)} of storage and {limits.pullRequests} pull requests a month for {account.account}. One price for the whole team. Cancel any time.</p>
        {error && <p className={styles.problem} role="alert">{error}</p>}
      </div>
      <div className={styles.planBuy}>
        <p className={styles.price}><b>{formatPrice(price)}</b> a month</p>
        {account.billing?.canPay ? (
          <>
            {prices.length > 1 && (
              <Tabs label="Currency" value={price.currency} onChange={setCurrency} options={prices.map((p) => ({ value: p.currency, label: CURRENCY_LABEL[p.currency] }))} />
            )}
            <button type="button" className={styles.primary} disabled={busy} onClick={() => void pay()}>{busy ? 'Opening payment…' : 'Upgrade to Pro'}</button>
            <p className={styles.small}>Paid securely through Razorpay.{price.currency === 'INR' ? ' UPI and cards.' : ''}</p>
            {policiesReady && (
              <p className={styles.small}>Renews every month until you cancel. By paying you agree to the <a href="/terms" target="_blank">terms</a> and <a href="/refunds" target="_blank">refund rules</a>.</p>
            )}
          </>
        ) : (
          <p className={styles.small}>Ask someone who manages {account.account} on GitHub to upgrade.</p>
        )}
      </div>
    </section>
  );
}

function CancelDialog({ account, until, open, onClose }: { account: string; until: string | null; open: boolean; onClose: () => void }) {
  const { measureAgain, say } = useWorkspace();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const end = async () => {
    setBusy(true);
    setError('');
    try {
      await cancelPlan(account);
      say('Pro is cancelled. You won’t be charged again.');
      measureAgain();
      onClose();
    } catch (err) {
      setError(errorText(err, 'It couldn’t be cancelled. Try again.'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog.Root open={open} onOpenChange={(next) => !next && !busy && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className={styles.overlay} />
        <Dialog.Content className={styles.dialog}>
          <Dialog.Title>Cancel Pro for {account}?</Dialog.Title>
          <Dialog.Description>
            {until ? `You keep Pro until ${day(until)}, then move to the Free plan. ` : ''}Nothing is deleted. Above the Free limits, new pull requests aren’t checked and repositories may stop being updated.
          </Dialog.Description>
          {error && <p className={styles.problem} role="alert">{error}</p>}
          <div className={styles.actions}>
            <button type="button" className={styles.danger} disabled={busy} onClick={() => void end()}>{busy ? 'Cancelling…' : 'Cancel Pro'}</button>
            <Dialog.Close className={styles.secondary} disabled={busy}>Keep Pro</Dialog.Close>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** Which plan an account is on, and what can be done about it. */
export function PlanPanel({ account }: { account: AccountUsage }) {
  const { measureAgain } = useWorkspace();
  const [cancelling, setCancelling] = useState(false);
  const subscription = account.billing?.subscription;
  const confirming = Boolean(subscription?.confirming);

  useEffect(() => {
    if (!confirming) return;
    const timer = setInterval(measureAgain, WAIT_MS);
    return () => clearInterval(timer);
  }, [confirming, measureAgain]);

  if (!account.billing) return null;
  if (!subscription) return <Upgrade account={account} />;
  if (confirming) {
    return (
      <section className={styles.plan} role="status">
        <div>
          <h2>Your payment is being confirmed</h2>
          <p>This usually takes a few seconds, with UPI sometimes a few minutes. The page updates by itself, so there’s no need to pay again.</p>
        </div>
      </section>
    );
  }
  const { paidUntil, failing, payUrl, canEnd, paidBy } = subscription;
  return (
    <section className={styles.plan} data-failing={failing || undefined}>
      <div>
        <h2>{account.account} is on Pro</h2>
        {failing ? (
          <p>The last payment didn’t go through. Razorpay tries again for a few days, and Pro continues meanwhile. {payUrl ? 'To fix it now, pay or change your card.' : `${paidBy} can fix it.`}</p>
        ) : subscription.cancelling ? (
          <p>Cancelled. You keep Pro until {paidUntil && day(paidUntil)}, then move to the Free plan.</p>
        ) : (
          <p>Renews on {paidUntil && day(paidUntil)}. Paid by {paidBy}.</p>
        )}
      </div>
      <div className={styles.actions}>
        {failing && payUrl && <a className={styles.primary} href={payUrl} target="_blank" rel="noreferrer">Fix payment</a>}
        {canEnd && !subscription.cancelling && <button type="button" className={styles.quiet} onClick={() => setCancelling(true)}>Cancel Pro</button>}
      </div>
      <CancelDialog account={account.account} until={failing ? null : paidUntil} open={cancelling} onClose={() => setCancelling(false)} />
    </section>
  );
}
