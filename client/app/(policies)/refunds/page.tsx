import type { Metadata } from 'next';
import Link from 'next/link';
import { Email, Policy } from '@/components/policies/policy';
import { BUSINESS } from '@/lib/business';

export const metadata: Metadata = { title: 'Refunds and cancellation | Cortex', description: 'How to cancel Pro, when you get your money back and how long it takes.' };

const { refundDays } = BUSINESS;

export default function RefundsPage() {
  return (
    <Policy
      path="/refunds"
      title="Refunds and cancellation"
      lede={refundDays > 0 ? <>Cancel whenever you like. If Pro isn’t for you, you get your first payment back within {refundDays} days, without having to say why.</> : <>Cancel whenever you like. You keep Pro until the end of the month you’ve paid for.</>}
    >
      <h2>Cancelling</h2>
      <p>Open <Link href="/dashboard/usage">Usage</Link> in the dashboard and choose “Cancel Pro”. You won’t be charged again, and you keep Pro until the end of the month you’ve paid for. After that the account moves to the Free plan. Nothing is deleted.</p>

      <h2>When you get your money back</h2>
      <ul>
        {refundDays > 0 && <li><strong>First payment:</strong> in full, if you ask within {refundDays} days of paying. Pro ends when the refund is made. This works once for each GitHub account.</li>}
        <li><strong>Charged by mistake:</strong> in full, for example if you were charged twice, or after you had cancelled.</li>
        <li><strong>Cortex didn’t work:</strong> if it was down or unusable for more than 3 days in a month, we refund that part of the month.</li>
      </ul>
      <p>{refundDays > 0 ? 'Later monthly payments' : 'Other payments'} aren’t refunded, because you can cancel before each one and use Pro until the month ends. Rights that consumer law gives you always apply on top of this.</p>

      <h2>How to ask</h2>
      <p>Write to <Email /> with your GitHub username and the date you paid. You’ll have an answer within 2 working days.</p>

      <h2>How long it takes</h2>
      <p>We send approved refunds within 3 working days, to the card, bank or UPI account you paid with. Your bank then usually needs 5 to 7 working days to show it. If you paid in another currency, your bank’s exchange rate may make the amount slightly different.</p>
    </Policy>
  );
}
