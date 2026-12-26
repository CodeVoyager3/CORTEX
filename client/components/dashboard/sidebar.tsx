'use client';

import { useState, useEffect } from 'react';
import { PanelLeftClose, PanelLeftOpen, GitPullRequest } from 'lucide-react';
import {
  LayoutGridDuotone,
  MessageSquareTextDuotone,
  GitBranchDuotone,
  FoldersDuotone,
  SquareArrowOutUpRightDuotone,
} from '@/components/ui/rune-icons';
import { type HealthInfo } from '@/lib/api';

export type NavView = 'reviews' | 'repositories' | 'dependencies' | 'copilot' | 'overview';

interface SidebarProps {
  currentView: NavView;
  onNavigate: (view: NavView) => void;
  health?: HealthInfo | null;
}

const primaryNav = [
  { id: 'reviews' as NavView, label: 'PR Impact Feed', icon: GitPullRequest },
  { id: 'repositories' as NavView, label: 'Repositories & Rules', icon: FoldersDuotone },
];

const exploreNav = [
  { id: 'dependencies' as NavView, label: 'Dependency Explorer', icon: GitBranchDuotone },
  { id: 'copilot' as NavView, label: 'Copilot Chat', icon: MessageSquareTextDuotone },
  { id: 'overview' as NavView, label: 'Overview', icon: LayoutGridDuotone },
];

export function Sidebar({ currentView, onNavigate }: SidebarProps) {
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    queueMicrotask(() => {
      try {
        const saved = window.localStorage.getItem('cortex:sidebar-collapsed');
        if (saved === 'true') setCollapsed(true);
      } catch {}
    });
  }, []);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('cortex:sidebar-collapsed', String(next));
      } catch {}
      return next;
    });
  };

  const renderItem = (item: { id: NavView; label: string; icon: React.ComponentType<{ className?: string }> }) => {
    const active = currentView === item.id;
    const Icon = item.icon;
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => onNavigate(item.id)}
        title={collapsed ? item.label : undefined}
        className={`w-full flex items-center ${
          collapsed ? 'justify-center px-2' : 'gap-2.5 px-2.5'
        } py-2 rounded-lg text-left text-sm font-medium transition-colors ${
          active
            ? 'bg-orange-500/10 text-orange-600 dark:text-orange-400 border border-orange-500/20'
            : 'text-neutral-700 dark:text-neutral-200 hover:bg-neutral-200/50 dark:hover:bg-neutral-800/50 hover:text-neutral-900 dark:hover:text-white border border-transparent'
        }`}
      >
        <Icon
          className={`w-4 h-4 flex-shrink-0 ${
            active ? 'text-orange-500' : 'text-neutral-600 dark:text-neutral-300'
          }`}
        />
        {!collapsed && <span className="truncate">{item.label}</span>}
      </button>
    );
  };

  return (
    <aside
      className={`hidden lg:flex flex-col h-full bg-neutral-50 dark:bg-neutral-900/40 border-r border-neutral-200 dark:border-neutral-800/80 shrink-0 overflow-hidden transition-[width] duration-200 ease-out ${
        collapsed ? 'w-[68px]' : 'w-60'
      }`}
    >
      {/* Top header + collapse toggle */}
      <div className={`flex items-center pt-4 pb-1 ${collapsed ? 'justify-center px-2' : 'justify-between px-4'}`}>
        {!collapsed && (
          <p className="text-[10px] font-mono font-semibold uppercase tracking-wider text-neutral-600 dark:text-neutral-300">
            PR Impact Guard
          </p>
        )}
        <button
          type="button"
          onClick={toggleCollapsed}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="p-1.5 rounded-md text-neutral-600 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-200/60 dark:hover:bg-neutral-800/60 transition-colors"
        >
          {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
        </button>
      </div>

      {/* Navigation */}
      <div className="flex-1 overflow-y-auto scrollbar-hide py-2 px-2.5 space-y-5">
        <div className="space-y-1">{primaryNav.map(renderItem)}</div>

        <div className="space-y-1 pt-2 border-t border-neutral-200/80 dark:border-neutral-800/70">
          {!collapsed && (
            <p className="px-2.5 pb-1 text-[10px] font-mono font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
              Explore
            </p>
          )}
          {exploreNav.map(renderItem)}
        </div>
      </div>

      {/* Footer link */}
      <div className="border-t border-neutral-200 dark:border-neutral-800/80 px-2.5 py-3">
        <a
          href="https://github.com/CodeVoyager3/CORTEX"
          target="_blank"
          rel="noopener noreferrer"
          title="CodeVoyager3/CORTEX"
          className={`flex items-center ${
            collapsed ? 'justify-center px-2' : 'justify-between px-2.5'
          } py-2 rounded-lg text-xs text-neutral-600 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-neutral-200 hover:bg-neutral-200/50 dark:hover:bg-neutral-800/50 transition-colors`}
        >
          {!collapsed && <span className="font-mono truncate">CodeVoyager3/CORTEX</span>}
          <SquareArrowOutUpRightDuotone className="w-3.5 h-3.5 flex-shrink-0" />
        </a>
      </div>
    </aside>
  );
}
