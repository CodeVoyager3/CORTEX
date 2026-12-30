'use client';

import { useState } from 'react';
import type { SyncResult } from '@/lib/api';
import { Empty, Loading, Pager, plural, usePages } from './bits';
import styles from './dashboard.module.css';
import { RoomLeft } from './limits';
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
export function ChooseRepositories({ label = 'Choose repositories', className }: { label?: string; className?: string }) {
  const { install, expectChanges } = useWorkspace();
  if (!install?.installUrl) return null;
  return (
    <a className={className ?? styles.primary} href={install.installUrl} target="_blank" rel="noreferrer" onClick={expectChanges}>
      {label}<span className={styles.srOnly}> on GitHub, opens a new tab</span>
    </a>
  );
}

/** What stopped GitHub from answering, if anything did. */
export function SyncProblem() {
  const { synced, syncError, syncing } = useWorkspace();
  const text = syncError ?? (synced?.problem ? PROBLEM[synced.problem] : null);
  return text && !syncing ? <p className={styles.banner} role="alert">{text}</p> : null;
}

/** Repositories the user gave Cortex on GitHub, to add a few at a time. Nothing is read until then. */
export function RepoPicker() {
  const { available, addRepos, syncing, synced } = useWorkspace();
  const [filter, setFilter] = useState('');
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const q = filter.trim().toLowerCase();
  const matches = available.filter((name) => name.toLowerCase().includes(q));
  const { shown, pager } = usePages(matches, 10, q);
  const chosen = available.filter((name) => picked.has(name));

  const toggle = (name: string) =>
    setPicked((all) => {
      const next = new Set(all);
      if (!next.delete(name)) next.add(name);
      return next;
    });
  const add = async () => {
    if (await addRepos(chosen)) setPicked(new Set());
  };

  return (
    <div>
      <div className={styles.tools}>
        <input type="search" className={styles.input} value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter repositories" aria-label="Filter repositories you can add" />
        <button type="button" className={styles.primary} disabled={chosen.length === 0 || syncing} onClick={() => void add()}>
          {syncing ? 'Working…' : chosen.length ? `Add ${plural(chosen.length, 'repository', 'repositories')}` : 'Add'}
        </button>
      </div>
      {synced?.limit && !syncing && chosen.length > 0 && <p className={styles.refused} role="alert">{synced.limit}</p>}
      {matches.length === 0 ? <p className={styles.dim}>Nothing matches “{filter.trim()}”.</p> : (
        <ul className={styles.picker}>
          {shown.map((name) => {
            const [owner, repo] = name.split('/');
            return (
              <li key={name}>
                <label>
                  <input type="checkbox" checked={picked.has(name)} onChange={() => toggle(name)} />
                  <span>{repo}</span>
                  <small>{owner}</small>
                </label>
              </li>
            );
          })}
        </ul>
      )}
      <Pager {...pager} label="Repositories you can add, pages" />
    </div>
  );
}

/** The dashboard before there is a repository to show. */
export function NoRepositories() {
  const { synced, syncing, syncError, sync, available } = useWorkspace();
  if ((syncing && available.length === 0) || (!synced && !syncError)) return <Loading label="Looking for your repositories on GitHub" />;
  const again = <button type="button" className={styles.secondary} onClick={() => void sync()}>Check again</button>;

  if (syncError || synced?.problem) {
    return (
      <>
        <SyncProblem />
        <Empty title="Your repositories couldn’t be loaded"><div className={styles.actions}>{again}</div></Empty>
      </>
    );
  }
  if (available.length > 0) {
    return (
      <Empty title="Choose what Cortex watches">
        <p>Cortex reads only the repositories you add, then checks their new pull requests.</p>
        <RoomLeft />
        <div className={styles.pickerBox}><RepoPicker /></div>
      </Empty>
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
