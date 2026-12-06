'use client';

import {
  LayoutGridDuotone,
  MessageSquareTextDuotone,
  GitBranchDuotone,
  FoldersDuotone,
  SquareArrowOutUpRightDuotone,
} from '@/components/ui/rune-icons';
import { type HealthInfo } from '@/lib/api';

export type NavView = 'overview' | 'copilot' | 'dependencies' | 'repositories';

interface SidebarProps {
  currentView: NavView;
  onNavigate: (view: NavView) => void;
  health?: HealthInfo | null;
}

const mainNav = [
  { id: 'overview' as NavView, label: 'Overview', icon: LayoutGridDuotone },
  { id: 'copilot' as NavView, label: 'Copilot Chat', icon: MessageSquareTextDuotone },
  { id: 'dependencies' as NavView, label: 'Dependency Explorer', icon: GitBranchDuotone },
  { id: 'repositories' as NavView, label: 'Repositories', icon: FoldersDuotone },
];

export function Sidebar({ currentView, onNavigate, health }: SidebarProps) {
  const ragQueue = health?.queues?.rag ?? null;
  const queueBusy = ragQueue ? ragQueue.active + ragQueue.waiting : 0;

  const liveServices = [
    { label: 'Database (Prisma)', ok: Boolean(health?.database) },
    { label: 'Pinecone Vector', ok: Boolean(health?.pineconeConfigured) },
    {
      label: queueBusy > 0 ? `Queue (${queueBusy} active)` : 'Postgres Queue',
      ok: Boolean(health?.redis),
    },
  ];

  return (
    <aside className="hidden lg:flex flex-col h-full w-60 bg-neutral-50 dark:bg-neutral-900/40 border-r border-neutral-200 dark:border-neutral-800/80 shrink-0 overflow-hidden">
      {/* Main navigation */}
      <div className="flex-1 overflow-y-auto scrollbar-hide py-4 px-3 space-y-6">
        <div className="space-y-1">
          <p className="px-2.5 pb-1 text-[10px] font-mono font-semibold uppercase tracking-wider text-neutral-600 dark:text-neutral-300">
            Workspace
          </p>
          {mainNav.map((item) => {
            const active = currentView === item.id;
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                onClick={() => onNavigate(item.id)}
                className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left text-sm font-medium transition-colors ${
                  active
                    ? 'bg-orange-500/10 text-orange-600 dark:text-orange-400 border border-orange-500/20'
                    : 'text-neutral-700 dark:text-neutral-200 hover:bg-neutral-200/50 dark:hover:bg-neutral-800/50 hover:text-neutral-900 dark:hover:text-neutral-200 border border-transparent'
                }`}
              >
                <Icon
                  className={`w-4 h-4 flex-shrink-0 ${
                    active ? 'text-orange-500' : 'text-neutral-600 dark:text-neutral-300'
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Live Infrastructure Status */}
        <div className="space-y-1.5">
          <p className="px-2.5 pb-1 text-[10px] font-mono font-semibold uppercase tracking-wider text-neutral-600 dark:text-neutral-300">
            Infrastructure
          </p>
          <div className="space-y-1 px-1">
            {liveServices.map((svc) => (
              <div
                key={svc.label}
                className="flex items-center justify-between px-2 py-1.5 rounded-md text-xs text-neutral-600 dark:text-neutral-300"
              >
                <span className="truncate">{svc.label}</span>
                <span
                  className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${
                    svc.ok ? 'bg-emerald-500' : 'bg-neutral-400 dark:bg-neutral-600'
                  }`}
                />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Footer link */}
      <div className="border-t border-neutral-200 dark:border-neutral-800/80 px-3 py-3">
        <a
          href="https://github.com/CodeVoyager3/CORTEX"
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center justify-between px-2.5 py-2 rounded-lg text-xs text-neutral-600 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-neutral-200 hover:bg-neutral-200/50 dark:hover:bg-neutral-800/50 transition-colors"
        >
          <span className="font-mono">CodeVoyager3/CORTEX</span>
          <SquareArrowOutUpRightDuotone className="w-3.5 h-3.5" />
        </a>
      </div>
    </aside>
  );
}
