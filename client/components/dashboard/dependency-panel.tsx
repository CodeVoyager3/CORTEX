'use client';

import { useState, useEffect } from 'react';
import { Loader2 } from 'lucide-react';
import {
  GitBranchDuotone as GitBranch,
  SearchDuotone as Search,
  ActivityDuotone as Network,
  ChevronRightDuotone as ChevronRight,
  ChevronDownDuotone as ChevronDown,
  CircleAlertDuotone as AlertCircle,
  InfoDuotone as Info,
  CodeDuotone as Code2,
  ArrowRightDuotone as ArrowRight,
  LayoutGridDuotone as LayoutGrid,
  Layers2Duotone as ListTree,
} from '@/components/ui/rune-icons';
import { type ActivityItem } from './activity-feed';
import { getDependencies, getDependencySymbols, type DependencyMatch, type SymbolSummary } from '@/lib/api';
import { Tabs, TabsList, TabsTrigger } from '@/components/motion/tabs';
import { CopyButton } from '@/components/motion/copy-button';
import { DependencyFlowCanvas } from './dependency-flow-canvas';

interface DepNode {
  entity: string;
  dependencies: string[];
  callers?: string[];
  matches?: DependencyMatch[];
  found: boolean;
}

interface DependencyPanelProps {
  onActivity: (item: ActivityItem) => void;
  activeRepoId?: string;
  initialSymbol?: string | null;
  onClearInitialSymbol?: () => void;
  onSimulateRefactor?: (symbol: string) => void;
}

