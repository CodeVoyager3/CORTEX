import type { Metadata } from 'next';
import Link from 'next/link';
import { Email, Policy } from '@/components/policies/policy';
import { BUSINESS } from '@/lib/business';

export const metadata: Metadata = { title: 'Terms | Cortex', description: 'The agreement between you and the people who run Cortex.' };

export default function TermsPage() {
  return (
    <Policy path="/terms" title="Terms" lede={<>These are the rules for using Cortex. By signing in, you agree to them. If you use Cortex for a company, you agree on its behalf and confirm that you may.</>}>
      <h2>Who we are</h2>
      <p>Cortex is run by {BUSINESS.legalName}, {BUSINESS.address}. “We” means {BUSINESS.legalName}. “You” means the person signing in, and the person or organization whose GitHub account they use Cortex for.</p>

      <h2>What Cortex does</h2>
      <p>Cortex reads the GitHub repositories you add, works out which code depends on which, and reports what a pull request may affect. It comments on your pull requests on GitHub. It never changes your code and never runs it.</p>

      <h2>Your account</h2>
      <p>You sign in with GitHub and must follow GitHub’s own terms as well. You must be at least 18. Add only repositories you’re allowed to share with us, and keep your GitHub account safe, because whoever controls it controls your use of Cortex.</p>

      <h2>Your code stays yours</h2>
      <p>You keep every right to your code. You allow us to copy, store and analyse it for one purpose: to provide Cortex to you. We don’t sell it, publish it or train AI on it. That permission ends when you remove a repository. What we store, and for how long, is in our <Link href="/privacy">privacy page</Link>.</p>

      <h2>What Cortex can’t promise</h2>
      <p>Cortex helps you decide where to look. It doesn’t replace review or testing. It can miss code that a change affects, and it can list code that turns out to be fine. A low risk score doesn’t mean a change is safe. You decide what to merge.</p>
      <p>We work to keep Cortex running, but we provide it as it is, without promising that it’s always available or free of mistakes.</p>

      <h2>Plans and payment</h2>
      <ul>
        <li>The Free plan costs nothing. What each plan includes is on the <Link href="/pricing">pricing page</Link>.</li>
        <li>Pro is paid monthly, in advance, and <strong>renews every month until you cancel</strong>. Razorpay handles the payments.</li>
        <li>You can cancel any time on the Usage page. Pro then ends with the month you’ve paid for.</li>
        <li>If a payment fails, Pro continues for up to 7 days while it’s tried again. After that the account moves to the Free plan.</li>
        <li>We’ll tell you about a higher price at least 30 days before it applies to you, so you can cancel first.</li>
        <li>Refunds are explained on the <Link href="/refunds">refunds page</Link>.</li>
      </ul>

      <h2>Please don’t</h2>
      <ul>
        <li>add code you have no right to share, or code made to harm Cortex or other people;</li>
        <li>try to see other people’s repositories, or get around limits or security;</li>
        <li>overload Cortex, or resell it as your own service.</li>
      </ul>
      <p>The source code of Cortex is public on GitHub. These terms are about the service at this address, not about that code.</p>

      <h2>Ending it</h2>
      <p>You can stop at any time: remove your repositories and uninstall Cortex on GitHub. We may suspend an account that breaks these terms. Unless it’s urgent, we’ll write to you first and give you a chance to put it right. If we ever close Cortex, we’ll tell you at least 30 days ahead and refund the part of a paid month you can’t use.</p>

      <h2>If something goes wrong</h2>
      <p>As far as the law allows, we aren’t liable for indirect losses, such as lost profit, lost data, or the cost of a fault that reached your users. Our total liability to you is limited to what you paid us in the 12 months before the problem. Nothing here limits rights the law doesn’t allow us to limit, such as your rights as a consumer.</p>

      <h2>Law</h2>
      <p>The laws of India apply, and the courts of {BUSINESS.courtsOf} settle disputes. If you’re a consumer elsewhere, you keep the protection your own country’s law gives you. Please <Link href="/contact">write to us</Link> first. Most things can be solved that way.</p>

      <h2>Changes</h2>
      <p>We may change these terms. We’ll announce important changes in the dashboard at least 15 days before they apply. If you don’t agree, you can stop using Cortex before then.</p>

      <h2>Questions</h2>
      <p>Write to <Email />.</p>
    </Policy>
  );
}
