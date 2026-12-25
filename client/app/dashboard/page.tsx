'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { UserButton, useAuth } from '@clerk/nextjs';
import { useTheme } from 'next-themes';
import {
  GitBranchDuotone,
  ChevronRightDuotone,
  SearchDuotone,
  LayoutGridDuotone,
  MessageSquareTextDuotone,
  FoldersDuotone,
  SunDuotone,
  SquareArrowOutUpRightDuotone,
} from '@/components/ui/rune-icons';
import Link from 'next/link';
import Image from 'next/image';
import { Sidebar } from '@/components/dashboard/sidebar';
import { PRImpactPanel } from '@/components/dashboard/pr-impact-panel';
import { OverviewPanel } from '@/components/dashboard/overview-panel';
import { CopilotPanel } from '@/components/dashboard/copilot-panel';
import { DependencyPanel } from '@/components/dashboard/dependency-panel';
import { RepoPanel } from '@/components/dashboard/repo-panel';
import { type ActivityItem } from '@/components/dashboard/activity-feed';
import { getHealth, listRepos, registerAuthTokenGetter, type ApiRepo, type HealthInfo } from '@/lib/api';
import { ThemeToggle } from '@/components/motion/theme-toggle';
import { AnimatedBadge } from '@/components/motion/animated-badge';
import { CommandPalette, type CommandItem } from '@/components/motion/command-palette';
import { Tabs, TabsList, TabsTrigger } from '@/components/motion/tabs';

export type NavView = 'reviews' | 'repositories' | 'dependencies' | 'copilot' | 'overview';

const viewLabels: Record<NavView, string> = {
  reviews: 'PR Impact Feed',
  repositories: 'Repositories & Rules',
  dependencies: 'Dependency Explorer',
  copilot: 'Copilot Chat',
  overview: 'Overview',
};

