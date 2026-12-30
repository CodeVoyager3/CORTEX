import '@fontsource-variable/inter-tight';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { CortexLogo } from '@/components/brand/cortex-logo';
import { BUSINESS, POLICIES, policiesReady } from '@/lib/business';
import styles from './policy.module.css';

/** One policy page. Doesn't exist while the business details are missing, rather than showing gaps. */
export function Policy({ path, title, lede, children }: { path: string; title: string; lede: ReactNode; children: ReactNode }) {
  if (!policiesReady) notFound();
  return (
    <div className={styles.page}>
      <header>
        <Link href="/" aria-label="Cortex home"><CortexLogo /></Link>
        <Link href="/pricing">Pricing</Link>
      </header>
      <main>
        <nav aria-label="Policies">
          {POLICIES.map(([href, label]) => <Link key={href} href={href} aria-current={href === path ? 'page' : undefined}>{label}</Link>)}
        </nav>
        <article>
          <h1>{title}</h1>
          <p className={styles.lede}>{lede}</p>
          {children}
          <p className={styles.updated}>Last changed on {BUSINESS.updated}.</p>
        </article>
      </main>
    </div>
  );
}

export const Email = () => <a href={`mailto:${BUSINESS.email}`}>{BUSINESS.email}</a>;
