'use client';

import { useState, useEffect, useCallback } from 'react';
import {
  FoldersDuotone, GitBranchDuotone,
  ArrowRightDuotone, RefreshCwDuotone, ServerCogDuotone, MessageSquareTextDuotone, TerminalDuotone, ActivityDuotone,
} from '@/components/ui/rune-icons';
import { MetricCard } from '@/components/arc/metric-card/metric-card';
import { OnboardingChecklist, type OnboardingStep } from '@/components/arc/onboarding-checklist/onboarding-checklist';
import { ActivityFeed, type ActivityItem } from './activity-feed';
import { getStats, type HealthInfo, type StatsInfo } from '@/lib/api';
import { useRepoSuggestions } from '@/app/dashboard/hooks/useRepoSuggestions';

type NavView = 'overview' | 'copilot' | 'dependencies' | 'repositories';

interface OverviewPanelProps {
  onNavigate: (view: NavView) => void;
  onSelectQuery: (query: string) => void;
  activity: ActivityItem[];
  backendOnline: boolean;
  health: HealthInfo | null;
  activeRepoId?: string;
}

export function OverviewPanel({
  onNavigate,
  onSelectQuery,
  activity,
  backendOnline,
  health,
  activeRepoId,
}: OverviewPanelProps) {
  const [currentTime, setCurrentTime] = useState(new Date());
  const [stats, setStats] = useState<StatsInfo | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const { prompts, repository: activeRepoLabel } = useRepoSuggestions(activeRepoId);

  useEffect(() => {
    const t = setInterval(() => setCurrentTime(new Date()), 60000);
    return () => clearInterval(t);
  }, []);

  const loadStats = useCallback(async () => {
    setRefreshing(true);
    try {
      setStats(await getStats());
    } catch {
      // Backend offline / not ready — cards keep showing their last values.
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    getStats()
      .then((res) => {
        if (mounted) setStats(res);
      })
      .catch(() => {
        // Backend offline / not ready — cards keep showing their last values.
      });
    return () => {
      mounted = false;
    };
  }, []);

  const fmt = (value: number | undefined) =>
    value === undefined ? '—' : value.toLocaleString('en-US');

  const ragQueue = health?.queues?.rag ?? null;
  const queueBusy = ragQueue ? ragQueue.active + ragQueue.waiting : 0;
  const healthRows = [
    {
      label: 'GraphRAG Engine',
      status: health ? (health.ok ? 'Operational' : 'Degraded') : 'Offline',
      ok: Boolean(health?.ok),
      icon: TerminalDuotone,
    },
    {
      label: 'Embedding Pipeline',
      status: health ? (health.pineconeConfigured ? 'Operational' : 'Not Configured') : 'Offline',
      ok: Boolean(health?.pineconeConfigured),
      icon: ServerCogDuotone,
    },
    {
      label: 'Ingestion Queue',
      status: !health?.redis ? 'Offline' : queueBusy > 0 ? `Processing (${queueBusy})` : 'Idle',
      ok: Boolean(health?.redis),
      icon: ActivityDuotone,
    },
  ];

  return (
    <div className="flex-1 flex flex-col overflow-hidden animate-fade-in">
      {/* Header */}
      <div className="px-4 sm:px-6 lg:px-7 py-4 sm:py-5 border-b border-neutral-200 dark:border-neutral-800/80 flex flex-wrap items-start justify-between gap-2 shrink-0">
        <div>
          <h1 className="text-lg font-semibold text-neutral-900 dark:text-neutral-100 tracking-tight">
            Overview
          </h1>
          <p className="text-neutral-600 dark:text-neutral-300 text-xs mt-0.5 font-mono">
            {currentTime.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}
            {' · '}
            <span className={backendOnline ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500 dark:text-red-400'}>
              {backendOnline ? 'API operational' : 'API unreachable'}
            </span>
          </p>
        </div>
        <button
          onClick={() => void loadStats()}
          className="flex items-center gap-2 text-neutral-700 dark:text-neutral-200 hover:text-neutral-900 dark:hover:text-neutral-100 transition-colors text-xs border border-neutral-200 dark:border-neutral-800 px-3 py-1.5 rounded-md bg-white dark:bg-neutral-900"
        >
          <RefreshCwDuotone className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto scrollbar-hide px-4 sm:px-6 lg:px-7 py-5 sm:py-6 space-y-8">
        {/* Stats */}
        <section>
          <h2 className="text-[11px] font-mono font-semibold uppercase tracking-wider text-neutral-600 dark:text-neutral-300 mb-3">
            Index Summary
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
            <MetricCard
              label="Files Indexed"
              value={stats?.filesIndexed ?? 0}
              context="Source files parsed by Tree-sitter"
            />
            <MetricCard
              label="AST Symbols"
              value={stats?.chunks ?? 0}
              context="Functions, methods, and classes"
            />
            <MetricCard
              label="Call Edges"
              value={stats?.relationships ?? 0}
              context="Resolved calls and imports"
            />
            <MetricCard
              label="Repositories"
              value={stats?.totalRepos ?? 0}
              context="Active indexed codebases"
            />
          </div>
        </section>

        {/* Workspace Onboarding Checklist */}
        <section>
          <OnboardingChecklist
            title="Workspace Setup"
            doneTitle="Workspace Ready"
            readOnly
            completed={[
              ...((stats?.totalRepos ?? 0) > 0 ? ['index-repo'] : []),
              ...(activity.some((a) => a.type === 'dependency') ? ['explore-graph'] : []),
              ...(activity.some((a) => a.type === 'chat') ? ['ask-copilot'] : []),
            ]}
            steps={[
              {
                id: 'index-repo',
                title: 'Index a GitHub repository',
                description: 'Paste any GitHub URL or owner/name to extract AST chunks and call edges.',
                actionLabel: 'Go to Repositories',
                onAction: () => onNavigate('repositories'),
              },
              {
                id: 'explore-graph',
                title: 'Inspect a symbol in Dependency Explorer',
                description: 'Visualize incoming callers, outgoing calls, and resolved imports.',
                actionLabel: 'Open Explorer',
                onAction: () => onNavigate('dependencies'),
              },
              {
                id: 'ask-copilot',
                title: 'Ask Copilot Chat about your architecture',
                description: 'Run hybrid Pinecone + PostgreSQL queries grounded in your indexed code.',
                actionLabel: 'Open Copilot',
                onAction: () => onNavigate('copilot'),
              },
            ] satisfies OnboardingStep[]}
          />
        </section>

        {/* Main 2-col layout */}
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
          {/* Quick queries + shortcuts */}
          <section className="xl:col-span-2 space-y-4">
            <h2 className="text-[11px] font-mono font-semibold uppercase tracking-wider text-neutral-600 dark:text-neutral-300">
              {activeRepoLabel ? `Ask Copilot · ${activeRepoLabel}` : 'Ask Copilot'}
            </h2>
            {prompts.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {prompts.map((p) => (
                  <button
                    key={p.text}
                    onClick={() => onSelectQuery(p.text)}
                    className="flex items-center gap-3 px-4 py-3 bg-white dark:bg-neutral-900/60 hover:bg-neutral-50 dark:hover:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-800 hover:border-orange-500/40 rounded-lg text-left text-neutral-600 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-white text-xs sm:text-sm transition-colors group"
                  >
                    <MessageSquareTextDuotone className="w-3.5 h-3.5 text-orange-500 flex-shrink-0" />
                    <span className="truncate">{p.text}</span>
                    <ArrowRightDuotone className="w-3.5 h-3.5 ml-auto opacity-0 group-hover:opacity-100 text-orange-500 transition-opacity flex-shrink-0" />
                  </button>
                ))}
              </div>
            ) : (
              <div className="px-4 py-3 rounded-lg border border-dashed border-neutral-200 dark:border-neutral-800 text-xs text-neutral-600 dark:text-neutral-300 flex items-center justify-between gap-3">
                <span>Index a repository to generate AST-grounded Copilot prompts.</span>
                <button
                  onClick={() => onNavigate('repositories')}
                  className="text-orange-600 dark:text-orange-400 font-medium hover:underline shrink-0"
                >
                  Index Repository →
                </button>
              </div>
            )}

            {/* Feature shortcuts */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
              {[
                {
                  icon: MessageSquareTextDuotone,
                  label: 'Copilot Chat',
                  desc: 'Query indexed codebases',
                  view: 'copilot' as NavView,
                },
                {
                  icon: GitBranchDuotone,
                  label: 'Dependency Explorer',
                  desc: 'Inspect AST call graphs',
                  view: 'dependencies' as NavView,
                },
                {
                  icon: FoldersDuotone,
                  label: 'Repositories',
                  desc: 'Index & trigger PR reviews',
                  view: 'repositories' as NavView,
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.label}
                    onClick={() => onNavigate(item.view)}
                    className="flex flex-col items-start gap-2.5 p-4 bg-white dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 hover:border-orange-500/40 rounded-lg text-left transition-colors group"
                  >
                    <div className="w-8 h-8 rounded-md bg-orange-500/10 border border-orange-500/20 flex items-center justify-center">
                      <Icon className="w-4 h-4 text-orange-500" />
                    </div>
                    <div>
                      <p className="text-neutral-900 dark:text-neutral-100 text-sm font-medium">
                        {item.label}
                      </p>
                      <p className="text-neutral-600 dark:text-neutral-300 text-xs mt-0.5">
                        {item.desc}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Activity feed */}
          <section>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-[11px] font-mono font-semibold uppercase tracking-wider text-neutral-600 dark:text-neutral-300">
                Session Activity
              </h2>
            </div>
            <div className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900/40 overflow-hidden">
              <ActivityFeed items={activity} />
            </div>
          </section>
        </div>

        {/* System Health */}
        <section>
          <h2 className="text-[11px] font-mono font-semibold uppercase tracking-wider text-neutral-600 dark:text-neutral-300 mb-3">
            System Health
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {healthRows.map((s) => {
              const Icon = s.icon;
              return (
                <div
                  key={s.label}
                  className="flex items-center gap-3 px-4 py-3 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900/40"
                >
                  <div
                    className={`w-8 h-8 rounded-md flex items-center justify-center flex-shrink-0 ${
                      s.ok
                        ? 'bg-emerald-500/10 text-emerald-500'
                        : 'bg-red-500/10 text-red-500'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-neutral-900 dark:text-neutral-100 truncate">
                      {s.label}
                    </p>
                    <p
                      className={`text-xs font-mono ${
                        s.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500 dark:text-red-400'
                      }`}
                    >
                      {s.status}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
