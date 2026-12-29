import '@fontsource-variable/inter-tight';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { CortexLogo, CortexMark } from '@/components/brand/cortex-logo';
import styles from './auth.module.css';

/** Shared frame for sign-in and setup: content on the left, the landing film still on the right. */
export function AuthShell({ children, foot }: { children: ReactNode; foot?: ReactNode }) {
  return (
    <div className={styles.root}>
      <main className={styles.panel}>
        <Link href="/" className={styles.brand} aria-label="Cortex home">
          <CortexLogo />
        </Link>
        <div className={styles.content}>{children}</div>
        <p className={styles.foot}>{foot}</p>
      </main>
      <div className={styles.art} aria-hidden />
    </div>
  );
}

export function Busy({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div role="status">
      <CortexMark className={styles.busy} />
      <h1>{title}</h1>
      {children}
    </div>
  );
}
