'use client';

import { useAuth, useReverification, useUser } from '@clerk/nextjs';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { FaGithub } from 'react-icons/fa';
import { AuthShell, Busy } from '@/components/auth/auth-shell';
import { clerkErrorMessage } from '@/components/auth/clerk-error';
import { setupSkipped, skipSetup } from '@/components/auth/setup-skip';
import styles from '@/components/auth/auth.module.css';
import { getInstall, listRepos, registerAuthTokenGetter, type ApiRepo } from '@/lib/api';

type Step = 'checking' | 'finishing' | 'link' | 'install' | 'requested' | 'repos';

const POLL_MS = 3_000;
/** GitHub normally confirms a new installation within seconds. */
const CONFIRM_MS = 45_000;

/**
 * Runs after sign-in, and is the GitHub App's Setup URL. People who already have the App
 * pass straight through to the dashboard.
 */
export default function SetupPage() {
  const router = useRouter();
  const { isLoaded, userId, getToken } = useAuth();
  const { user } = useUser();
  const [step, setStep] = useState<Step>('checking');
  const [installUrl, setInstallUrl] = useState<string | null>(null);
  const [repos, setRepos] = useState<ApiRepo[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    registerAuthTokenGetter(() => getToken());
  }, [getToken]);

  useEffect(() => {
    if (!isLoaded || !userId) return;
    const params = new URLSearchParams(window.location.search);
    const returning = params.has('installation_id');
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let checking = false;
    const started = Date.now();

    const check = async () => {
      if (stopped || checking) return;
      checking = true;
      clearTimeout(timer);
      const info = await getInstall().catch(() => null);
      checking = false;
      if (stopped) return;

      if (returning && info?.status !== 'installed' && Date.now() - started < CONFIRM_MS) {
        setStep('finishing');
        timer = setTimeout(check, POLL_MS);
        return;
      }
      if (info?.status === 'installed' && returning) {
        setStep('repos');
      } else if (info?.needsGithub && !setupSkipped(userId)) {
        setStep('link');
      } else if (info?.status === 'not_installed' && info.installUrl && !setupSkipped(userId)) {
        setInstallUrl(info.installUrl);
        setStep('install');
      } else {
        // Installed, skipped, or we couldn't check: never hold anyone here.
        router.replace('/dashboard');
      }
    };

    if (params.get('setup_action') === 'request') {
      skipSetup(userId);
      queueMicrotask(() => setStep('requested'));
      return;
    }
    void check();
    // Installed in another tab, or came back with the Back button.
    const recheck = () => document.visibilityState === 'visible' && void check();
    document.addEventListener('visibilitychange', recheck);
    window.addEventListener('pageshow', recheck);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', recheck);
      window.removeEventListener('pageshow', recheck);
    };
  }, [isLoaded, userId, router]);

  useEffect(() => {
    if (step !== 'repos') return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const poll = async () => {
      const mine = (await listRepos().catch(() => [])).filter((r) => r.installationId && !r.isPublicDemo);
      if (stopped) return;
      if (mine.length > 0) setRepos(mine);
      timer = setTimeout(poll, POLL_MS);
    };
    void poll();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [step]);

  const createGithubLink = useReverification(() =>
    user?.createExternalAccount({ strategy: 'oauth_github', redirectUrl: `${window.location.origin}/setup` }),
  );
  const linkGithub = async () => {
    setError(null);
    let message = 'GitHub couldn’t be connected. Please try again.';
    try {
      const account = await createGithubLink();
      const url = account?.verification?.externalVerificationRedirectURL;
      if (url) {
        window.location.href = url.href;
        return;
      }
    } catch (err) {
      message = clerkErrorMessage(err, message);
    }
    setError(message);
  };

  const skip = () => {
    if (userId) skipSetup(userId);
    router.replace('/dashboard');
  };
  const dashboard = <Link href="/dashboard" className={styles.link}>Open the dashboard</Link>;

  return (
    <AuthShell foot={step === 'install' ? 'You can change this on GitHub at any time.' : undefined}>
      {step === 'checking' && (
        <Busy title="Checking your GitHub setup">
          <div className={styles.actions}>{dashboard}</div>
        </Busy>
      )}
      {step === 'finishing' && (
        <Busy title="Finishing up with GitHub">
          <div className={styles.actions}>{dashboard}</div>
        </Busy>
      )}
      {step === 'link' && (
        <>
          <h1>Connect GitHub</h1>
          <p>Your account isn’t linked to GitHub yet. Cortex needs it to find your repositories.</p>
          <div className={styles.actions}>
            <button type="button" className={styles.button} onClick={linkGithub}>
              <FaGithub size={22} aria-hidden />Connect GitHub
            </button>
            <button type="button" className={styles.link} onClick={skip}>Not now</button>
          </div>
          {error && <p role="alert" className={styles.error}>{error}</p>}
        </>
      )}
      {step === 'install' && installUrl && (
        <>
          <h1>Choose your repositories</h1>
          <p>Pick them on GitHub. Cortex then checks every new pull request in those repositories, and you only do this once.</p>
          <div className={styles.actions}>
            <a className={styles.button} href={installUrl}>
              <FaGithub size={22} aria-hidden />Choose repositories
            </a>
            <button type="button" className={styles.link} onClick={skip}>Not now</button>
          </div>
        </>
      )}
      {step === 'requested' && (
        <>
          <h1>Waiting for approval</h1>
          <p>GitHub has asked your organisation’s owner to approve Cortex. Its repositories appear once they do.</p>
          <div className={styles.actions}>{dashboard}</div>
        </>
      )}
      {step === 'repos' && (
        <>
          <h1>You’re connected</h1>
          <p>Cortex is reading your repositories. You can start now while the rest finish.</p>
          <ul className={styles.repos} aria-live="polite">
            {repos.length === 0 && <li><span>Waiting for the first repository…</span></li>}
            {repos.map((r) => (
              <li key={r.id}>
                <span>{r.owner}/{r.name}</span>
                <span data-ready={Boolean(r.lastIndexedSha)}>{r.lastIndexedSha ? 'Ready' : 'Reading…'}</span>
              </li>
            ))}
          </ul>
          <div className={styles.actions}>
            <Link href="/dashboard" className={styles.button}>Open the dashboard</Link>
          </div>
        </>
      )}
    </AuthShell>
  );
}
