'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { setupSkipped } from '@/components/auth/setup-skip';
import { CortexMark } from '@/components/brand/cortex-logo';
import { RollText } from '@/components/blueprint/primitives';
import { PRImpactPanel } from '@/components/dashboard/pr-impact-panel';
import { RepoPanel } from '@/components/dashboard/repo-panel';
import { AccountButton } from '@/components/auth/account-button';
import { AuthShell, Busy } from '@/components/auth/auth-shell';
import { useSession } from '@/components/auth/use-session';
import { getInstall, listRepos, type ApiRepo } from '@/lib/api';

type View = 'reviews' | 'repositories';

export default function DashboardPage() {
  const [view, setView] = useState<View>('reviews');
  const [repos, setRepos] = useState<ApiRepo[]>([]);
  const [activeRepoId, setActiveRepoId] = useState<string>('');
  const [reposLoaded, setReposLoaded] = useState(false);
  const initialUrlSyncDone = useRef(false);
  const router = useRouter();
  const { user, state } = useSession({ required: true });
  const userId = user?.id;

  useEffect(() => {
    if (!userId) return;
    const params = new URLSearchParams(window.location.search);
    const initialView = params.get('view');
    const requestedRepo = params.get('repo');
    if (initialView === 'repositories') {
      queueMicrotask(() => setView('repositories'));
    }
    initialUrlSyncDone.current = true;

    listRepos()
      .then((list) => {
        setRepos(list);
        if (list.length > 0) {
          const match = requestedRepo ? list.find((r) => r.id === requestedRepo) : undefined;
          setActiveRepoId((prev) =>
            match ? match.id : prev && list.some((r) => r.id === prev) ? prev : list[0]!.id,
          );
        }
      })
      .catch(() => {})
      .finally(() => {
        setReposLoaded(true);
      });
  }, [userId]);

  useEffect(() => {
    if (!initialUrlSyncDone.current || !reposLoaded) return;
    const url = new URL(window.location.href);
    if (view === 'repositories') {
      url.searchParams.set('view', 'repositories');
    } else {
      url.searchParams.delete('view');
    }
    if (activeRepoId) {
      url.searchParams.set('repo', activeRepoId);
    } else {
      url.searchParams.delete('repo');
    }
    const next = `${url.pathname}${url.search}${url.hash}`;
    if (next !== `${window.location.pathname}${window.location.search}${window.location.hash}`) {
      window.history.replaceState(null, '', next);
    }
  }, [view, activeRepoId, reposLoaded]);

  // First-time users with nothing to look at go to setup; everyone else is left alone.
  const hasOwnRepos = repos.some((r) => !r.isPublicDemo);
  useEffect(() => {
    if (!reposLoaded || hasOwnRepos || !userId || setupSkipped(userId)) return;
    let mounted = true;
    getInstall()
      .then((info) => {
        if (mounted && info.status === 'not_installed') router.replace('/setup');
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [reposLoaded, hasOwnRepos, userId, router]);

  const handleReposChange = useCallback((list: ApiRepo[]) => {
    setRepos(list);
    setActiveRepoId((prev) =>
      prev && list.some((r) => r.id === prev) ? prev : (list[0]?.id ?? ''),
    );
  }, []);

  const activeRepo = repos.find((r) => r.id === activeRepoId);

  if (!user) {
    return (
      <AuthShell>
        {state === 'error' ? (
          <>
            <h1>Cortex isn’t responding</h1>
            <p>Your work is safe. Reload this page in a minute.</p>
          </>
        ) : (
          <Busy title="Opening your dashboard" />
        )}
      </AuthShell>
    );
  }

  return (
    <div className="min-h-dvh h-dvh bg-[#F1EEE7] text-[#232323] flex flex-col overflow-hidden font-sans">
      <a
        href="#dashboard-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-[4px] focus:bg-[#F1EEE7] focus:px-3 focus:py-2 focus:font-mono focus:text-xs focus:font-medium focus:text-[#232323]"
      >
        Skip to main content
      </a>

      {/* Dark architectural top chrome */}
      <header className="w-full h-14 px-4 sm:px-6 border-b border-black bg-[#191919] text-[#F1EEE7] flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href="/"
            className="ca-focus flex items-center gap-2 shrink-0 rounded-[3px] px-1 py-0.5 text-white hover:opacity-90 transition-opacity"
          >
            <CortexMark className="size-4 text-white" />
            <span className="hidden sm:inline font-mono text-[13px] font-medium uppercase tracking-[0.06em] leading-none">
              CORTEX
            </span>
          </Link>

          {repos.length > 0 && (
            <>
              <span className="hidden sm:inline-block h-4 w-px bg-white/15" aria-hidden />
              <select
                value={activeRepoId}
                onChange={(e) => setActiveRepoId(e.target.value)}
                aria-label="Active repository"
                className="ca-focus hidden sm:block h-8 max-w-[260px] px-2.5 text-xs font-mono rounded-[4px] bg-[#232323] border border-white/[0.14] text-[#F1EEE7] transition-colors truncate"
              >
                {repos.map((r) => (
                  <option key={r.id} value={r.id} className="bg-[#191919] text-[#F1EEE7]">
                    {r.owner}/{r.name}
                  </option>
                ))}
              </select>
            </>
          )}
        </div>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <nav className="flex items-center gap-1" aria-label="Dashboard sections">
            {(['reviews', 'repositories'] as View[]).map((tab) => {
              const active = view === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => setView(tab)}
                  className={`ca-roll-trigger ca-focus inline-flex items-center gap-1.5 px-2.5 sm:px-3 h-8 rounded-[4px] font-mono text-[11px] uppercase tracking-[0.05em] transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#F1EEE7] text-[#191919] font-medium'
                      : 'text-[#DEDEDE] hover:text-white hover:bg-white/[0.08]'
                  }`}
                >
                  <RollText text={tab} />
                  {active && (
                    <span className="size-[5px] rounded-full bg-[#FF9100]" aria-hidden />
                  )}
                </button>
              );
            })}
          </nav>

          <AccountButton user={user} />
        </div>
      </header>

      {/* Dedicated mobile repo selector row */}
      {repos.length > 0 && (
        <div className="sm:hidden px-4 py-2 border-b border-black/20 bg-[#232323] shrink-0">
          <select
            value={activeRepoId}
            onChange={(e) => setActiveRepoId(e.target.value)}
            aria-label="Active repository"
            className="ca-focus w-full h-9 px-3 text-xs font-mono rounded-[4px] bg-[#191919] border border-white/[0.14] text-[#F1EEE7] transition-colors truncate"
          >
            {repos.map((r) => (
              <option key={r.id} value={r.id} className="bg-[#191919] text-[#F1EEE7]">
                {r.owner}/{r.name}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Main 2-screen workspace */}
      <main id="dashboard-main" className="flex-1 flex overflow-hidden">
        {view === 'reviews' ? (
          <PRImpactPanel
            activeRepo={activeRepo}
            repos={repos}
            userFirstName={user.name?.split(' ')[0] || user.login}
            onNavigateRepos={() => setView('repositories')}
          />
        ) : (
          <RepoPanel
            onActivity={() => {}}
            onReposChange={handleReposChange}
          />
        )}
      </main>
    </div>
  );
}