export default function DashboardPage() {
  const [currentView, setCurrentView] = useState<NavView>('reviews');
  const [backendOnline, setBackendOnline] = useState(false);
  const [health, setHealth] = useState<HealthInfo | null>(null);
  const [activity, setActivity] = useState<ActivityItem[]>([]);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem('cortex:activity');
      if (saved) {
        setActivity(JSON.parse(saved) as ActivityItem[]);
      }
    } catch {}
  }, []);
  const [repos, setRepos] = useState<ApiRepo[]>([]);
  const [activeRepoId, setActiveRepoId] = useState<string>('');
  const [pendingQuery, setPendingQuery] = useState<string | null>(null);
  const [pendingSymbol, setPendingSymbol] = useState<string | null>(null);
  const [pendingSimSymbol, setPendingSimSymbol] = useState<string | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const { resolvedTheme, setTheme } = useTheme();
  const { getToken } = useAuth();

  useEffect(() => {
    registerAuthTokenGetter(() => getToken());
  }, [getToken]);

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
          setActiveRepoId((prev) => prev || list[0].id);
        }
      })
      .catch(() => {});
  }, []);

  const addActivity = useCallback((item: ActivityItem) => {
    setActivity((prev) => {
      const next = [item, ...prev].slice(0, 20);
      try {
        window.localStorage.setItem('cortex:activity', JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  const handleLaunchQuery = useCallback((query: string) => {
    setPendingQuery(query);
    setCurrentView('copilot');
  }, []);

  const commandItems: CommandItem[] = useMemo(
    () => [
      {
        id: 'nav-reviews',
        label: 'Open PR Impact Feed',
        group: 'Navigation',
        icon: GitBranchDuotone,
        hint: '1',
        onSelect: () => setCurrentView('reviews'),
      },
      {
        id: 'nav-repositories',
        label: 'Manage Repositories & Rules',
        group: 'Navigation',
        icon: FoldersDuotone,
        hint: '2',
        onSelect: () => setCurrentView('repositories'),
      },
      {
        id: 'nav-dependencies',
        label: 'Open Dependency Explorer',
        group: 'Navigation',
        icon: GitBranchDuotone,
        hint: '3',
        onSelect: () => setCurrentView('dependencies'),
      },
      {
        id: 'nav-copilot',
        label: 'Open Copilot Chat',
        group: 'Navigation',
        icon: MessageSquareTextDuotone,
        hint: '4',
        onSelect: () => setCurrentView('copilot'),
      },
      {
        id: 'nav-overview',
        label: 'Go to Overview',
        group: 'Navigation',
        icon: LayoutGridDuotone,
        hint: '5',
        onSelect: () => setCurrentView('overview'),
      },
      {
        id: 'action-theme',
        label: resolvedTheme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode',
        group: 'Preferences',
        icon: SunDuotone,
        onSelect: () => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark'),
      },
      {
        id: 'action-github',
        label: 'Open CORTEX on GitHub',
        group: 'Links',
        icon: SquareArrowOutUpRightDuotone,
        onSelect: () => window.open('https://github.com/CodeVoyager3/CORTEX', '_blank', 'noopener,noreferrer'),
      },
    ],
    [resolvedTheme, setTheme],
  );

  const breadcrumbs: NavView[] =
    currentView !== 'reviews' ? ['reviews', currentView] : ['reviews'];

  return (
    <div className="min-h-dvh h-dvh bg-white dark:bg-neutral-950 text-neutral-900 dark:text-neutral-100 flex flex-col overflow-hidden font-sans">
      <CommandPalette
        items={commandItems}
        open={paletteOpen}
        onOpenChange={setPaletteOpen}
        placeholder="Jump to a view or action…"
        recent
      />

      {/* Top Nav */}
      <header className="w-full bg-white dark:bg-neutral-950 border-b border-neutral-200 dark:border-neutral-800/80 px-3.5 sm:px-5 h-14 flex items-center justify-between shrink-0 z-30">
        <div className="flex items-center gap-2">
          <Link href="/" className="flex items-center gap-2 group">
            <Image
              src="/logo.png"
              alt="CORTEX logo"
              width={28}
              height={28}
              className="w-7 h-7 rounded-md object-contain"
            />
            <span className="text-neutral-900 dark:text-neutral-100 font-bold text-sm tracking-tight font-mono hidden sm:block">
              CORTEX
            </span>
          </Link>

          <div className="flex items-center gap-1 ml-2">
            {breadcrumbs.map((crumb, i) => (
              <div key={crumb} className="flex items-center gap-1">
                {i > 0 && <ChevronRightDuotone className="w-3.5 h-3.5 text-neutral-600 dark:text-neutral-300" />}
                <button
                  onClick={() => setCurrentView(crumb)}
                  className={`text-xs px-2 py-1 rounded-md transition-colors ${
                    i === breadcrumbs.length - 1
                      ? 'text-neutral-800 dark:text-neutral-200 font-medium bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800'
                      : 'text-neutral-600 dark:text-neutral-300 hover:text-neutral-700 dark:hover:text-neutral-300'
                  }`}
                >
                  {viewLabels[crumb]}
                </button>
              </div>
            ))}
            {repos.length > 0 && (
              <div className="flex items-center gap-1 ml-2">
                <span className="text-[11px] font-mono text-neutral-600 dark:text-neutral-300">Repo:</span>
                <select
                  value={activeRepoId}
                  onChange={(e) => setActiveRepoId(e.target.value)}
                  aria-label="Active Repository"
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
          <button
            onClick={() => setPaletteOpen(true)}
            className="hidden sm:flex items-center gap-2 h-8 px-2.5 rounded-md border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-xs text-neutral-600 dark:text-neutral-300 transition-colors"
            title="Open Command Palette (⌘K)"
          >
            <SearchDuotone className="w-3.5 h-3.5" />
            <span>Commands</span>
            <kbd className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 text-neutral-400">
              ⌘K
            </kbd>
          </button>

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

          <UserButton
            appearance={{
              elements: {
                avatarBox: 'h-7 w-7 rounded-full ring-1 ring-neutral-200 dark:ring-neutral-800',
                userButtonPopoverCard: 'shadow-xl border border-neutral-200 dark:border-neutral-800',
                userButtonPopoverActionButton: 'hover:bg-neutral-100 dark:hover:bg-neutral-800',
                userButtonPopoverFooter: 'hidden',
              },
            }}
          />
        </div>
      </header>

      {/* Body */}
      <div className="flex flex-1 overflow-hidden">
        <Sidebar currentView={currentView} onNavigate={setCurrentView} health={health} />

        <main className="flex-1 flex flex-col overflow-hidden">
          {/* Mobile & tablet Tabs */}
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

          {/* Active panel */}
          <div className="flex-1 flex overflow-hidden bg-white dark:bg-neutral-950">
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
                onActivity={addActivity}
                initialQuery={pendingQuery}
                onClearInitialQuery={() => setPendingQuery(null)}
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
              <RepoPanel
                onActivity={addActivity}
                onReposChange={(list) => {
                  setRepos(list);
                  setActiveRepoId((prev) =>
                    prev && list.some((r) => r.id === prev) ? prev : (list[0]?.id ?? ''),
                  );
                }}
              />
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
