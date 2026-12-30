import type { Metadata } from 'next';
import Link from 'next/link';
import { Email, Policy } from '@/components/policies/policy';
import { BUSINESS } from '@/lib/business';

export const metadata: Metadata = { title: 'Privacy | Cortex', description: 'What Cortex stores about you and your code, why, and how to have it deleted.' };

export default function PrivacyPage() {
  return (
    <Policy path="/privacy" title="Privacy" lede={<>Cortex stores the code of the repositories you add, because it can’t work without it. We don’t sell anything, show ads or track you, and no AI is trained on your code or reads it.</>}>
      <h2>What we store, and why</h2>
      <dl>
        <div><dt>Your GitHub account</dt><dd>Your GitHub number and username, to know which repositories and which plan are yours.</dd></div>
        <div><dt>Repositories you add</dt><dd>Their names, the text of the functions and classes in them, and how those connect. This is what Cortex compares pull requests with.</dd></div>
        <div><dt>Checks</dt><dd>Which pull requests were checked, what they affect and what was found, to show you the results and count them towards your plan.</dd></div>
        <div><dt>Payments</dt><dd>Which plan an account has, who pays for it and until when. Your card, bank and UPI details go straight to Razorpay. We never see them.</dd></div>
        <div><dt>Technical records</dt><dd>Our server notes what it does, such as which repository it read, to find faults. These notes can include repository names and your IP address.</dd></div>
      </dl>

      <h2>What stays in your browser</h2>
      <p>Signing in sets one cookie. It holds your GitHub name, picture and sign-in token, encrypted so that only our server can read it. It ends after 14 days, or when you sign out. A second cookie exists for a few minutes while you’re signing in. Your browser also remembers small choices, such as the repository you last looked at. There are no advertising or tracking cookies.</p>

      <h2>What Cortex can do on GitHub</h2>
      <p>You choose on GitHub which repositories Cortex may see. There it can read code and pull requests, and write comments on pull requests. It can’t change your code. Repositories you allow but don’t add to Cortex aren’t stored.</p>

      <h2>Who helps us run Cortex</h2>
      <ul>
        <li><strong>GitHub</strong>, for sign-in, your code and the comments on pull requests.</li>
        <li><strong>Vercel</strong> hosts the website.</li>
        <li><strong>Railway</strong> hosts the server that reads your code.</li>
        <li><strong>{BUSINESS.databaseHost}</strong> hosts the database.</li>
        <li><strong>Razorpay</strong> handles payments. Its payment window only loads when you choose to pay.</li>
      </ul>
      <p>They only get what they need for this. Some of them work outside India, so your data may be processed in other countries. We share data with nobody else, unless the law requires it.</p>

      <h2>How long we keep it</h2>
      <ul>
        <li><strong>Code and checks:</strong> until you remove the repository. They’re then deleted from our database right away. Uninstalling Cortex on GitHub removes every repository you gave it there, but not public ones you added by address. Backups can hold a copy for a short time longer.</li>
        <li><strong>Technical records:</strong> the list of finished jobs, with repository names, for 3 days. Server notes for about a month at most.</li>
        <li><strong>Your GitHub number and username, and the number of pull requests checked each month:</strong> until you ask us to delete them. They stay after you remove a repository, so that plan limits can’t be reset that way.</li>
        <li><strong>Payment records:</strong> as long as tax law requires.</li>
        <li><strong>Comments on your pull requests</strong> are on GitHub. You can delete them there.</li>
      </ul>

      <h2>Your choices</h2>
      <p>You can ask us what we have about you, have mistakes corrected, have everything deleted, or withdraw your agreement. Write to <Email /> with your GitHub username. We don’t store your email address, so we’ll ask you to show that the account is yours. We answer within 30 days. Without this data Cortex can’t work for you, so deleting it also ends your use of Cortex.</p>
      <p>If you’re not happy with our answer, see how to <Link href="/contact">make a complaint</Link>. In India you can also turn to the Data Protection Board. In the EU or UK, you can turn to your data protection authority.</p>

      <h2>Keeping it safe</h2>
      <p>Connections are encrypted, and people only see the repositories GitHub lets them see. No service is perfectly secure. If your data is ever exposed, we’ll tell you and the authorities as the law requires.</p>

      <h2>Children</h2>
      <p>Cortex is for people aged 18 and over. We don’t knowingly keep data about anyone younger.</p>

      <h2>Who is responsible</h2>
      <p>{BUSINESS.legalName}, {BUSINESS.address}. If we change this page in an important way, we’ll say so in the dashboard before it applies.</p>
    </Policy>
  );
}
