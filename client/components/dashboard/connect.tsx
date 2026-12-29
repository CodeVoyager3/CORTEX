'use client';

import type { SyncResult } from '@/lib/api';
import { Empty, Loading } from './bits';
import styles from './dashboard.module.css';
import { useWorkspace } from './workspace';

const PROBLEM: Record<NonNullable<SyncResult['problem']>, string> = {
  signin: 'GitHub didn’t accept your sign-in. Sign out, then sign in again.',
  app_mismatch:
    'The server’s GitHub settings don’t match. GITHUB_APP_ID, GITHUB_APP_CLIENT_ID and GITHUB_APP_CLIENT_SECRET must all come from the same GitHub App.',
  app_key_format:
    'The server can’t read GITHUB_APP_PRIVATE_KEY. Generate a private key in your GitHub App settings and paste the whole .pem file, including the BEGIN and END lines.',
  app_key:
    'GITHUB_APP_PRIVATE_KEY on the server isn’t a current key for this GitHub App. Generate a new one in the App’s settings and paste the whole .pem file. The App ID is right.',
  app_credentials:
    'GitHub refused GITHUB_APP_ID and GITHUB_APP_PRIVATE_KEY on the server. Check that both come from the same GitHub App, or generate a new private key.',
};

/** Opens GitHub in its own tab, so this page is still here to pick up the result. */
export function ChooseRepositories({ className }: { className?: string }) {
  const { install, expectChanges } = useWorkspace();
  if (!install?.installUrl) return null;
  return (
    <a className={className ?? styles.primary} href={install.installUrl} target="_blank" rel="noreferrer" onClick={expectChanges}>
      Choose repositories<span className={styles.srOnly}> on GitHub, opens a new tab</span>
    </a>
  );
}

/** What stopped GitHub from answering, if anything did. */
export function SyncProblem() {
  const { synced, syncError, syncing } = useWorkspace();
  const text = syncError ?? (synced?.problem ? PROBLEM[synced.problem] : null);
  return text && !syncing ? <p className={styles.banner} role="alert">{text}</p> : null;
}

/** The dashboard before there is a repository to show. */
export function NoRepositories() {
  const { synced, syncing, syncError, sync } = useWorkspace();
  if (syncing || (!synced && !syncError)) return <Loading label="Looking for your repositories on GitHub" />;
  const again = <button type="button" className={styles.secondary} onClick={() => void sync()}>Check again</button>;

  if (syncError || synced?.problem) {
    return (
      <>
        <SyncProblem />
        <Empty title="Your repositories couldn’t be loaded"><div className={styles.actions}>{again}</div></Empty>
      </>
    );
  }
  if (synced?.status === 'installed') {
    return (
      <Empty title="No repositories to show yet">
        <p>Cortex is installed for {synced.accounts.join(', ')}, but it has no repository there that you can push to. Pick some on GitHub, then come back to this tab.</p>
        <div className={styles.actions}><ChooseRepositories />{again}</div>
      </Empty>
    );
  }
  return (
    <Empty title="Choose your first repository">
      <p>GitHub opens in a new tab. Pick your repositories there, then come back to this one and they’ll appear here.</p>
      <div className={styles.actions}><ChooseRepositories />{again}</div>
    </Empty>
  );
}
