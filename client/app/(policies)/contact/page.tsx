import type { Metadata } from 'next';
import { Email, Policy } from '@/components/policies/policy';
import { BUSINESS } from '@/lib/business';

export const metadata: Metadata = { title: 'Contact | Cortex', description: 'How to reach the people who run Cortex, and how to make a complaint.' };

export default function ContactPage() {
  return (
    <Policy path="/contact" title="Contact" lede={<>Write to us about anything. A person reads every message.</>}>
      <dl>
        <div><dt>Email</dt><dd><Email /></dd></div>
        {BUSINESS.phone && <div><dt>Phone</dt><dd><a href={`tel:${BUSINESS.phone.replace(/[^+\d]/g, '')}`}>{BUSINESS.phone}</a></dd></div>}
        <div><dt>Business</dt><dd>{BUSINESS.legalName}</dd></div>
        <div><dt>Address</dt><dd>{BUSINESS.address}</dd></div>
      </dl>

      <h2>Complaints</h2>
      <p>{BUSINESS.complaintsContact} is our grievance officer. Write to <Email /> with “Complaint” in the subject, and include your GitHub username. You’ll hear that we received it within 48 hours, and we solve it within one month.</p>

      <h2>Security</h2>
      <p>Found a way to see something you shouldn’t? Please write to us before telling anyone else, with “Security” in the subject. Don’t post secrets or private code in a public GitHub issue.</p>
    </Policy>
  );
}
