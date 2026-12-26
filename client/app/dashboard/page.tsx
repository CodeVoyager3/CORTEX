'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { UserButton, useAuth, useUser } from '@clerk/nextjs';
import Link from 'next/link';
import { CortexLogo } from '@/components/brand/cortex-logo';
import { PRImpactPanel } from '@/components/dashboard/pr-impact-panel';
import { RepoPanel } from '@/components/dashboard/repo-panel';
import { listRepos, registerAuthTokenGetter, type ApiRepo } from '@/lib/api';

type View = 'reviews' | 'repositories';

export default function DashboardPage() {
  const [view, setView] = useState<View>('reviews');
  const [repos, setRepos] = useState<ApiRepo[]>([]);
  const [activeRepoId, setActiveRepoId] = useState<string>('');
  const [reposLoaded, setReposLoaded] = useState(false);
  const initialUrlSyncDone = useRef(false);
  const { getToken } = useAuth();
  const { user } = useUser();

  useEffect(() => {
    registerAuthTokenGetter(() => getToken());
  }, [getToken]);

  useEffect(() => {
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
  }, []);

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

  const handleReposChange = useCallback((list: ApiRepo[]) => {
    setRepos(list);
    setActiveRepoId((prev) =>
      prev && list.some((r) => r.id === prev) ? prev : (list[0]?.id ?? ''),
    );
  }, []);

  const activeRepo = repos.find((r) => r.id === activeRepoId);

  return (
    <div className="min-h-dvh h-dvh bg-black text-[#f0f0f0] flex flex-col overflow-hidden font-sans">
      <a
        href="#dashboard-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-white focus:px-3 focus:py-2 focus:text-xs focus:font-medium focus:text-black"
      >
        Skip to main content
      </a>

      {/* Single clean top bar: Cortex [repo ▾] | Reviews | Repositories | (avatar) */}
      <header className="w-full h-14 px-4 sm:px-6 border-b border-white/[0.08] bg-black/90 backdrop-blur-xl flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <Link href="/" className="flex items-center shrink-0 rounded-md focus-ring">
            <CortexLogo variant="mono" markClassName="size-5" textClassName="hidden sm:inline text-[21px]" />
          </Link>

          {repos.length > 0 && (
            <select
              value={activeRepoId}
              onChange={(e) => setActiveRepoId(e.target.value)}
              aria-label="Active repository"
              className="hidden sm:block h-8 max-w-[240px] px-2.5 text-xs font-mono rounded-lg bg-[#060709] border border-white/[0.12] text-[#f0f0f0] focus-ring transition-colors truncate"
            >
              {repos.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.owner}/{r.name}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="flex items-center gap-2 sm:gap-4 shrink-0">
          <nav className="flex items-center gap-1" aria-label="Dashboard sections">
            {(['reviews', 'repositories'] as View[]).map((tab) => {
              const active = view === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => setView(tab)}
                  className={`focus-ring px-2.5 sm:px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-all duration-150 capitalize border cursor-pointer ${
                    active
                      ? 'text-white bg-white/[0.1] border-white/[0.1]'
                      : 'text-[#a1a4a5] border-transparent hover:text-[#f0f0f0] hover:bg-white/[0.04]'
                  }`}
                >
                  {tab}
                </button>
              );
            })}
          </nav>

          <UserButton
            appearance={{
              elements: {
                avatarBox: 'h-7 w-7 rounded-full ring-1 ring-white/15',
              },
            }}
          />
        </div>
      </header>

      {/* Dedicated mobile repo selector row so it never overlaps Reviews */}
      {repos.length > 0 && (
        <div className="sm:hidden px-4 py-2 border-b border-white/[0.08] bg-black shrink-0">
          <select
            value={activeRepoId}
            onChange={(e) => setActiveRepoId(e.target.value)}
            aria-label="Active repository"
            className="w-full h-9 px-3 text-xs font-mono rounded-lg bg-[#060709] border border-white/[0.12] text-[#f0f0f0] focus-ring transition-colors truncate"
          >
            {repos.map((r) => (
              <option key={r.id} value={r.id}>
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
            userFirstName={user?.firstName ?? undefined}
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
