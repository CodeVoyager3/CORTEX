'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { FaGithub } from 'react-icons/fa';
import { AuthShell } from '@/components/auth/auth-shell';
import { useSession } from '@/components/auth/use-session';
import styles from '@/components/auth/auth.module.css';
import { policiesReady } from '@/lib/business';

const ERRORS: Record<string, string> = {
  denied: 'You cancelled on GitHub. Nothing was connected.',
  expired: 'That sign-in took too long or was opened twice. Please try again.',
  failed: 'GitHub sign-in didn’t finish. Please try again.',
  unconfigured: 'GitHub sign-in isn’t set up on the server yet.',
};

export default function LoginPage() {
  const router = useRouter();
  const { state } = useSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (state === 'in') router.replace('/dashboard');
  }, [state, router]);

  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get('error');
    if (code) queueMicrotask(() => setError(ERRORS[code] ?? ERRORS.failed!));
    // Coming back with the browser's Back button restores the page mid-click.
    const reset = (e: PageTransitionEvent) => e.persisted && setBusy(false);
    window.addEventListener('pageshow', reset);
    return () => window.removeEventListener('pageshow', reset);
  }, []);

  const start = () => {
    setBusy(true);
    const query = new URLSearchParams({ origin: window.location.origin });
    const next = new URLSearchParams(window.location.search).get('next');
    if (next) query.set('next', next); // the server only accepts paths on this site
    window.location.href = `/api/auth/login?${query}`;
  };

  const down = state === 'error';
  const message = down ? 'Cortex isn’t responding right now. Reload this page in a minute.' : error;

  return (
    <AuthShell
      foot={policiesReady
        ? <>Cortex only sees the repositories you choose. By signing in you agree to the <a href="/terms">terms</a>. See how we handle your data under <a href="/privacy">privacy</a>.</>
        : 'Cortex only sees the repositories you choose.'}
    >
      <h1>Sign in to Cortex</h1>
      <p>Use your GitHub account. New here? This creates your account too.</p>
      <div className={styles.actions}>
        <button type="button" className={styles.button} onClick={start} disabled={busy || down}>
          <FaGithub size={22} aria-hidden />
          {busy ? 'Opening GitHub…' : 'Continue with GitHub'}
        </button>
      </div>
      {message && <p role="alert" className={styles.error}>{message}{down && <> <a href="/uptime">See what’s going on</a></>}</p>}
    </AuthShell>
  );
}