export function DependencyPanel({
  onActivity,
  activeRepoId,
  initialSymbol,
  onClearInitialSymbol,
  onSimulateRefactor,
}: DependencyPanelProps) {
  const [query, setQuery] = useState('');
  const [result, setResult] = useState<DepNode | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expandedDeps, setExpandedDeps] = useState<Set<string>>(new Set());
  const [history, setHistory] = useState<string[]>([]);
  const [availableSymbols, setAvailableSymbols] = useState<SymbolSummary[]>([]);
  const [viewMode, setViewMode] = useState<'graph' | 'tree'>('graph');
  const [showCodeDrawer, setShowCodeDrawer] = useState(true);

  const availableEntities = availableSymbols.map((s) => s.name);

  // Load indexed symbols dynamically from active repository
  useEffect(() => {
    let isMounted = true;
    getDependencySymbols(activeRepoId)
      .then((res) => {
        if (isMounted) {
          setAvailableSymbols(res.symbols ?? []);
        }
      })
      .catch(() => {
        if (isMounted) setAvailableSymbols([]);
      });
    return () => {
      isMounted = false;
    };
  }, [activeRepoId]);

  useEffect(() => {
    if (initialSymbol) {
      void handleSearch(initialSymbol);
      onClearInitialSymbol?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialSymbol]);

  const handleSearch = async (entity?: string) => {
    const target = entity ?? query.trim();
    if (!target || isLoading) return;

    setIsLoading(true);
    setError(null);
    setResult(null);

    onActivity({
      id: crypto.randomUUID(),
      query: `Dependencies of ${target}`,
      entity: target,
      type: 'dependency',
      time: 'just now',
    });

    try {
      const data = await getDependencies(target, activeRepoId);
      setResult({
        entity: data.target_entity ?? target,
        dependencies: data.found ? data.dependencies ?? [] : [],
        callers: data.found ? data.callers ?? [] : [],
        matches: data.matches ?? [],
        found: data.found ?? false,
      });
      setHistory((prev) => [target, ...prev.filter((h) => h !== target)].slice(0, 8));
      if (entity) setQuery(entity);
    } catch (err) {
      setError(
        err instanceof TypeError
          ? 'Could not reach the backend. Please verify the API service is online.'
          : err instanceof Error
          ? err.message
          : 'Failed to fetch dependencies',
      );
    } finally {
      setIsLoading(false);
    }
  };

  const toggleDep = (dep: string) =>
    setExpandedDeps((prev) => {
      const next = new Set(prev);
      next.has(dep) ? next.delete(dep) : next.add(dep);
      return next;
    });

  const primaryMatch = result?.matches?.[0];

  return (
    <div className="flex-1 flex flex-col overflow-hidden animate-fade-in">
      {/* Header */}
      <div className="px-4 sm:px-6 lg:px-7 py-4 border-b border-neutral-100 dark:border-neutral-800/60 flex flex-wrap items-center justify-between gap-2 shrink-0 bg-white dark:bg-neutral-950">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-orange-500/10 border border-orange-500/20 flex items-center justify-center">
            <GitBranch className="w-4 h-4 text-orange-500 dark:text-orange-400" />
          </div>
          <div>
            <h1 className="text-sm font-bold text-neutral-900 dark:text-neutral-100 tracking-tight">
              Dependency Explorer
            </h1>
            <p className="text-neutral-400 dark:text-neutral-500 text-xs">
              Interactive AST graph & call relationship visualizer
            </p>
          </div>
        </div>

        {/* View toggle when results exist */}
        {result && result.dependencies.length > 0 && (
          <Tabs value={viewMode} onValueChange={(v) => setViewMode(v as 'graph' | 'tree')} variant="segment">
            <TabsList className="bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800">
              <TabsTrigger value="graph" className="text-xs px-3 py-1">
                <LayoutGrid className="w-3.5 h-3.5 mr-1.5" />
                Graph
              </TabsTrigger>
              <TabsTrigger value="tree" className="text-xs px-3 py-1">
                <ListTree className="w-3.5 h-3.5 mr-1.5" />
                List
              </TabsTrigger>
            </TabsList>
          </Tabs>
        )}
      </div>

      <div className="flex-1 overflow-y-auto xl:overflow-hidden scrollbar-hide bg-white dark:bg-neutral-950">
        <div className="grid grid-cols-1 xl:grid-cols-3 min-h-full xl:h-full">
          {/* Left panel */}
          <div className="xl:border-r border-neutral-100 dark:border-neutral-800/60 px-4 sm:px-6 py-5 sm:py-6 flex flex-col gap-6 bg-neutral-50/50 dark:bg-neutral-900/20 xl:overflow-y-auto">
            <div>
              <label className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400 dark:text-neutral-500 block mb-2">
                Entity Name
              </label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-300 dark:text-neutral-600" />
                  <input
                    type="text"
                    placeholder="e.g. getProjects, AdminDashboard…"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                    className="w-full pl-10 pr-4 py-2.5 bg-white dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-700 focus:border-orange-300 dark:focus:border-orange-500/50 focus:ring-2 focus:ring-orange-100 dark:focus:ring-orange-500/10 rounded-xl text-neutral-900 dark:text-neutral-100 placeholder-neutral-400 dark:placeholder-neutral-500 text-sm outline-none transition-all"
                  />
                </div>
                <button
                  onClick={() => handleSearch()}
                  disabled={isLoading || !query.trim()}
                  className="px-4 py-2.5 bg-orange-500 hover:bg-orange-600 disabled:opacity-30 disabled:cursor-not-allowed rounded-xl text-sm font-semibold text-white transition-colors shrink-0 shadow-sm"
                >
                  {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Network className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Indexed entities chips */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400 dark:text-neutral-500">
                  Indexed Symbols
                </p>
                <span className="text-[10px] text-neutral-400 font-mono">
                  {availableEntities.length} available
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5 max-h-48 overflow-y-auto scrollbar-hide">
                {availableEntities.map((e) => (
                  <button
                    key={e}
                    onClick={() => handleSearch(e)}
                    className="px-2.5 py-1 rounded-lg bg-white dark:bg-neutral-900/60 hover:bg-orange-50 dark:hover:bg-orange-500/10 border border-neutral-200 dark:border-neutral-700 hover:border-orange-200 dark:hover:border-orange-500/30 text-neutral-600 dark:text-neutral-300 hover:text-orange-600 dark:hover:text-orange-400 text-xs font-mono transition-all flex items-center gap-1.5"
                  >
                    <span>{e}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* History */}
            {history.length > 0 && (
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400 dark:text-neutral-500 mb-2">
                  Recent Searches
                </p>
                <div className="space-y-0.5">
                  {history.map((h) => (
                    <button
                      key={h}
                      onClick={() => handleSearch(h)}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-800/50 text-neutral-500 dark:text-neutral-400 hover:text-neutral-800 dark:hover:text-neutral-200 text-sm transition-colors text-left"
                    >
                      <Code2 className="w-3.5 h-3.5 text-neutral-300 dark:text-neutral-600" />
                      <span className="font-mono text-xs truncate">{h}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex gap-2.5 p-3 rounded-xl bg-orange-50 dark:bg-orange-500/5 border border-orange-100 dark:border-orange-500/15 mt-auto">
              <Info className="w-4 h-4 text-orange-500 dark:text-orange-400/60 flex-shrink-0 mt-0.5" />
              <p className="text-neutral-500 dark:text-neutral-400 text-xs leading-relaxed">
                Click any symbol or dependency node to interactively traverse your AST call graph and blast radius.
              </p>
            </div>
          </div>

          {/* Right panel — results & visual graph */}
          <div className="xl:col-span-2 px-6 py-6 flex flex-col">
            {!result && !isLoading && !error && (
              <div className="h-full min-h-[380px] flex flex-col items-center justify-center gap-4 text-center">
                <div className="w-16 h-16 rounded-2xl bg-orange-50 dark:bg-orange-500/10 border border-orange-200 dark:border-orange-500/20 flex items-center justify-center shadow-sm">
                  <Network className="w-8 h-8 text-orange-400 dark:text-orange-400" />
                </div>
                <div>
                  <p className="text-neutral-800 dark:text-neutral-200 text-sm font-semibold">
                    Explore Codebase Dependencies
                  </p>
                  <p className="text-neutral-400 dark:text-neutral-500 text-xs mt-1 max-w-sm">
                    Select any indexed symbol from the left or search above to generate an interactive dependency graph.
                  </p>
                </div>
                {availableEntities.length > 0 ? (
                  <div className="flex flex-wrap justify-center gap-2 max-w-md mt-2">
                    {availableSymbols.slice(0, 6).map((sym) => (
                      <button
                        key={`${sym.filePath}::${sym.name}`}
                        onClick={() => handleSearch(sym.name)}
                        className="px-3 py-1.5 rounded-lg bg-neutral-100 dark:bg-neutral-800/60 hover:bg-orange-500/10 border border-neutral-200 dark:border-neutral-700 hover:border-orange-500/30 text-xs font-mono text-neutral-600 dark:text-neutral-300 transition-colors flex items-center gap-1.5"
                      >
                        <span>{sym.name}</span>
                        <span className="text-[10px] text-neutral-400">{sym.depCount}e</span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-neutral-400 dark:text-neutral-500 mt-1">
                    Index a repository first to populate real AST symbols.
                  </p>
                )}
              </div>
            )}

            {isLoading && (
              <div className="h-full min-h-[380px] flex flex-col items-center justify-center gap-3">
                <div className="w-10 h-10 rounded-full border-2 border-orange-200 dark:border-orange-500/30 border-t-orange-500 animate-spin" />
                <p className="text-neutral-400 dark:text-neutral-500 text-sm font-medium">
                  Traversing AST knowledge graph…
                </p>
              </div>
            )}

            {error && (
              <div className="flex items-start gap-3 p-4 rounded-xl bg-red-50 dark:bg-red-500/5 border border-red-100 dark:border-red-500/20">
                <AlertCircle className="w-5 h-5 text-red-500 dark:text-red-400 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="text-red-600 dark:text-red-400 text-sm font-medium">Query Error</p>
                  <p className="text-red-500/70 dark:text-red-400/60 text-xs mt-1">{error}</p>
                </div>
              </div>
            )}

            {result && (
              <div className="animate-fade-in space-y-6 flex-1 flex flex-col">
                {/* Result metadata header */}
                <div className="flex items-center gap-4 p-4 rounded-xl bg-neutral-50 dark:bg-neutral-900/40 border border-neutral-100 dark:border-neutral-800/60 shrink-0">
                  <div className="w-10 h-10 rounded-xl bg-orange-500/10 border border-orange-500/20 flex items-center justify-center shrink-0">
                    <Code2 className="w-5 h-5 text-orange-500 dark:text-orange-400" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <code className="text-orange-600 dark:text-orange-400 font-mono text-base font-bold">
                        {result.entity}
                      </code>
                      {result.matches && result.matches[0] && (
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-neutral-200 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400 font-mono">
                          {result.matches[0].nodeType}
                        </span>
                      )}
                    </div>
                    <p className="text-neutral-400 dark:text-neutral-500 text-xs mt-0.5 truncate">
                      {result.matches && result.matches[0]
                        ? `${result.matches[0].repository} · ${result.matches[0].filePath}`
                        : result.found
                        ? `${result.dependencies.length} direct dependencies mapped`
                        : 'Not found in currently indexed repository'}
                    </p>
                  </div>
                  <div className="ml-auto flex items-center gap-2 shrink-0">
                    <CopyButton value={result.entity} className="h-7 px-2" />
                    <div className="px-3 py-1 rounded-full bg-orange-50 dark:bg-orange-500/10 border border-orange-100 dark:border-orange-500/20 text-orange-600 dark:text-orange-400 text-xs font-semibold">
                      {result.dependencies.length} deps
                    </div>
                  </div>
                </div>

                {/* Incoming Callers ("Who calls X") */}
                {result.callers && result.callers.length > 0 && (
                  <div className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-900/40 border border-neutral-200 dark:border-neutral-800 space-y-2">
                    <p className="text-[11px] font-mono font-semibold uppercase tracking-wider text-neutral-400 dark:text-neutral-500">
                      Incoming Callers ({result.callers.length})
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {result.callers.map((caller) => {
                        const sym = caller.split(' ')[0] ?? caller;
                        return (
                          <button
                            key={caller}
                            onClick={() => handleSearch(sym)}
                            className="px-2.5 py-1 rounded-md bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 hover:border-orange-500/40 text-xs font-mono text-neutral-700 dark:text-neutral-300 transition-colors"
                          >
                            {caller}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Empty / Not Found States */}
                {!result.found ? (
                  <div className="p-6 rounded-2xl bg-neutral-50 dark:bg-neutral-900/30 border border-neutral-200/80 dark:border-neutral-800 space-y-4">
                    <div className="flex items-start gap-3">
                      <Info className="w-5 h-5 text-orange-500 shrink-0 mt-0.5" />
                      <div>
                        <h3 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                          Entity &ldquo;{result.entity}&rdquo; not found in indexed repositories
                        </h3>
                        <p className="text-neutral-400 text-xs mt-1 leading-relaxed">
                          No matching symbol was found in the active repository&apos;s Tree-sitter AST index. Try selecting one of the indexed symbols below.
                        </p>
                      </div>
                    </div>

                    {availableEntities.length > 0 && (
                      <div className="pt-2 border-t border-neutral-200/60 dark:border-neutral-800">
                        <p className="text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-2">
                          Indexed symbols in active repository:
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {availableEntities.slice(0, 6).map((sym) => (
                            <button
                              key={sym}
                              onClick={() => handleSearch(sym)}
                              className="px-3 py-1.5 rounded-lg bg-white dark:bg-neutral-800 hover:bg-orange-500/10 border border-neutral-200 dark:border-neutral-700 hover:border-orange-500/40 text-xs font-mono text-neutral-700 dark:text-neutral-300 transition-colors flex items-center gap-1.5 shadow-sm"
                            >
                              <span>{sym}</span>
                              <ArrowRight className="w-3 h-3 text-orange-500" />
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ) : result.dependencies.length === 0 ? (
                  <div className="flex items-center gap-3 px-4 py-4 rounded-xl bg-neutral-50 dark:bg-neutral-900/40 border border-neutral-100 dark:border-neutral-800/60 text-neutral-400 dark:text-neutral-500 text-sm">
                    <Info className="w-4 h-4 flex-shrink-0" />
                    No direct outgoing dependencies found. This entity is a leaf node in the call graph.
                  </div>
                ) : viewMode === 'graph' ? (
                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
                    <div className={primaryMatch?.content && showCodeDrawer ? 'lg:col-span-2 space-y-2' : 'lg:col-span-3 space-y-2'}>
                      {/* Mobile Vertical Blast-Radius Flow (< 640px) */}
                      <div className="sm:hidden space-y-3">
                        {result.callers && result.callers.length > 0 && (
                          <div className="space-y-1.5">
                            <p className="text-[11px] font-mono uppercase tracking-wider text-neutral-500">
                              Incoming Callers ({result.callers.length})
                            </p>
                            <div className="space-y-1.5 pl-3 border-l-2 border-neutral-200 dark:border-neutral-800">
                              {result.callers.map((caller, idx) => (
                                <button
                                  key={`m-caller-${caller}-${idx}`}
                                  type="button"
                                  onClick={() => handleSearch(caller)}
                                  className="w-full text-left px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/60 text-xs font-mono text-neutral-800 dark:text-neutral-200 break-words hover:border-orange-400 transition-colors"
                                >
                                  {caller}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}

                        <div className="px-3.5 py-2.5 rounded-lg border-2 border-orange-500/70 bg-orange-50/70 dark:bg-orange-950/30">
                          <p className="text-[10px] font-mono uppercase tracking-wider text-orange-600 dark:text-orange-400">
                            Target Symbol
                          </p>
                          <p className="text-xs font-mono font-semibold text-neutral-950 dark:text-neutral-50 break-words mt-0.5">
                            {result.entity}
                          </p>
                        </div>

                        {result.dependencies.length > 0 && (
                          <div className="space-y-1.5">
                            <p className="text-[11px] font-mono uppercase tracking-wider text-neutral-500">
                              Outgoing Dependencies ({result.dependencies.length})
                            </p>
                            <div className="space-y-1.5 pl-3 border-l-2 border-orange-300 dark:border-orange-800">
                              {result.dependencies.map((dep, idx) => (
                                <button
                                  key={`m-dep-${dep}-${idx}`}
                                  type="button"
                                  onClick={() => handleSearch(dep)}
                                  className="w-full text-left px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900/60 text-xs font-mono text-neutral-800 dark:text-neutral-200 break-words hover:border-orange-400 transition-colors"
                                >
                                  {dep}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}

                        {primaryMatch?.content && (
                          <button
                            type="button"
                            onClick={() => setShowCodeDrawer((v) => !v)}
                            className="text-[11px] font-mono text-orange-600 dark:text-orange-400 hover:underline"
                          >
                            {showCodeDrawer ? 'Hide AST Code Drawer' : 'Show AST Code Drawer'}
                          </button>
                        )}
                      </div>

                      {/* Desktop / Tablet Interactive Canvas (>= 640px) */}
                      <div className="hidden sm:block space-y-2">
                        <DependencyFlowCanvas
                          rootEntity={result.entity}
                          callers={result.callers ?? []}
                          dependencies={result.dependencies}
                          onSelectSymbol={(sym) => handleSearch(sym)}
                        />
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-neutral-400 dark:text-neutral-500">
                          <span>Click any caller or dependency node in the canvas to traverse its AST edges.</span>
                          {primaryMatch?.content && (
                            <button
                              type="button"
                              onClick={() => setShowCodeDrawer((v) => !v)}
                              className="text-orange-600 dark:text-orange-400 hover:underline"
                            >
                              {showCodeDrawer ? 'Hide AST Code Drawer' : 'Show AST Code Drawer'}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    {primaryMatch?.content && showCodeDrawer && (
                      <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/50 p-4 space-y-3 h-[440px] flex flex-col">
                        <div className="flex items-center justify-between gap-2 border-b border-neutral-200 dark:border-neutral-800 pb-2.5">
                          <div className="min-w-0">
                            <p className="text-xs font-mono font-semibold text-neutral-900 dark:text-neutral-100 truncate">
                              AST Slice Preview
                            </p>
                            <p className="text-[11px] font-mono text-neutral-500 dark:text-neutral-400 truncate">
                              {primaryMatch.filePath}
                              {primaryMatch.startLine && primaryMatch.endLine
                                ? `:${primaryMatch.startLine}-${primaryMatch.endLine}`
                                : ''}
                            </p>
                          </div>
                        </div>

                        <pre className="flex-1 overflow-auto rounded-lg bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 p-3 font-mono text-[11px] leading-relaxed text-neutral-800 dark:text-neutral-200">
                          {primaryMatch.content}
                        </pre>

                        {onSimulateRefactor && (
                          <button
                            type="button"
                            onClick={() => onSimulateRefactor(result.entity)}
                            className="w-full py-2 px-3 rounded-lg bg-orange-500 hover:bg-orange-600 text-white text-xs font-medium transition-colors flex items-center justify-center gap-1.5"
                          >
                            <span>Simulate Refactor in Copilot</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  /* LIST / TREE VIEW */
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400 dark:text-neutral-500 mb-3">
                      Dependency Chain ({result.dependencies.length})
                    </p>
                    <div className="space-y-1.5">
                      {result.dependencies.map((dep, i) => {
                        const expanded = expandedDeps.has(dep);
                        return (
                          <div
                            key={i}
                            className="rounded-xl overflow-hidden border border-neutral-100 dark:border-neutral-800/60"
                          >
                            <button
                              onClick={() => toggleDep(dep)}
                              className="w-full flex items-center gap-3 px-4 py-3 bg-white dark:bg-neutral-900/40 hover:bg-neutral-50 dark:hover:bg-neutral-800/40 transition-colors text-left group"
                            >
                              <span className="text-neutral-300 dark:text-neutral-600 font-mono text-xs w-5 text-right">
                                {i + 1}
                              </span>
                              <div className="w-6 h-6 rounded-md bg-indigo-50 dark:bg-indigo-500/10 border border-indigo-100 dark:border-indigo-500/20 flex items-center justify-center flex-shrink-0">
                                <GitBranch className="w-3 h-3 text-indigo-500 dark:text-indigo-400" />
                              </div>
                              <code className="text-neutral-700 dark:text-neutral-300 font-mono text-sm group-hover:text-neutral-900 dark:group-hover:text-neutral-100 transition-colors flex-1 truncate">
                                {dep}
                              </code>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleSearch(dep);
                                }}
                                className="opacity-100 sm:opacity-0 sm:group-hover:opacity-100 text-neutral-400 dark:text-neutral-500 hover:text-orange-500 dark:hover:text-orange-400 text-xs transition-all px-2 py-0.5 rounded-md hover:bg-orange-50 dark:hover:bg-orange-500/10 shrink-0 flex items-center gap-1"
                              >
                                Explore
                                <ArrowRight className="w-3 h-3" />
                              </button>
                              {expanded ? (
                                <ChevronDown className="w-4 h-4 text-neutral-300 dark:text-neutral-600 flex-shrink-0" />
                              ) : (
                                <ChevronRight className="w-4 h-4 text-neutral-300 dark:text-neutral-600 flex-shrink-0" />
                              )}
                            </button>
                            {expanded && (
                              <div className="px-4 py-3 bg-neutral-50 dark:bg-neutral-800/20 border-t border-neutral-100 dark:border-neutral-800/40 animate-fade-in flex items-center justify-between">
                                <p className="text-neutral-400 dark:text-neutral-500 text-xs">
                                  Direct AST dependency of{' '}
                                  <code className="font-mono text-neutral-600 dark:text-neutral-400">
                                    {result.entity}
                                  </code>
                                </p>
                                <button
                                  onClick={() => handleSearch(dep)}
                                  className="text-orange-500 hover:text-orange-600 text-xs font-semibold flex items-center gap-1"
                                >
                                  Traverse Graph <ArrowRight className="w-3 h-3" />
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
