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
import {
  getDependencies,
  getDependencySymbols,
  getHotspots,
  type BlastRadiusInfo,
  type DependencyMatch,
  type HotspotsResponse,
  type SymbolSummary,
} from '@/lib/api';
import { Tabs, TabsList, TabsTrigger } from '@/components/motion/tabs';
import { CopyButton } from '@/components/motion/copy-button';
import { DependencyFlowCanvas } from './dependency-flow-canvas';

interface DepNode {
  entity: string;
  dependencies: string[];
  callers?: string[];
  ioBoundaries?: string[];
  blastRadius?: BlastRadiusInfo;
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
  const [hotspots, setHotspots] = useState<HotspotsResponse | null>(null);
  const [viewMode, setViewMode] = useState<'graph' | 'tree'>('graph');
  const [showBlastRadius, setShowBlastRadius] = useState(false);
  const [showCodeDrawer, setShowCodeDrawer] = useState(true);

  const availableEntities = availableSymbols.map((s) => s.name);

  // Load indexed symbols & architecture hotspots dynamically from active repository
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
    getHotspots(activeRepoId)
      .then((res) => {
        if (isMounted) setHotspots(res);
      })
      .catch(() => {
        if (isMounted) setHotspots(null);
      });
    return () => {
      isMounted = false;
    };
  }, [activeRepoId]);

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
        ioBoundaries: data.found ? data.ioBoundaries ?? [] : [],
        blastRadius: data.found ? data.blastRadius : undefined,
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

  useEffect(() => {
    if (initialSymbol) {
      queueMicrotask(() => {
        void handleSearch(initialSymbol);
        onClearInitialSymbol?.();
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialSymbol]);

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
            <p className="text-neutral-600 dark:text-neutral-300 text-xs">
              Interactive AST graph & call relationship visualizer
            </p>
          </div>
        </div>

        {/* View toggle when graph/list nodes exist */}
        {result &&
          (result.dependencies.length > 0 ||
            (result.callers?.length ?? 0) > 0 ||
            (result.blastRadius?.nodes.length ?? 0) > 0) && (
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
              <label className="text-[11px] font-semibold uppercase tracking-wider text-neutral-600 dark:text-neutral-300 block mb-2">
                Entity Name
              </label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-600 dark:text-neutral-300" />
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
                <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-600 dark:text-neutral-300">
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
                <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-600 dark:text-neutral-300 mb-2">
                  Recent Searches
                </p>
                <div className="space-y-0.5">
                  {history.map((h) => (
                    <button
                      key={h}
                      onClick={() => handleSearch(h)}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-800/50 text-neutral-600 dark:text-neutral-300 hover:text-neutral-800 dark:hover:text-neutral-200 text-sm transition-colors text-left"
                    >
                      <Code2 className="w-3.5 h-3.5 text-neutral-600 dark:text-neutral-300" />
                      <span className="font-mono text-xs truncate">{h}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex gap-2.5 p-3 rounded-xl bg-orange-50 dark:bg-orange-500/5 border border-orange-100 dark:border-orange-500/15 mt-auto">
              <Info className="w-4 h-4 text-orange-500 dark:text-orange-400/60 flex-shrink-0 mt-0.5" />
              <p className="text-neutral-600 dark:text-neutral-300 text-xs leading-relaxed">
                Click any symbol or dependency node to interactively traverse your AST call graph and blast radius.
              </p>
            </div>
          </div>

          {/* Right panel — results & visual graph */}
          <div className="xl:col-span-2 px-6 py-6 flex flex-col">
            {!result && !isLoading && !error && (
              <div className="space-y-6">
                <div className="flex flex-col items-center justify-center gap-3 text-center py-6 px-4 rounded-2xl bg-neutral-50/70 dark:bg-neutral-900/30 border border-neutral-200/80 dark:border-neutral-800">
                  <div className="w-12 h-12 rounded-xl bg-orange-50 dark:bg-orange-500/10 border border-orange-200 dark:border-orange-500/20 flex items-center justify-center shadow-sm">
                    <Network className="w-6 h-6 text-orange-500 dark:text-orange-400" />
                  </div>
                  <div>
                    <p className="text-neutral-800 dark:text-neutral-200 text-sm font-semibold">
                      Architecture &amp; Blast-Radius Explorer
                    </p>
                    <p className="text-neutral-600 dark:text-neutral-300 text-xs mt-1 max-w-md">
                      Select any symbol or radar finding below to inspect verified cross-file edges, DB/I/O boundaries, and 3-hop blast radius.
                    </p>
                  </div>
                  {availableEntities.length > 0 ? (
                    <div className="flex flex-wrap justify-center gap-2 max-w-xl mt-1">
                      {availableSymbols.slice(0, 8).map((sym) => (
                        <button
                          key={`${sym.filePath}::${sym.name}`}
                          onClick={() => handleSearch(sym.name)}
                          className="px-3 py-1.5 rounded-lg bg-white dark:bg-neutral-800/80 hover:bg-orange-500/10 border border-neutral-200 dark:border-neutral-700 hover:border-orange-500/30 text-xs font-mono text-neutral-700 dark:text-neutral-300 transition-colors flex items-center gap-1.5"
                        >
                          <span>{sym.name}</span>
                          <span className="text-[10px] text-neutral-400">{sym.depCount}e</span>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-neutral-600 dark:text-neutral-300 mt-1">
                      Index a repository first to populate real AST symbols.
                    </p>
                  )}
                </div>

                {/* Codebase Health & Architecture Radar */}
                {hotspots &&
                  (hotspots.unprotectedHotspots.length > 0 ||
                    hotspots.godFunctions.length > 0 ||
                    hotspots.deadSymbols.length > 0) && (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      {/* Unprotected Critical Hotspots */}
                      <div className="p-4 rounded-xl border border-amber-200/80 dark:border-amber-500/20 bg-amber-50/40 dark:bg-amber-500/5 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-mono font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                            Unprotected Hotspots
                          </span>
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300">
                            0 tests
                          </span>
                        </div>
                        <p className="text-[11px] text-neutral-600 dark:text-neutral-300">
                          High fan-in symbols with no test callers.
                        </p>
                        <div className="space-y-1.5">
                          {hotspots.unprotectedHotspots.slice(0, 5).map((h) => (
                            <button
                              key={`${h.filePath}::${h.symbolName}`}
                              onClick={() => handleSearch(h.symbolName)}
                              className="w-full text-left px-2.5 py-1.5 rounded-lg bg-white dark:bg-neutral-900/80 border border-neutral-200/80 dark:border-neutral-800 hover:border-amber-500/40 transition-colors"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-mono font-semibold text-neutral-800 dark:text-neutral-200 truncate">
                                  {h.symbolName}
                                </span>
                                <span className="text-[10px] font-mono text-amber-600 dark:text-amber-400 shrink-0">
                                  {h.fanIn} callers
                                </span>
                              </div>
                              <p className="text-[10px] font-mono text-neutral-400 truncate mt-0.5">
                                {h.filePath}
                              </p>
                            </button>
                          ))}
                          {hotspots.unprotectedHotspots.length === 0 && (
                            <p className="text-xs text-neutral-400">None detected.</p>
                          )}
                        </div>
                      </div>

                      {/* High-Coupling God Functions */}
                      <div className="p-4 rounded-xl border border-orange-200/80 dark:border-orange-500/20 bg-orange-50/40 dark:bg-orange-500/5 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-mono font-semibold uppercase tracking-wider text-orange-700 dark:text-orange-400">
                            High-Coupling Targets
                          </span>
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-orange-500/15 text-orange-700 dark:text-orange-300">
                            Refactor
                          </span>
                        </div>
                        <p className="text-[11px] text-neutral-600 dark:text-neutral-300">
                          Large or heavily coupled functions (&ge;80L or &ge;6 calls).
                        </p>
                        <div className="space-y-1.5">
                          {hotspots.godFunctions.slice(0, 5).map((g) => (
                            <button
                              key={`${g.filePath}::${g.symbolName}`}
                              onClick={() => handleSearch(g.symbolName)}
                              className="w-full text-left px-2.5 py-1.5 rounded-lg bg-white dark:bg-neutral-900/80 border border-neutral-200/80 dark:border-neutral-800 hover:border-orange-500/40 transition-colors"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-mono font-semibold text-neutral-800 dark:text-neutral-200 truncate">
                                  {g.symbolName}
                                </span>
                                <span className="text-[10px] font-mono text-orange-600 dark:text-orange-400 shrink-0">
                                  {g.lines}L · {g.callCount}c
                                </span>
                              </div>
                              <p className="text-[10px] font-mono text-neutral-400 truncate mt-0.5">
                                {g.filePath}
                              </p>
                            </button>
                          ))}
                          {hotspots.godFunctions.length === 0 && (
                            <p className="text-xs text-neutral-400">None detected.</p>
                          )}
                        </div>
                      </div>

                      {/* Dead / Unreferenced Symbols */}
                      <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-neutral-900/40 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-mono font-semibold uppercase tracking-wider text-neutral-600 dark:text-neutral-300">
                            Dead Code Candidates
                          </span>
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-neutral-200/80 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-200">
                            0 callers
                          </span>
                        </div>
                        <p className="text-[11px] text-neutral-600 dark:text-neutral-300">
                          Non-entrypoint symbols with zero incoming calls.
                        </p>
                        <div className="space-y-1.5">
                          {hotspots.deadSymbols.slice(0, 5).map((d) => (
                            <button
                              key={`${d.filePath}::${d.symbolName}`}
                              onClick={() => handleSearch(d.symbolName)}
                              className="w-full text-left px-2.5 py-1.5 rounded-lg bg-white dark:bg-neutral-900/80 border border-neutral-200/80 dark:border-neutral-800 hover:border-neutral-400 transition-colors"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-mono font-semibold text-neutral-800 dark:text-neutral-200 truncate">
                                  {d.symbolName}
                                </span>
                                <span className="text-[10px] font-mono text-neutral-400 shrink-0">
                                  {d.lines}L
                                </span>
                              </div>
                              <p className="text-[10px] font-mono text-neutral-400 truncate mt-0.5">
                                {d.filePath}
                              </p>
                            </button>
                          ))}
                          {hotspots.deadSymbols.length === 0 && (
                            <p className="text-xs text-neutral-400">None detected.</p>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
              </div>
            )}

            {isLoading && (
              <div className="h-full min-h-[380px] flex flex-col items-center justify-center gap-3">
                <div className="w-10 h-10 rounded-full border-2 border-orange-200 dark:border-orange-500/30 border-t-orange-500 animate-spin" />
                <p className="text-neutral-600 dark:text-neutral-300 text-sm font-medium">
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
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-neutral-200 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-200 font-mono">
                          {result.matches[0].nodeType}
                        </span>
                      )}
                    </div>
                    <p className="text-neutral-600 dark:text-neutral-300 text-xs mt-0.5 truncate">
                      {result.matches && result.matches[0]
                        ? `${result.matches[0].repository} · ${result.matches[0].filePath}`
                        : result.found
                        ? `${result.dependencies.length} direct dependencies mapped`
                        : 'Not found in currently indexed repository'}
                    </p>
                  </div>
                  <div className="ml-auto flex items-center gap-2 flex-wrap shrink-0">
                    <CopyButton value={result.entity} className="h-7 px-2" />
                    {result.blastRadius && (
                      <div
                        className={`px-2.5 py-1 rounded-full border text-xs font-mono font-semibold ${
                          result.blastRadius.riskScore >= 65
                            ? 'bg-red-50 dark:bg-red-500/10 border-red-200 dark:border-red-500/30 text-red-600 dark:text-red-400'
                            : result.blastRadius.riskScore >= 30
                            ? 'bg-amber-50 dark:bg-amber-500/10 border-amber-200 dark:border-amber-500/30 text-amber-600 dark:text-amber-400'
                            : 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/30 text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        Risk {result.blastRadius.riskScore}/100
                      </div>
                    )}
                    <div className="px-3 py-1 rounded-full bg-orange-50 dark:bg-orange-500/10 border border-orange-100 dark:border-orange-500/20 text-orange-600 dark:text-orange-400 text-xs font-semibold">
                      {result.dependencies.length} deps
                    </div>
                  </div>
                </div>

                {/* I/O & Database Boundaries + Impacted Tests */}
                {((result.ioBoundaries && result.ioBoundaries.length > 0) ||
                  (result.blastRadius && result.blastRadius.impactedTests.length > 0)) && (
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    {result.ioBoundaries?.map((io) => (
                      <span
                        key={io}
                        className="px-2.5 py-1 rounded-md bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/20 text-amber-700 dark:text-amber-300 font-mono text-[11px]"
                      >
                        I/O: {io}
                      </span>
                    ))}
                    {result.blastRadius && (
                      <span
                        className={`px-2.5 py-1 rounded-md border font-mono text-[11px] ${
                          result.blastRadius.impactedTests.length > 0
                            ? 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                            : 'bg-red-50 dark:bg-red-500/10 border-red-200 dark:border-red-500/20 text-red-600 dark:text-red-400'
                        }`}
                      >
                        {result.blastRadius.impactedTests.length > 0
                          ? `${result.blastRadius.impactedTests.length} test file(s) in blast radius`
                          : '0 test files in blast radius'}
                      </span>
                    )}
                  </div>
                )}

                {/* Incoming Callers ("Who calls X") */}
                {result.callers && result.callers.length > 0 && (
                  <div className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-900/40 border border-neutral-200 dark:border-neutral-800 space-y-2">
                    <p className="text-[11px] font-mono font-semibold uppercase tracking-wider text-neutral-600 dark:text-neutral-300">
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
                ) : result.dependencies.length === 0 &&
                  (result.callers?.length ?? 0) === 0 &&
                  (result.blastRadius?.nodes.length ?? 0) === 0 ? (
                  <div className="flex items-center gap-3 px-4 py-4 rounded-xl bg-neutral-50 dark:bg-neutral-900/40 border border-neutral-100 dark:border-neutral-800/60 text-neutral-600 dark:text-neutral-300 text-sm">
                    <Info className="w-4 h-4 flex-shrink-0" />
                    No incoming callers, outgoing dependencies, or blast-radius edges found for this symbol.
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
                              {result.dependencies.map((dep, idx) => {
                                const targetSym = dep.split(' (')[0] ?? dep;
                                const isFileOnly = targetSym.includes('/') && !targetSym.includes(' ');
                                return (
                                  <button
                                    key={`m-dep-${dep}-${idx}`}
                                    type="button"
                                    disabled={isFileOnly}
                                    onClick={() => !isFileOnly && handleSearch(targetSym)}
                                    className="w-full text-left px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900/60 text-xs font-mono text-neutral-800 dark:text-neutral-200 break-words hover:border-orange-400 disabled:opacity-70 transition-colors"
                                  >
                                    {dep}
                                  </button>
                                );
                              })}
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
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] font-mono text-neutral-500">
                            {showBlastRadius
                              ? `3-Hop Downstream Blast Radius (${result.blastRadius?.nodes.length ?? 0} impacted nodes)`
                              : '1-Hop Verified Call Graph'}
                          </span>
                          {result.blastRadius && result.blastRadius.nodes.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setShowBlastRadius((v) => !v)}
                              className={`px-2.5 py-1 rounded-md text-[11px] font-mono font-medium border transition-colors ${
                                showBlastRadius
                                  ? 'bg-orange-500 text-white border-orange-500'
                                  : 'bg-white dark:bg-neutral-900 text-neutral-600 dark:text-neutral-300 border-neutral-200 dark:border-neutral-800 hover:border-orange-400'
                              }`}
                            >
                              {showBlastRadius ? 'Showing 3-Hop Blast Radius' : 'Show 3-Hop Blast Radius'}
                            </button>
                          )}
                        </div>
                        <DependencyFlowCanvas
                          rootEntity={result.entity}
                          callers={result.callers ?? []}
                          dependencies={result.dependencies}
                          blastRadius={result.blastRadius}
                          showBlastRadius={showBlastRadius}
                          onSelectSymbol={(sym) => handleSearch(sym)}
                        />
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-neutral-600 dark:text-neutral-300">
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
                            <p className="text-[11px] font-mono text-neutral-600 dark:text-neutral-300 truncate">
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
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-600 dark:text-neutral-300 mb-3">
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
                              <span className="text-neutral-600 dark:text-neutral-300 font-mono text-xs w-5 text-right">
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
                                  const targetSym = dep.split(' (')[0] ?? dep;
                                  if (!(targetSym.includes('/') && !targetSym.includes(' '))) {
                                    handleSearch(targetSym);
                                  }
                                }}
                                className="opacity-100 sm:opacity-0 sm:group-hover:opacity-100 text-neutral-600 dark:text-neutral-300 hover:text-orange-500 dark:hover:text-orange-400 text-xs transition-all px-2 py-0.5 rounded-md hover:bg-orange-50 dark:hover:bg-orange-500/10 shrink-0 flex items-center gap-1"
                              >
                                Explore
                                <ArrowRight className="w-3 h-3" />
                              </button>
                              {expanded ? (
                                <ChevronDown className="w-4 h-4 text-neutral-600 dark:text-neutral-300 flex-shrink-0" />
                              ) : (
                                <ChevronRight className="w-4 h-4 text-neutral-600 dark:text-neutral-300 flex-shrink-0" />
                              )}
                            </button>
                            {expanded && (
                              <div className="px-4 py-3 bg-neutral-50 dark:bg-neutral-800/20 border-t border-neutral-100 dark:border-neutral-800/40 animate-fade-in flex items-center justify-between">
                                <p className="text-neutral-600 dark:text-neutral-300 text-xs">
                                  Direct AST dependency of{' '}
                                  <code className="font-mono text-neutral-700 dark:text-neutral-200">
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
