'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  GitBranchDuotone,
  ChevronRightDuotone,
  LayoutGridDuotone,
  MessageSquareTextDuotone,
  FoldersDuotone,
  SquareArrowOutUpRightDuotone,
} from '@/components/ui/rune-icons';
import { Sidebar, type NavView } from '@/components/dashboard/sidebar';
import { PRImpactPanel } from '@/components/dashboard/pr-impact-panel';
import { OverviewPanel } from '@/components/dashboard/overview-panel';
import { CopilotPanel } from '@/components/dashboard/copilot-panel';
import { DependencyPanel } from '@/components/dashboard/dependency-panel';
import { RepoPanel } from '@/components/dashboard/repo-panel';
import { type ActivityItem } from '@/components/dashboard/activity-feed';
import { getHealth, listRepos, type ApiRepo, type HealthInfo } from '@/lib/api';
import { ThemeToggle } from '@/components/motion/theme-toggle';
import { AnimatedBadge } from '@/components/motion/animated-badge';
import { Tabs, TabsList, TabsTrigger } from '@/components/motion/tabs';

const viewLabels: Record<NavView, string> = {
  reviews: 'PR Impact Feed',
  repositories: 'Repositories & Rules',
  dependencies: 'Dependency Explorer',
  copilot: 'Copilot Chat',
  overview: 'Overview',
};

