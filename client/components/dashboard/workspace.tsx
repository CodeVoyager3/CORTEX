'use client';

import { useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { claimSetupVisit, setupSkipped } from '@/components/auth/setup-skip';
import {
  getInstall,
  getJob,
  getUsage,
  indexRepo,
  listPulls,
  listRepos,
  listReviews,
  syncInstallations,
  triggerReview,
  type ApiRepo,
  type InstallInfo,
  type PullSummary,
  type ReviewListItem,
  type SyncResult,
  type UsageInfo,
  type User,
} from '@/lib/api';
import { buildPullRows, pullKey, type PullRow } from './pulls';

const SCOPE_KEY = 'cortex:repo';
const REFRESH_MS = 60_000;
const BUSY_REFRESH_MS = 5_000;
const JOB_POLL_MS = 2_500;
/** Reading jobs followed one by one; beyond this the list's own refresh is enough. */
const MAX_FOLLOWED = 10;

interface Job {
  queue: 'rag' | 'review';
  id: string;
  done: string;
}

interface Workspace {
  user: User;
  repos: ApiRepo[];
  rows: PullRow[];
  /** The repository being looked at, or null for all of them. */
  scope: ApiRepo | null;
  setScope: (id: string | null) => void;
  loaded: boolean;
  error: string | null;
  /** Repositories whose pull requests GitHub wouldn't list, or null if none could be listed. */
  unlisted: string[] | null;
  install: InstallInfo | null;
  /** What each account uses, or null until it's measured. */
  usage: UsageInfo | null;
  usageError: string | null;
  measureAgain: () => void;
  refresh: () => Promise<void>;
  /** Asking GitHub which repositories Cortex was given. */
  syncing: boolean;
  /** The last answer, or null before the first one. */
  synced: SyncResult | null;
  syncError: string | null;
  sync: () => Promise<void>;
  /** Granted on GitHub but not added to Cortex yet, as "owner/name". */
  available: string[];
  /** Adds repositories and starts reading them. False if it didn't work; `syncError` says why. */
  addRepos: (names: string[]) => Promise<boolean>;
  /** The user went to GitHub to pick repositories: look again when they come back. */
  expectChanges: () => void;
  isBusy: (key: string) => boolean;
  failure: (key: string) => string | undefined;
  checkPull: (repo: ApiRepo, number: number) => Promise<void>;
  readRepo: (fullName: string) => Promise<boolean>;
  notice: string;
  say: (message: string) => void;
}

const Context = createContext<Workspace | null>(null);

export function useWorkspace(): Workspace {
  const value = useContext(Context);
  if (!value) throw new Error('useWorkspace needs <WorkspaceProvider>');
  return value;
}

export const errorText = (err: unknown, fallback: string) =>
  err instanceof TypeError ? 'Cortex isn’t responding. Check your connection and try again.' : err instanceof Error && err.message ? err.message : fallback;

const repoKey = (fullName: string) => `repo:${fullName.toLowerCase()}`;
export const repoJobKey = (repo: { owner: string; name: string }) => repoKey(`${repo.owner}/${repo.name}`);

/** Queued or being read right now. */
export const isReading = (repo: ApiRepo) => repo.readState === 'waiting' || repo.readState === 'active';

function initialScope(): string | null {
  const asked = new URLSearchParams(window.location.search).get('repo');
  if (asked) return asked;
  try {
    return localStorage.getItem(SCOPE_KEY);
  } catch {
    return null;
  }
}

/** Only rendered once the user is known, so reading browser state on first render is safe. */
export function WorkspaceProvider({ user, children }: { user: User; children: ReactNode }) {
  const router = useRouter();
  const [repos, setRepos] = useState<ApiRepo[]>([]);
  const [reviews, setReviews] = useState<ReviewListItem[]>([]);
  const [live, setLive] = useState<{ pulls: PullSummary[]; failed: string[] } | null>(null);
  const [install, setInstall] = useState<InstallInfo | null>(null);
  const [scopeId, setScopeId] = useState<string | null>(initialScope);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [jobs, setJobs] = useState<Record<string, Job>>({});
  const [failures, setFailures] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState('');
  const [usage, setUsage] = useState<UsageInfo | null>(null);
  const [usageError, setUsageError] = useState<string | null>(null);
  const [measured, setMeasured] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [synced, setSynced] = useState<SyncResult | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const syncBusy = useRef(false);
  const expecting = useRef(false);

  const refresh = useCallback(async () => {
    try {
      const [nextRepos, nextReviews, nextLive] = await Promise.all([
        listRepos(),
        listReviews(),
        listPulls().catch(() => null),
      ]);
      setRepos(nextRepos);
      setReviews(nextReviews);
      setLive(nextLive);
      setError(null);
    } catch (err) {
      setError(errorText(err, 'Your repositories couldn’t be loaded.'));
    } finally {
      setLoaded(true);
    }
  }, []);

  const waiting = reviews.some((r) => r.status === 'pending') || repos.some(isReading);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    const loop = async (first: boolean) => {
      if (first || document.visibilityState === 'visible') await refresh();
      if (!stopped) timer = setTimeout(() => void loop(false), waiting ? BUSY_REFRESH_MS : REFRESH_MS);
    };
    void loop(true);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [refresh, waiting]);

  // Measured again when a repository is added, removed or read, or a check finishes.
  const usageVersion = `${repos.map((r) => `${r.id}:${r.lastIndexedSha ?? ''}`).join()}|${reviews.filter((r) => r.status !== 'pending').length}`;
  useEffect(() => {
    if (!loaded) return;
    let stopped = false;
    getUsage()
      .then((next) => {
        if (stopped) return;
        setUsage(next);
        setUsageError(null);
      })
      .catch((err) => !stopped && setUsageError(errorText(err, 'Your usage couldn’t be measured.')));
    return () => {
      stopped = true;
    };
  }, [loaded, usageVersion, measured]);
  const measureAgain = useCallback(() => setMeasured((n) => n + 1), []);

  const say = useCallback((message: string) => setNotice(message), []);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 6_000);
    return () => clearTimeout(timer);
  }, [notice]);

  const start = useCallback((key: string, job: Job) => {
    setFailures((all) => Object.fromEntries(Object.entries(all).filter(([k]) => k !== key)));
    setJobs((all) => ({ ...all, [key]: job }));
  }, []);

  const fail = useCallback((key: string, message: string) => {
    setFailures((all) => ({ ...all, [key]: message }));
  }, []);

  useEffect(() => {
    if (Object.keys(jobs).length === 0) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const poll = async () => {
      const states = await Promise.all(
        Object.entries(jobs).map(async ([key, job]) => {
          const info = await getJob(job.queue, job.id).catch(() => null);
          return { key, job, state: info?.state };
        }),
      );
      if (stopped) return;
      const ended = states.filter((s) => s.state === 'completed' || s.state === 'failed');
      if (ended.length === 0) {
        timer = setTimeout(() => void poll(), JOB_POLL_MS);
        return;
      }
      await refresh();
      if (stopped) return;
      for (const { key, job, state } of ended) {
        if (state === 'completed') say(job.done);
        else fail(key, job.queue === 'review' ? 'The check didn’t finish. Try again.' : 'Reading didn’t finish. Try again.');
      }
      setJobs((all) => Object.fromEntries(Object.entries(all).filter(([key]) => !ended.some((e) => e.key === key))));
    };
    timer = setTimeout(() => void poll(), JOB_POLL_MS);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [jobs, refresh, say, fail]);

  const ask = useCallback(async (add: string[]) => {
    if (syncBusy.current) return false;
    syncBusy.current = true;
    setSyncing(true);
    setSyncError(null);
    try {
      const result = await syncInstallations(add);
      await refresh();
      setSynced(result);
      for (const { repo, jobId } of result.jobs.slice(0, MAX_FOLLOWED)) {
        start(repoKey(repo), { queue: 'rag', id: jobId, done: `${repo} is ready.` });
      }
      return !result.problem && !result.limit;
    } catch (err) {
      setSyncError(errorText(err, 'GitHub couldn’t be reached.'));
      return false;
    } finally {
      syncBusy.current = false;
      setSyncing(false);
    }
  }, [refresh, start]);
  const sync = useCallback(async () => {
    await ask([]);
  }, [ask]);
  const addRepos = ask;

  const available = useMemo(() => {
    const added = new Set(repos.map((r) => `${r.owner}/${r.name}`.toLowerCase()));
    return (synced?.repos ?? []).map((r) => `${r.owner}/${r.name}`).filter((name) => !added.has(name.toLowerCase()));
  }, [synced, repos]);

  useEffect(() => {
    getInstall().then(setInstall).catch(() => {});
  }, []);

  // Nothing to show yet: ask GitHub directly instead of waiting for it to tell us.
  const empty = loaded && !error && !repos.some((r) => !r.isPublicDemo);
  const askedOnce = useRef(false);
  useEffect(() => {
    if (!loaded || error || askedOnce.current) return;
    askedOnce.current = true;
    if (empty) queueMicrotask(() => void sync());
  }, [loaded, error, empty, sync]);

  // First-time users go to setup; everyone else is left alone.
  useEffect(() => {
    if (empty && synced?.status === 'not_installed' && !setupSkipped(user.id) && claimSetupVisit(user.id)) router.replace('/setup');
  }, [empty, synced, user.id, router]);

  const expectChanges = useCallback(() => {
    expecting.current = true;
  }, []);
  useEffect(() => {
    const back = () => {
      if (document.visibilityState !== 'visible' || !expecting.current) return;
      expecting.current = false;
      void sync();
    };
    document.addEventListener('visibilitychange', back);
    window.addEventListener('focus', back);
    return () => {
      document.removeEventListener('visibilitychange', back);
      window.removeEventListener('focus', back);
    };
  }, [sync]);

  const checkPull = useCallback(
    async (repo: ApiRepo, number: number) => {
      const key = pullKey(repo.id, number);
      try {
        const { jobId } = await triggerReview(repo.owner, repo.name, number);
        start(key, { queue: 'review', id: jobId, done: `Finished checking #${number}.` });
      } catch (err) {
        fail(key, errorText(err, 'The check couldn’t start.'));
      }
    },
    [start, fail],
  );

  const readRepo = useCallback(
    async (input: string) => {
      const key = repoKey(input);
      try {
        const { jobId, repository } = await indexRepo(input);
        const name = `${repository.owner}/${repository.name}`;
        start(repoKey(name), { queue: 'rag', id: jobId, done: `${name} is ready.` });
        await refresh();
        return true;
      } catch (err) {
        fail(key, errorText(err, 'That repository couldn’t be read.'));
        return false;
      }
    },
    [start, fail, refresh],
  );

  const setScope = useCallback((id: string | null) => {
    setScopeId(id);
    try {
      if (id) localStorage.setItem(SCOPE_KEY, id);
      else localStorage.removeItem(SCOPE_KEY);
    } catch {
      // Storage blocked: the choice simply lasts until the page closes.
    }
  }, []);

  const value = useMemo<Workspace>(
    () => ({
      user,
      repos,
      rows: buildPullRows(repos, reviews, live),
      scope: repos.find((r) => r.id === scopeId) ?? null,
      setScope,
      loaded,
      error,
      unlisted: live ? live.failed : null,
      install,
      usage,
      usageError,
      measureAgain,
      refresh,
      syncing,
      synced,
      syncError,
      sync,
      available,
      addRepos,
      expectChanges,
      isBusy: (key) => key in jobs,
      failure: (key) => failures[key],
      checkPull,
      readRepo,
      notice,
      say,
    }),
    [user, repos, reviews, live, scopeId, setScope, loaded, error, install, usage, usageError, measureAgain, refresh, syncing, synced, syncError, sync, available, addRepos, expectChanges, jobs, failures, checkPull, readRepo, notice, say],
  );

  return <Context.Provider value={value}>{children}</Context.Provider>;
}
