'use client';

import { useState, useEffect, useCallback } from 'react';
import { UserButton } from '@clerk/nextjs';
import { GitBranch, ChevronRight, Sun, Moon } from 'lucide-react';
import Link from 'next/link';
import { Sidebar } from '@/components/dashboard/sidebar';
import { OverviewPanel } from '@/components/dashboard/overview-panel';
import { CopilotPanel } from '@/components/dashboard/copilot-panel';
import { DependencyPanel } from '@/components/dashboard/dependency-panel';
import { RepoPanel } from '@/components/dashboard/repo-panel';
import { type ActivityItem } from '@/components/dashboard/activity-feed';
import { getHealth, type HealthInfo } from '@/lib/api';

export type NavView = 'overview' | 'copilot' | 'dependencies' | 'repositories';

const viewLabels: Record<NavView, string> = {
  overview: 'Overview',
  copilot: 'Copilot Chat',
  dependencies: 'Dependency Explorer',
  repositories: 'Repositories',
};

export default function DashboardPage() {
  const [currentView, setCurrentView] = useState<NavView>('overview');
  const [backendOnline, setBackendOnline] = useState(false);
  const [health, setHealth] = useState<HealthInfo | null>(null);
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const [isDark, setIsDark] = useState(true);
  const [pendingQuery, setPendingQuery] = useState<string | null>(null);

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

  const addActivity = useCallback((item: ActivityItem) => {
    setActivity((prev) => [item, ...prev].slice(0, 20));
  }, []);

  const handleLaunchQuery = useCallback((query: string) => {
    setPendingQuery(query);
    setCurrentView('copilot');
  }, []);

  const breadcrumbs: NavView[] =
    currentView !== 'overview' ? ['overview', currentView] : ['overview'];

  return (
    <div className={isDark ? 'dark' : ''}>
      <div className="min-h-screen h-screen bg-white dark:bg-neutral-950 text-neutral-900 dark:text-neutral-100 flex flex-col overflow-hidden font-sans transition-colors duration-200">
        {/* Top Nav */}
        <header className="w-full bg-white dark:bg-neutral-950 border-b border-neutral-200 dark:border-neutral-800/80 px-5 h-14 flex items-center justify-between shrink-0 z-30">
          <div className="flex items-center gap-2">
            <Link href="/" className="flex items-center gap-2 group">
              <div className="w-7 h-7 rounded-md bg-orange-500 flex items-center justify-center">
                <GitBranch className="w-4 h-4 text-white" />
              </div>
              <span className="text-neutral-900 dark:text-neutral-100 font-bold text-sm tracking-tight font-mono hidden sm:block">
                CORTEX
              </span>
            </Link>

            <div className="flex items-center gap-1 ml-2">
              {breadcrumbs.map((crumb, i) => (
                <div key={crumb} className="flex items-center gap-1">
                  {i > 0 && <ChevronRight className="w-3.5 h-3.5 text-neutral-300 dark:text-neutral-600" />}
                  <button
                    onClick={() => setCurrentView(crumb)}
                    className={`text-xs px-2 py-1 rounded-md transition-colors ${
                      i === breadcrumbs.length - 1
                        ? 'text-neutral-800 dark:text-neutral-200 font-medium bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800'
                        : 'text-neutral-400 dark:text-neutral-500 hover:text-neutral-700 dark:hover:text-neutral-300'
                    }`}
                  >
                    {viewLabels[crumb]}
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div
              className={`hidden sm:flex items-center gap-1.5 text-xs border px-2.5 py-1 rounded-md font-mono ${
                backendOnline
                  ? 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/20'
                  : 'text-red-500 dark:text-red-400 bg-red-50 dark:bg-red-500/10 border-red-200 dark:border-red-500/20'
              }`}
            >
              <span className={`inline-flex rounded-full h-1.5 w-1.5 ${backendOnline ? 'bg-emerald-500' : 'bg-red-500'}`} />
              {backendOnline ? 'API online' : 'API offline'}
            </div>

            <button
              onClick={() => setIsDark(!isDark)}
              title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="flex items-center justify-center w-8 h-8 rounded-md border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 transition-colors"
              aria-label="Toggle theme"
            >
              {isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>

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
            {/* Mobile-only tab strip */}
            <div className="md:hidden border-b border-neutral-200 dark:border-neutral-800/80 px-4 overflow-x-auto scrollbar-hide shrink-0 bg-white dark:bg-neutral-950">
              <div className="flex gap-0 min-w-max">
                {(Object.entries(viewLabels) as [NavView, string][]).map(([view, label]) => {
                  const active = currentView === view;
                  return (
                    <button
                      key={view}
                      onClick={() => setCurrentView(view)}
                      className={`relative flex items-center gap-2 px-4 py-3 text-xs font-medium transition-colors border-b-2 ${
                        active
                          ? 'text-neutral-900 dark:text-neutral-100 border-orange-500'
                          : 'text-neutral-400 dark:text-neutral-500 border-transparent hover:text-neutral-600 dark:hover:text-neutral-300'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Active panel */}
            <div className="flex-1 flex overflow-hidden bg-white dark:bg-neutral-950">
              {currentView === 'overview' && (
                <OverviewPanel
                  onNavigate={setCurrentView}
                  onSelectQuery={handleLaunchQuery}
                  activity={activity}
                  backendOnline={backendOnline}
                  health={health}
                />
              )}
              {currentView === 'copilot' && (
                <CopilotPanel
                  onActivity={addActivity}
                  initialQuery={pendingQuery}
                  onClearInitialQuery={() => setPendingQuery(null)}
                />
              )}
              {currentView === 'dependencies' && (
                <DependencyPanel onActivity={addActivity} />
              )}
              {currentView === 'repositories' && (
                <RepoPanel onActivity={addActivity} />
              )}
            </div>
          </main>
        </div>
      </div>
    </div>
  );
}