export default function SandboxPage() {
  const [currentView, setCurrentView] = useState<NavView>('dependencies');
  const [backendOnline, setBackendOnline] = useState(false);
  const [health, setHealth] = useState<HealthInfo | null>(null);
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const [repos, setRepos] = useState<ApiRepo[]>([]);
  const [activeRepoId, setActiveRepoId] = useState<string>('');
  const [pendingQuery, setPendingQuery] = useState<string | null>(null);
  const [pendingSymbol, setPendingSymbol] = useState<string | null>(null);
  const [pendingSimSymbol, setPendingSimSymbol] = useState<string | null>(null);

  useEffect(() => {
    const check = async () => {
      try {
        const data = await getHealth();
        setHealth(data);
        setBackendOnline(data.ok);
      } catch {
        setHealth(null);
        setBackendOnline(false);
      }
    };
    check();
    const id = setInterval(check, 30000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    listRepos()
      .then((list) => {
        setRepos(list);
        if (list.length > 0) {
          const requested =
            typeof window !== 'undefined'
              ? new URLSearchParams(window.location.search).get('repo')
              : null;
          const match = requested
            ? list.find((r) => `${r.owner}/${r.name}`.toLowerCase() === requested.toLowerCase())
            : undefined;
          setActiveRepoId((prev) => prev || match?.id || list[0].id);
        }
      })
      .catch(() => {});
  }, []);

  const addActivity = useCallback((item: ActivityItem) => {
    setActivity((prev) => [item, ...prev].slice(0, 20));
  }, []);

  const handleLaunchQuery = useCallback((query: string) => {
    setPendingQuery(query);
    setCurrentView('copilot');
  }, []);

  return (
    <div className="flex flex-col min-h-dvh h-dvh bg-white dark:bg-neutral-950 text-neutral-900 dark:text-neutral-100 overflow-hidden">
      {/* Public Demo Banner */}
      <div className="bg-orange-500/10 border-b border-orange-500/20 px-4 py-1.5 text-xs flex flex-wrap items-center justify-between gap-2 shrink-0">
        <span className="text-orange-700 dark:text-orange-300 font-medium">
          Public Demo Sandbox · Zero-login exploration of pre-indexed repositories
        </span>
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-1 font-medium text-orange-600 dark:text-orange-400 hover:underline"
        >
          Sign in to index your own repos
          <SquareArrowOutUpRightDuotone className="w-3 h-3" />
        </Link>
      </div>

      {/* Top Header */}
      <header className="h-13 border-b border-neutral-200 dark:border-neutral-800/80 px-3.5 sm:px-5 flex items-center justify-between shrink-0 bg-white/80 dark:bg-neutral-950/80 backdrop-blur-sm">
        <div className="flex items-center gap-3">
          <Link href="/" className="flex items-center gap-2.5 group">
            <Image
              src="/logo.png"
              alt="CORTEX logo"
              width={28}
              height={28}
              className="w-7 h-7 rounded-md object-contain"
            />
            <span className="font-semibold text-sm tracking-tight">CORTEX</span>
          </Link>
          <div className="hidden sm:flex items-center gap-1 ml-1">
            <ChevronRightDuotone className="w-3.5 h-3.5 text-neutral-600 dark:text-neutral-300" />
            <span className="text-xs px-2 py-1 rounded-md text-neutral-800 dark:text-neutral-200 font-medium bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800">
              {viewLabels[currentView]}
            </span>
            {repos.length > 0 && (
              <div className="flex items-center gap-1 ml-2">
                <span className="text-[11px] font-mono text-neutral-600 dark:text-neutral-300">Repo:</span>
                <select
                  value={activeRepoId}
                  onChange={(e) => setActiveRepoId(e.target.value)}
                  aria-label="Active Demo Repository"
                  className="text-xs font-mono px-2 py-1 rounded-md bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-neutral-800 dark:text-neutral-200 focus:outline-none focus:ring-1 focus:ring-orange-500"
                >
                  {repos.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.owner}/{r.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <AnimatedBadge
            status={backendOnline ? 'success' : 'danger'}
            size="sm"
            className="hidden sm:inline-flex font-mono rounded-md"
          >
            {backendOnline ? 'API online' : 'API offline'}
          </AnimatedBadge>
          <ThemeToggle
            variant="circle"
            className="w-8 h-8 rounded-md border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-200"
            iconClassName="w-3.5 h-3.5"
          />
          <Link
            href="/login"
            className="text-xs font-medium px-3 py-1.5 rounded-md bg-orange-500 text-white hover:bg-orange-600 transition-colors"
          >
            Sign in
          </Link>
        </div>
      </header>

      {/* Body */}
      <div className="flex flex-1 overflow-hidden">
        <Sidebar currentView={currentView} onNavigate={setCurrentView} health={health} />
        <main className="flex-1 flex flex-col overflow-hidden">
          <div className="lg:hidden border-b border-neutral-200 dark:border-neutral-800/80 px-2 sm:px-4 shrink-0 bg-white dark:bg-neutral-950 overflow-x-auto scrollbar-hide">
            <Tabs value={currentView} onValueChange={(v) => setCurrentView(v as NavView)} variant="underline">
              <TabsList className="border-b-0 w-max min-w-full justify-start">
                {(Object.entries(viewLabels) as [NavView, string][]).map(([view, label]) => (
                  <TabsTrigger key={view} value={view} className="text-xs px-3 py-2.5 whitespace-nowrap">
                    {label}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          </div>

          {currentView === 'reviews' && (
            <PRImpactPanel
              activeRepo={repos.find((r) => r.id === activeRepoId)}
              repos={repos}
              onActivity={addActivity}
              onNavigateRepos={() => setCurrentView('repositories')}
            />
          )}
          {currentView === 'overview' && (
            <OverviewPanel
              onNavigate={setCurrentView}
              onSelectQuery={handleLaunchQuery}
              activity={activity}
              backendOnline={backendOnline}
              health={health}
              activeRepoId={activeRepoId || undefined}
            />
          )}
          {currentView === 'copilot' && (
            <CopilotPanel
              initialQuery={pendingQuery}
              onClearInitialQuery={() => setPendingQuery(null)}
              onActivity={addActivity}
              activeRepoId={activeRepoId || undefined}
              initialSimSymbol={pendingSimSymbol}
              onClearInitialSimSymbol={() => setPendingSimSymbol(null)}
              onInspectSymbol={(sym) => {
                setPendingSymbol(sym);
                setCurrentView('dependencies');
              }}
            />
          )}
          {currentView === 'dependencies' && (
            <DependencyPanel
              onActivity={addActivity}
              activeRepoId={activeRepoId || undefined}
              initialSymbol={pendingSymbol}
              onClearInitialSymbol={() => setPendingSymbol(null)}
              onSimulateRefactor={(sym) => {
                setPendingSimSymbol(sym);
                setCurrentView('copilot');
              }}
            />
          )}
          {currentView === 'repositories' && (
            <RepoPanel onActivity={addActivity} />
          )}
        </main>
      </div>
    </div>
  );
}
