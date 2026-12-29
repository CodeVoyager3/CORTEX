'use client';

import { useAuth, useSignIn } from '@clerk/nextjs';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { FaGithub } from 'react-icons/fa';
import { AuthShell } from '@/components/auth/auth-shell';
import { clerkErrorMessage } from '@/components/auth/clerk-error';
import { safeNextPath } from '@/components/auth/next-path';
import styles from '@/components/auth/auth.module.css';

const FAILED = 'GitHub sign-in didn’t finish. Please try again.';
const nextPath = () => safeNextPath(new URLSearchParams(window.location.search).get('redirect_url'));

export default function LoginPage() {
  const router = useRouter();
  const { isLoaded, isSignedIn } = useAuth();
  const { signIn } = useSignIn();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isLoaded && isSignedIn) router.replace(nextPath());
  }, [isLoaded, isSignedIn, router]);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).has('failed')) queueMicrotask(() => setError(FAILED));
    // Coming back with the browser's Back button restores the page mid-click.
    const reset = (e: PageTransitionEvent) => e.persisted && setBusy(false);
    window.addEventListener('pageshow', reset);
    return () => window.removeEventListener('pageshow', reset);
  }, []);

  const start = async () => {
    setBusy(true);
    setError(null);
    const next = nextPath();
    try {
      const { error: failure } = await signIn.sso({
        strategy: 'oauth_github',
        redirectUrl: next,
        redirectCallbackUrl: `/login/callback?redirect_url=${encodeURIComponent(next)}`,
      });
      if (!failure) return;
      setError(clerkErrorMessage(failure, FAILED));
    } catch (err) {
      setError(clerkErrorMessage(err, FAILED));
    }
    setBusy(false);
  };

  return (
    <AuthShell foot="Cortex only sees the repositories you choose.">
      <h1>Sign in to Cortex</h1>
      <p>Use your GitHub account. New here? This creates your account too.</p>
      <div className={styles.actions}>
        <button type="button" className={styles.button} onClick={start} disabled={busy || !isLoaded}>
          <FaGithub size={22} aria-hidden />
          {busy ? 'Opening GitHub…' : 'Continue with GitHub'}
        </button>
      </div>
      {error && <p role="alert" className={styles.error}>{error}</p>}
    </AuthShell>
  );
}
