import type { Metadata } from 'next';
import Link from 'next/link';
import { Email, Policy } from '@/components/policies/policy';

export const metadata: Metadata = { title: 'Delivery | Cortex', description: 'Cortex is an online service. Nothing is shipped, and Pro starts by itself after payment.' };

export default function DeliveryPage() {
  return (
    <Policy path="/delivery" title="Delivery" lede={<>Cortex is an online service. Nothing is shipped, so there are no delivery costs, anywhere in the world.</>}>
      <h2>When Pro starts</h2>
      <p>Pro starts by itself once Razorpay confirms your payment. That usually takes a few seconds, and with UPI sometimes a few minutes. The Usage page in your dashboard shows it as soon as it’s on.</p>

      <h2>If it doesn’t</h2>
      <p>If you’ve paid and Pro isn’t on after 24 hours, write to <Email /> with your GitHub username and the date you paid. We’ll switch it on or <Link href="/refunds">give your money back</Link>, whichever you prefer.</p>
    </Policy>
  );
}
