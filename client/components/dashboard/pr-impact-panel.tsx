'use client';

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  Loader2,
  ExternalLink,
  ArrowRight,
  ArrowLeft,
  GitPullRequest,
  ShieldCheck,
  AlertTriangle,
  FolderGit2,
  Flame,
  Boxes,
  Ghost,
  Link2,
  Check,
  ChevronDown,
} from 'lucide-react';
import {
  listReviews,
  getReview,
  getJob,
  getHotspots,
  triggerReview,
  type ApiRepo,
  type HotspotsResponse,
  type ReviewBlastItem,
  type ReviewListItem,
  type ReviewDetail,
} from '@/lib/api';

interface PRImpactPanelProps {
  activeRepo?: ApiRepo;
  repos: ApiRepo[];
  userFirstName?: string;
  onNavigateRepos: () => void;
}

type RadarTab = 'hotspots' | 'god' | 'dead';
type SeverityFilter = 'all' | 'high' | 'medium' | 'low';

const severityOrder: Record<string, number> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
};

const severityPill: Record<string, string> = {
  critical: 'bg-[#FDECE8] text-[#B82914] border-[#B82914]/30',
  high: 'bg-[#FDECE8] text-[#B82914] border-[#B82914]/30',
  medium: 'bg-[#FEF3DC] text-[#9A4A06] border-[#B45309]/35',
  low: 'bg-[#E6E2D8] text-[#5B5A56] border-[#232323]/18',
};

function riskLabel(score: number): { label: string; cls: string; badge: string; darkBadge: string } {
  if (score >= 65) {
    return {
      label: 'High',
      cls: 'text-[#B82914]',
      badge: 'bg-[#FDECE8] text-[#B82914] border-[#B82914]/30',
      darkBadge: 'bg-[#D94826]/20 text-[#FF8A70] border-[#FF6B4A]/40',
    };
  }
  if (score >= 30) {
    return {
      label: 'Moderate',
      cls: 'text-[#9A4A06]',
      badge: 'bg-[#FEF3DC] text-[#9A4A06] border-[#B45309]/35',
      darkBadge: 'bg-[#FF9100]/15 text-[#FFB84D] border-[#FF9100]/40',
    };
  }
  return {
    label: 'Low',
    cls: 'text-[#1F6340]',
    badge: 'bg-[#E6F5EC] text-[#1F6340] border-[#1F6340]/30',
    darkBadge: 'bg-[#4ADE80]/15 text-[#4ADE80] border-[#4ADE80]/35',
  };
}

function isTestPath(filePath: string): boolean {
  return /(\.test\.|\.spec\.|__tests__|\/tests?\/)/i.test(filePath);
}

function buildGithubBlobUrl(
  owner: string,
  repo: string,
  ref: string | null | undefined,
  filePath: string,
  line?: number | null,
): string {
  const safeRef = ref || 'HEAD';
  const anchor = line && line > 0 ? `#L${line}` : '';
  return `https://github.com/${owner}/${repo}/blob/${encodeURIComponent(safeRef)}/${filePath}${anchor}`;
}

function timeAgo(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return 'just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}

function getGreetingForHour(hour: number): string {
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function PRImpactPanel({
  activeRepo,
  repos,
  userFirstName,
  onNavigateRepos,
}: PRImpactPanelProps) {
  const activeRepoId = activeRepo?.id;
  const scopeKey = activeRepoId ?? '__all__';

  const [reviews, setReviews] = useState<ReviewListItem[]>([]);
  const [loadedScope, setLoadedScope] = useState<string | null>(null);
  const [manualLoading, setManualLoading] = useState(false);
  const loading = manualLoading || loadedScope !== scopeKey;
  const [error, setError] = useState<string | null>(null);

  const [hotspotsState, setHotspotsState] = useState<{
    repoId: string;
    data: HotspotsResponse | null;
  }>({ repoId: '', data: null });
  const [radarTab, setRadarTab] = useState<RadarTab>('hotspots');

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detailState, setDetailState] = useState<{
    id: string;
    data: ReviewDetail | null;
  }>({ id: '', data: null });
  const detail = selectedId && detailState.id === selectedId ? detailState.data : null;
  const detailLoading = Boolean(selectedId) && detailState.id !== selectedId;
  const [showTransitive, setShowTransitive] = useState(false);
  const [severityFilter, setSeverityFilter] = useState<SeverityFilter>('all');
  const [copiedLink, setCopiedLink] = useState(false);
  const prInputRef = useRef<HTMLInputElement>(null);
  const initialPrSyncedRef = useRef(false);

  const selectReview = useCallback((nextId: string | null) => {
    setSelectedId(nextId);
    setShowTransitive(false);
    setSeverityFilter('all');
  }, []);

  const [prNumber, setPrNumber] = useState('');
  const [runningJob, setRunningJob] = useState<{ jobId: string; prNumber: number } | null>(null);
  const [runError, setRunError] = useState<string | null>(null);

  const [greeting, setGreeting] = useState('Welcome back');
  const [todayLabel, setTodayLabel] = useState('');
  const [nowMs, setNowMs] = useState(0);

  useEffect(() => {
    queueMicrotask(() => {
      const now = new Date();
      setNowMs(now.getTime());
      setGreeting(getGreetingForHour(now.getHours()));
      setTodayLabel(
        now.toLocaleDateString('en-US', {
          weekday: 'short',
          month: 'short',
          day: 'numeric',
        }),
      );
    });
  }, []);

  const targetRepo = activeRepo ?? repos[0];
  const targetRepoId = targetRepo?.id ?? '';
  const hotspots =
    targetRepoId && hotspotsState.repoId === targetRepoId ? hotspotsState.data : null;
  const hotspotsLoading = Boolean(targetRepoId) && hotspotsState.repoId !== targetRepoId;

  const loadReviews = useCallback(async () => {
    setManualLoading(true);
    setError(null);
    try {
      const data = await listReviews(activeRepoId);
      setReviews(data);
      setSelectedId((prev) => {
        if (!initialPrSyncedRef.current) {
          initialPrSyncedRef.current = true;
          const requestedPr =
            typeof window !== 'undefined'
              ? new URLSearchParams(window.location.search).get('pr')
              : null;
          if (requestedPr && data.some((r) => r.id === requestedPr)) {
            return requestedPr;
          }
        }
        return prev && data.some((r) => r.id === prev) ? prev : null;
      });
    } catch (err) {
      setError(
        err instanceof TypeError
          ? 'Could not reach the server. Please try again.'
          : err instanceof Error
          ? err.message
          : 'Failed to load reviews.',
      );
    } finally {
      setLoadedScope(scopeKey);
      setManualLoading(false);
    }
  }, [activeRepoId, scopeKey]);

  useEffect(() => {
    let mounted = true;
    listReviews(activeRepoId)
      .then((data) => {
        if (!mounted) return;
        setError(null);
        setReviews(data);
        setSelectedId((prev) => {
          if (!initialPrSyncedRef.current) {
            initialPrSyncedRef.current = true;
            const requestedPr =
              typeof window !== 'undefined'
                ? new URLSearchParams(window.location.search).get('pr')
                : null;
            if (requestedPr && data.some((r) => r.id === requestedPr)) {
              return requestedPr;
            }
          }
          return prev && data.some((r) => r.id === prev) ? prev : null;
        });
      })
      .catch((err) => {
        if (!mounted) return;
        setError(
          err instanceof TypeError
            ? 'Could not reach the server. Please try again.'
            : err instanceof Error
            ? err.message
            : 'Failed to load reviews.',
        );
      })
      .finally(() => {
        if (mounted) setLoadedScope(scopeKey);
      });
    return () => {
      mounted = false;
    };
  }, [activeRepoId, scopeKey]);

  useEffect(() => {
    if (!targetRepoId) return;
    let mounted = true;
    getHotspots(targetRepoId)
      .then((res) => {
        if (mounted) setHotspotsState({ repoId: targetRepoId, data: res });
      })
      .catch(() => {
        if (mounted) setHotspotsState({ repoId: targetRepoId, data: null });
      });
    return () => {
      mounted = false;
    };
  }, [targetRepoId]);

  useEffect(() => {
    if (typeof window !== 'undefined' && initialPrSyncedRef.current) {
      const url = new URL(window.location.href);
      if (selectedId) {
        url.searchParams.set('pr', selectedId);
      } else {
        url.searchParams.delete('pr');
      }
      const next = `${url.pathname}${url.search}${url.hash}`;
      if (next !== `${window.location.pathname}${window.location.search}${window.location.hash}`) {
        window.history.replaceState(null, '', next);
      }
    }

    if (!selectedId) return;
    let mounted = true;
    const requestedId = selectedId;
    getReview(requestedId)
      .then((res) => {
        if (mounted) setDetailState({ id: requestedId, data: res });
      })
      .catch(() => {
        if (mounted) setDetailState({ id: requestedId, data: null });
      });
    return () => {
      mounted = false;
    };
  }, [selectedId]);

  const handleRunReview = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(prNumber);
    if (!targetRepo || !Number.isInteger(num) || num <= 0 || runningJob) return;

    setRunError(null);
    try {
      const res = await triggerReview(targetRepo.owner, targetRepo.name, num);
      setRunningJob({ jobId: res.jobId, prNumber: num });
    } catch (err) {
      setRunError(err instanceof Error ? err.message : 'Failed to queue review.');
    }
  };

  useEffect(() => {
    if (!runningJob) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const poll = async () => {
      try {
        const job = await getJob('review', runningJob.jobId);
        if (cancelled) return;
        if (job.state === 'completed') {
          setPrNumber('');
          setRunningJob(null);
          void loadReviews();
          return;
        }
        if (job.state === 'failed') {
          setRunError(job.failedReason ?? 'Review failed.');
          setRunningJob(null);
          return;
        }
      } catch {
        // transient poll error
      }
      if (!cancelled) {
        timer = setTimeout(poll, 4000);
      }
    };

    timer = setTimeout(poll, 4000);
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [runningJob, loadReviews]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        if (e.key === 'Escape') {
          target.blur();
        }
        return;
      }

      if (e.key === '/') {
        if (prInputRef.current) {
          e.preventDefault();
          prInputRef.current.focus();
        }
      } else if (e.key === 'Escape') {
        selectReview(null);
      } else if (e.key === 'j' && reviews.length > 0) {
        e.preventDefault();
        setShowTransitive(false);
        setSeverityFilter('all');
        setSelectedId((prev) => {
          if (!prev) return reviews[0]!.id;
          const idx = reviews.findIndex((r) => r.id === prev);
          return reviews[(idx + 1) % reviews.length]!.id;
        });
      } else if (e.key === 'k' && reviews.length > 0) {
        e.preventDefault();
        setShowTransitive(false);
        setSeverityFilter('all');
        setSelectedId((prev) => {
          if (!prev) return reviews[reviews.length - 1]!.id;
          const idx = reviews.findIndex((r) => r.id === prev);
          return reviews[(idx - 1 + reviews.length) % reviews.length]!.id;
        });
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [reviews, selectReview]);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  const { attentionReviews, weeklyReviews, avgRisk, riskyCount } = useMemo(() => {
    const weekAgo = nowMs > 0 ? nowMs - 7 * 24 * 60 * 60 * 1000 : 0;
    const weekly =
      nowMs > 0 ? reviews.filter((r) => new Date(r.createdAt).getTime() >= weekAgo) : [];
    const attention = reviews.filter(
      (r) =>
        r.status === 'failed' ||
        (typeof r.riskScore === 'number' && r.riskScore >= 50) ||
        (r._count?.issues ?? 0) > 0,
    );
    const scored = weekly.filter((r) => typeof r.riskScore === 'number');
    const avg =
      scored.length > 0
        ? Math.round(scored.reduce((sum, r) => sum + (r.riskScore ?? 0), 0) / scored.length)
        : 0;
    const risky = weekly.filter((r) => typeof r.riskScore === 'number' && r.riskScore >= 50).length;
    return {
      attentionReviews: attention,
      weeklyReviews: weekly,
      avgRisk: avg,
      riskyCount: risky,
    };
  }, [reviews, nowMs]);

  const blastItems: ReviewBlastItem[] = Array.isArray(detail?.blastRadius)
    ? detail.blastRadius
    : [];
  const directItems = blastItems.filter((b) => b.hopDepth <= 1);
  const transitiveItems = blastItems.filter((b) => b.hopDepth >= 2);
  const visibleBlastItems = showTransitive
    ? blastItems
    : directItems.length > 0
    ? directItems
    : blastItems;
  const changedSymbols = Array.isArray(detail?.changedSymbols) ? detail.changedSymbols : [];
  const sortedIssues = detail
    ? [...detail.issues].sort(
        (a, b) => (severityOrder[a.severity] ?? 9) - (severityOrder[b.severity] ?? 9),
      )
    : [];
  const highIssueCount = sortedIssues.filter(
    (i) => i.severity === 'critical' || i.severity === 'high',
  ).length;
  const mediumIssueCount = sortedIssues.filter((i) => i.severity === 'medium').length;
  const lowIssueCount = sortedIssues.filter((i) => i.severity === 'low').length;
  const filteredIssues =
    severityFilter === 'all'
      ? sortedIssues
      : severityFilter === 'high'
      ? sortedIssues.filter((i) => i.severity === 'critical' || i.severity === 'high')
      : sortedIssues.filter((i) => i.severity === severityFilter);

  const criticalCount = sortedIssues.filter((i) => i.severity === 'critical').length;
  const highCount = sortedIssues.filter((i) => i.severity === 'high').length;
  const highestSeverityNote =
    criticalCount > 0
      ? `${criticalCount} critical finding${criticalCount === 1 ? '' : 's'}`
      : highCount > 0
      ? `${highCount} high finding${highCount === 1 ? '' : 's'}`
      : sortedIssues.length > 0
      ? `${sortedIssues.length} finding${sortedIssues.length === 1 ? '' : 's'}`
      : null;

  const testHitCount = blastItems.filter((b) => isTestPath(b.filePath)).length;
  const verdictLine =
    blastItems.length === 0
      ? highestSeverityNote
        ? `No downstream callers affected · ${highestSeverityNote}`
        : 'No downstream callers affected'
      : `${blastItems.length} caller${blastItems.length === 1 ? '' : 's'} affected, ${
          testHitCount === 0
            ? 'no tests changed'
            : `${testHitCount} test file${testHitCount === 1 ? '' : 's'} in blast radius`
        }${highestSeverityNote ? ` · ${highestSeverityNote}` : ''}`;

  const owner = detail?.repository?.owner ?? targetRepo?.owner ?? '';
  const repoName = detail?.repository?.name ?? targetRepo?.name ?? '';
  const sha = detail?.headSha ?? detail?.repository?.lastIndexedSha ?? targetRepo?.lastIndexedSha;
  const rawRisk = typeof detail?.riskScore === 'number' ? riskLabel(detail.riskScore) : null;
  const risk =
    rawRisk && typeof detail?.riskScore === 'number'
      ? criticalCount > 0 && detail.riskScore < 65
        ? { ...riskLabel(65), label: `${criticalCount} critical` }
        : highCount > 0 && detail.riskScore < 30
        ? { ...riskLabel(40), label: `${highCount} high` }
        : rawRisk
      : null;

  const summaryLine =
    reviews.length === 0
      ? 'Run a pull request check or inspect live AST hotspots across your indexed codebase.'
      : attentionReviews.length > 0
      ? `${attentionReviews.length} PR${attentionReviews.length === 1 ? '' : 's'} need${
          attentionReviews.length === 1 ? 's' : ''
        } a look today.`
      : 'All clear today — no risky PRs or rule violations waiting.';

  const unprotectedList = hotspots?.unprotectedHotspots ?? [];
  const godList = hotspots?.godFunctions ?? [];
  const deadList = hotspots?.deadSymbols ?? [];

  return (
    <div className="flex-1 flex flex-col md:flex-row overflow-hidden bg-[#F1EEE7] text-[#232323]">
      {/* Left: Dark architectural PR list rail (hidden on mobile when a PR detail view is open) */}
      <aside
        className={`${
          selectedId ? 'hidden md:flex' : 'flex'
        } w-full md:w-64 lg:w-72 border-b md:border-b-0 md:border-r border-black/20 bg-[#191919] text-[#DEDEDE] flex-col shrink-0`}
      >
        <div className="px-4 py-3 flex items-center justify-between border-b border-white/[0.08]">
          <button
            type="button"
            onClick={() => selectReview(null)}
            className="ca-focus rounded-[3px] px-1 -ml-1 text-[11px] font-mono uppercase tracking-[0.06em] text-[#B5B3AC] hover:text-white transition-colors cursor-pointer"
          >
            {selectedId ? '← Overview' : 'PR list'}
          </button>
          <span className="rounded-[3px] border border-white/[0.12] bg-[#232323] px-1.5 py-0.5 text-[10px] font-mono text-[#DEDEDE] tabular-nums">
            {reviews.length}
          </span>
        </div>

        <div className="flex-1 overflow-y-auto scrollbar-hide divide-y divide-white/[0.06]">
          {loading ? (
            <div className="p-4 flex items-center gap-2 text-xs font-mono text-[#9E9C95]">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Loading…
            </div>
          ) : error ? (
            <p role="alert" className="p-4 text-xs font-mono text-[#FF8A70]">
              {error}
            </p>
          ) : reviews.length === 0 ? (
            <div className="p-5 space-y-3 text-xs text-[#9E9C95]">
              <div className="flex size-9 items-center justify-center rounded-[4px] border border-white/[0.1] bg-[#232323]">
                <GitPullRequest className="w-4 h-4 text-[#DEDEDE]" />
              </div>
              <p className="leading-relaxed">No PR reviews yet. Trigger one below or open a pull request on GitHub.</p>
              {repos.length === 0 && (
                <button
                  type="button"
                  onClick={onNavigateRepos}
                  className="font-mono text-[11px] uppercase tracking-[0.05em] text-[#F1EEE7] hover:text-[#FF9100] transition-colors cursor-pointer"
                >
                  Add a repository →
                </button>
              )}
            </div>
          ) : (
            reviews.map((rev) => {
              const selected = rev.id === selectedId;
              const issueCount = rev._count?.issues ?? 0;
              const summary =
                rev.status === 'failed'
                  ? 'failed'
                  : rev.status === 'pending'
                  ? 'running'
                  : issueCount === 0
                  ? rev.llmSkipped
                    ? 'AI skipped'
                    : 'clean'
                  : rev.llmSkipped
                  ? `${issueCount} issue${issueCount === 1 ? '' : 's'} · no AI`
                  : `${issueCount} issue${issueCount === 1 ? '' : 's'}`;

              return (
                <button
                  key={rev.id}
                  type="button"
                  onClick={() => selectReview(rev.id)}
                  className={`ca-focus w-full min-h-[44px] flex items-center justify-between gap-2 px-4 py-3 text-left text-sm transition-colors cursor-pointer ${
                    selected
                      ? 'bg-[#2A2A2A] text-white font-medium shadow-[inset_2px_0_0_0_#FF9100]'
                      : 'text-[#B5B3AC] hover:bg-white/[0.04] hover:text-[#F1EEE7]'
                  }`}
                >
                  <span className="flex items-center gap-2 font-mono text-xs tabular-nums">
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                        selected
                          ? 'bg-[#FF9100]'
                          : rev.status === 'failed'
                          ? 'bg-[#FF6B4A]'
                          : typeof rev.riskScore === 'number' && rev.riskScore >= 65
                          ? 'bg-[#FF6B4A]'
                          : typeof rev.riskScore === 'number' && rev.riskScore >= 30
                          ? 'bg-[#FFB84D]'
                          : 'bg-[#4ADE80]/80'
                      }`}
                    />
                    #{rev.prNumber}
                  </span>
                  <span
                    className={`text-[11px] font-mono ${
                      rev.status === 'failed'
                        ? 'text-[#FF8A70]'
                        : rev.llmSkipped
                        ? 'text-[#FFB84D]'
                        : issueCount === 0 && rev.status === 'completed'
                        ? 'text-[#4ADE80]'
                        : 'text-[#9E9C95]'
                    }`}
                  >
                    {summary}
                  </span>
                </button>
              );
            })
          )}
        </div>

        {/* Bottom inline review trigger */}
        {targetRepo && (
          <div className="p-3 border-t border-white/[0.1] space-y-1.5 shrink-0 bg-[#141414]">
            <form onSubmit={handleRunReview} className="flex items-center gap-2">
              <input
                ref={prInputRef}
                type="number"
                min={1}
                value={prNumber}
                onChange={(e) => setPrNumber(e.target.value)}
                placeholder="PR #"
                aria-label="Pull request number"
                className="ca-focus flex-1 min-w-0 h-9 sm:h-8 px-2.5 text-xs font-mono rounded-[4px] bg-[#232323] border border-white/[0.14] text-[#F1EEE7] placeholder:text-[#8E8C84]"
              />
              <button
                type="submit"
                disabled={!prNumber || Boolean(runningJob)}
                className="ca-focus h-9 sm:h-8 px-3 rounded-[4px] bg-[#F1EEE7] text-[#191919] hover:bg-white disabled:opacity-45 font-mono text-[11px] uppercase tracking-[0.05em] font-medium shrink-0 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                {runningJob && <Loader2 className="w-3 h-3 animate-spin" />}
                Review
              </button>
            </form>
            {runningJob && (
              <p
                role="status"
                aria-live="polite"
                className="text-[11px] font-mono text-[#FFB84D]"
              >
                Reviewing PR #{runningJob.prNumber}…
              </p>
            )}
            {runError && (
              <p role="alert" className="text-[11px] text-[#FF8A70] truncate" title={runError}>
                {runError}
              </p>
            )}
          </div>
        )}

        {/* Keyboard navigation hint (desktop) */}
        <div className="hidden md:flex items-center justify-between px-3 py-1.5 border-t border-white/[0.08] text-[10px] font-mono uppercase tracking-[0.04em] text-[#8E8C84]">
          <span>j/k nav</span>
          <span>/ PR #</span>
          <span>esc home</span>
        </div>
      </aside>

      {/* Right: Warm Archival Paper Workspace OR Dark Verdict + Paper Tables */}
      <section className="relative flex-1 overflow-y-auto scrollbar-hide bg-[#F1EEE7] text-[#232323]">
        <div className="relative z-10 p-5 sm:p-8 lg:p-10">
          {!selectedId ? (
            <div className="max-w-6xl mx-auto space-y-6 animate-fade-in">
              {/* Header Row */}
              <header className="space-y-1.5 pb-5 border-b border-[#232323]/[0.14]">
                <p className="text-[11px] font-mono uppercase tracking-[0.08em] text-[#5B5A56]">
                  {todayLabel}
                  {targetRepo ? ` · ${targetRepo.owner}/${targetRepo.name}` : ''}
                </p>
                <h1 className="font-sans text-3xl sm:text-4xl lg:text-[42px] font-medium tracking-[-0.03em] leading-[1.05] text-[#232323]">
                  {greeting}
                  {userFirstName ? `, ${userFirstName}` : ''}
                </h1>
                <p className="text-sm text-[#5B5A56] max-w-xl">{summaryLine}</p>
              </header>

              {/* 3-Column KPI Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="bg-[#F7F5F0] border border-[#232323]/[0.14] rounded-[5px] p-5 flex flex-col justify-between gap-4 transition-colors hover:border-[#232323]/30">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-mono uppercase tracking-[0.08em] text-[#5B5A56]">
                      Needs attention
                    </span>
                    {attentionReviews.length > 0 ? (
                      <AlertTriangle className="w-4 h-4 text-[#B45309]" />
                    ) : (
                      <ShieldCheck className="w-4 h-4 text-[#1F6340]" />
                    )}
                  </div>
                  {attentionReviews.length > 0 ? (
                    <div className="space-y-1.5">
                      <p className="text-4xl font-medium tracking-[-0.04em] font-sans tabular-nums text-[#232323]">
                        {attentionReviews.length}
                      </p>
                      <button
                        type="button"
                        onClick={() => selectReview(attentionReviews[0]!.id)}
                        className="inline-flex items-center gap-1 font-mono text-[11px] uppercase tracking-[0.05em] font-medium text-[#9A4A06] hover:underline cursor-pointer"
                      >
                        Open PR #{attentionReviews[0]!.prNumber}
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-1">
                      <p className="text-4xl font-medium tracking-[-0.04em] font-sans tabular-nums text-[#232323]">0</p>
                      <p className="text-xs font-mono text-[#1F6340]">Nothing flagged</p>
                    </div>
                  )}
                </div>

                <div className="bg-[#F7F5F0] border border-[#232323]/[0.14] rounded-[5px] p-5 flex flex-col justify-between gap-4 transition-colors hover:border-[#232323]/30">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-mono uppercase tracking-[0.08em] text-[#5B5A56]">
                      Reviews (7d)
                    </span>
                    <GitPullRequest className="w-4 h-4 text-[#5B5A56]" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-4xl font-medium tracking-[-0.04em] font-sans tabular-nums text-[#232323]">
                      {weeklyReviews.length}{' '}
                      <span className="text-xs font-mono font-normal text-[#5B5A56]">
                        PR{weeklyReviews.length === 1 ? '' : 's'}
                      </span>
                    </p>
                    <p className="text-xs font-mono text-[#5B5A56]">
                      {weeklyReviews.length > 0
                        ? `${riskyCount} risky · avg risk ${avgRisk}`
                        : 'No reviews in past 7d'}
                    </p>
                  </div>
                </div>

                <div className="bg-[#F7F5F0] border border-[#232323]/[0.14] rounded-[5px] p-5 flex flex-col justify-between gap-4 transition-colors hover:border-[#232323]/30">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-mono uppercase tracking-[0.08em] text-[#5B5A56]">
                      Indexed codebase
                    </span>
                    <FolderGit2 className="w-4 h-4 text-[#1D4E89]" />
                  </div>
                  {targetRepo ? (
                    <div className="space-y-1">
                      <p className="text-4xl font-medium tracking-[-0.04em] font-sans tabular-nums text-[#232323]">
                        {targetRepo.fileCount}{' '}
                        <span className="text-xs font-mono font-normal text-[#5B5A56]">files</span>
                      </p>
                      <p className="text-xs font-mono text-[#5B5A56]">
                        {targetRepo.chunkCount} indexed symbols
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      <p className="text-sm font-medium text-[#232323]">No repo connected</p>
                      <button
                        type="button"
                        onClick={onNavigateRepos}
                        className="font-mono text-[11px] uppercase tracking-[0.05em] font-medium text-[#1D4E89] hover:underline cursor-pointer"
                      >
                        Add repository →
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Main Intelligence Bento */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
                {/* Left: Architecture Radar */}
                <div
                  className={`${
                    reviews.length > 0 ? 'lg:col-span-7' : 'lg:col-span-12'
                  } bg-[#F7F5F0] border border-[#232323]/[0.14] rounded-[5px] p-5 sm:p-6 flex flex-col`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#232323]/[0.12]">
                    <div>
                      <h2 className="text-sm font-medium text-[#232323]">Architecture Radar</h2>
                      <p className="text-xs text-[#5B5A56] mt-0.5">
                        Live static signals from your indexed PostgreSQL graph
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <div
                        role="tablist"
                        aria-label="Architecture radar categories"
                        className="flex items-center gap-1 rounded-[4px] border border-[#232323]/[0.14] bg-[#E6E2D8] p-1"
                      >
                        {[
                          { id: 'hotspots' as RadarTab, label: 'Hotspots', count: unprotectedList.length, icon: Flame },
                          { id: 'god' as RadarTab, label: 'God funcs', count: godList.length, icon: Boxes },
                          { id: 'dead' as RadarTab, label: 'Dead', count: deadList.length, icon: Ghost },
                        ].map((tab) => {
                          const Icon = tab.icon;
                          const active = radarTab === tab.id;
                          return (
                            <button
                              key={tab.id}
                              role="tab"
                              aria-selected={active}
                              type="button"
                              onClick={() => setRadarTab(tab.id)}
                              className={`ca-focus inline-flex items-center gap-1.5 rounded-[3px] px-2.5 py-1 font-mono text-[11px] transition-colors cursor-pointer ${
                                active
                                  ? 'bg-[#191919] text-[#F1EEE7]'
                                  : 'text-[#5B5A56] hover:text-[#232323]'
                              }`}
                            >
                              <Icon className="w-3 h-3" />
                              <span>{tab.label}</span>
                              <span className="text-[10px] tabular-nums">{tab.count}</span>
                            </button>
                          );
                        })}
                      </div>

                      {reviews.length === 0 && (
                        <button
                          type="button"
                          onClick={onNavigateRepos}
                          className="font-mono text-[11px] uppercase tracking-[0.05em] text-[#5B5A56] hover:text-[#232323] transition-colors cursor-pointer"
                        >
                          Manage repositories →
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex-1 pt-4">
                    {!targetRepo ? (
                      <div className="py-12 text-center space-y-3">
                        <p className="text-sm text-[#5B5A56]">
                          Connect a repository to inspect unprotected hotspots and high-coupling functions.
                        </p>
                        <button
                          type="button"
                          onClick={onNavigateRepos}
                          className="ca-focus h-9 px-4 rounded-[4px] bg-[#191919] text-[#F1EEE7] hover:bg-[#2B2B2B] font-mono text-[11px] uppercase tracking-[0.05em] cursor-pointer"
                        >
                          Connect repository
                        </button>
                      </div>
                    ) : hotspotsLoading ? (
                      <div className="space-y-3 py-2">
                        {[0, 1, 2, 3].map((i) => (
                          <div
                            key={i}
                            className="h-12 rounded-[4px] border border-[#232323]/[0.08] bg-[#ECE8DF] animate-pulse"
                          />
                        ))}
                      </div>
                    ) : radarTab === 'hotspots' ? (
                      unprotectedList.length === 0 ? (
                        <div className="py-12 text-center space-y-1.5">
                          <ShieldCheck className="w-5 h-5 text-[#1F6340] mx-auto" />
                          <p className="text-sm font-medium text-[#232323]">No unprotected hotspots detected</p>
                          <p className="text-xs text-[#5B5A56]">
                            High fan-in symbols either have test callers or low coupling.
                          </p>
                        </div>
                      ) : (
                        <div className="divide-y divide-[#232323]/[0.1]">
                          {unprotectedList.slice(0, 6).map((item, idx) => (
                            <div
                              key={`${item.filePath}-${item.symbolName}-${idx}`}
                              className="py-3 flex items-center justify-between gap-3"
                            >
                              <div className="min-w-0 space-y-0.5">
                                <p className="font-mono text-xs sm:text-[13px] font-medium text-[#232323] truncate">
                                  {item.symbolName}
                                </p>
                                <p className="font-mono text-[11px] text-[#1D4E89] truncate">
                                  {item.filePath}
                                </p>
                              </div>
                              <div className="flex items-center gap-2 shrink-0 font-mono text-[11px]">
                                <span className="rounded-[3px] border border-[#B45309]/35 bg-[#FEF3DC] px-2 py-0.5 text-[#9A4A06]">
                                  {item.fanIn} callers
                                </span>
                                <span className="rounded-[3px] border border-[#B82914]/30 bg-[#FDECE8] px-2 py-0.5 text-[#B82914]">
                                  {item.testCallers} tests
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      )
                    ) : radarTab === 'god' ? (
                      godList.length === 0 ? (
                        <div className="py-12 text-center space-y-1.5">
                          <p className="text-sm font-medium text-[#232323]">No oversized functions found</p>
                          <p className="text-xs text-[#5B5A56]">
                            Functions stay well within complexity and length thresholds.
                          </p>
                        </div>
                      ) : (
                        <div className="divide-y divide-[#232323]/[0.1]">
                          {godList.slice(0, 6).map((item, idx) => (
                            <div
                              key={`${item.filePath}-${item.symbolName}-${idx}`}
                              className="py-3 flex items-center justify-between gap-3"
                            >
                              <div className="min-w-0 space-y-0.5">
                                <p className="font-mono text-xs sm:text-[13px] font-medium text-[#232323] truncate">
                                  {item.symbolName}
                                </p>
                                <p className="font-mono text-[11px] text-[#1D4E89] truncate">
                                  {item.filePath}
                                </p>
                              </div>
                              <div className="flex items-center gap-2 shrink-0 font-mono text-[11px]">
                                <span className="rounded-[3px] border border-[#232323]/18 bg-[#ECE8DF] px-2 py-0.5 text-[#232323]">
                                  {item.lines} lines
                                </span>
                                <span className="rounded-[3px] border border-[#B45309]/35 bg-[#FEF3DC] px-2 py-0.5 text-[#9A4A06]">
                                  {item.callCount} calls
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      )
                    ) : deadList.length === 0 ? (
                      <div className="py-12 text-center space-y-1.5">
                        <p className="text-sm font-medium text-[#232323]">No unreferenced symbols found</p>
                        <p className="text-xs text-[#5B5A56]">
                          All indexed non-entrypoint symbols appear referenced.
                        </p>
                      </div>
                    ) : (
                      <div className="divide-y divide-[#232323]/[0.1]">
                        {deadList.slice(0, 6).map((item, idx) => (
                          <div
                            key={`${item.filePath}-${item.symbolName}-${idx}`}
                            className="py-3 flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0 space-y-0.5">
                              <p className="font-mono text-xs sm:text-[13px] font-medium text-[#232323] truncate">
                                {item.symbolName}
                              </p>
                              <p className="font-mono text-[11px] text-[#1D4E89] truncate">
                                {item.filePath}
                              </p>
                            </div>
                            <span className="shrink-0 rounded-[3px] border border-[#232323]/18 bg-[#ECE8DF] px-2 py-0.5 font-mono text-[11px] text-[#5B5A56]">
                              {item.lines} lines
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Right: Recent Activity */}
                {reviews.length > 0 && (
                  <div className="lg:col-span-5 flex flex-col gap-5">
                    <div className="bg-[#F7F5F0] border border-[#232323]/[0.14] rounded-[5px] p-5 space-y-3 flex-1">
                      <div className="flex items-center justify-between pb-3 border-b border-[#232323]/[0.1]">
                        <h2 className="text-sm font-medium text-[#232323]">Recent Activity</h2>
                        <span className="text-[11px] font-mono text-[#5B5A56]">
                          Last {Math.min(reviews.length, 6)}
                        </span>
                      </div>
                      <div className="divide-y divide-[#232323]/[0.08]">
                        {reviews.slice(0, 6).map((rev) => {
                          const issueCount = rev._count?.issues ?? 0;
                          const r = typeof rev.riskScore === 'number' ? riskLabel(rev.riskScore) : null;
                          return (
                            <button
                              key={rev.id}
                              type="button"
                              onClick={() => selectReview(rev.id)}
                              className="w-full py-2.5 flex items-center justify-between gap-3 text-left hover:bg-[#ECE8DF] px-2 -mx-2 rounded-[4px] transition-colors cursor-pointer"
                            >
                              <div className="min-w-0">
                                <p className="font-mono text-xs font-medium text-[#232323]">
                                  PR #{rev.prNumber}
                                </p>
                                <p
                                  className={`text-[11px] font-mono truncate ${
                                    rev.llmSkipped ? 'text-[#9A4A06]' : 'text-[#5B5A56]'
                                  }`}
                                >
                                  {issueCount > 0
                                    ? rev.llmSkipped
                                      ? `${issueCount} finding${issueCount === 1 ? '' : 's'} · no AI`
                                      : `${issueCount} finding${issueCount === 1 ? '' : 's'}`
                                    : rev.status === 'completed'
                                    ? rev.llmSkipped
                                      ? 'AI skipped'
                                      : 'Clean'
                                    : rev.status}
                                </p>
                              </div>
                              <div className="flex items-center gap-2 shrink-0 font-mono text-[11px]">
                                {r && (
                                  <span className={`rounded-[3px] border px-2 py-0.5 ${r.badge}`}>
                                    Risk {rev.riskScore}
                                  </span>
                                )}
                                <span className="text-[#5B5A56]">{timeAgo(rev.createdAt)}</span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : detailLoading ? (
            <div className="flex items-center gap-2 text-sm font-mono text-[#5B5A56]">
              <Loader2 className="w-4 h-4 animate-spin" />
              Loading review…
            </div>
          ) : !detail ? (
            <p className="text-sm text-[#5B5A56]">Could not load this pull request review.</p>
          ) : (
            <div className="max-w-4xl mx-auto space-y-6 animate-fade-in">
              {/* 1. Dark Architectural Verdict Banner */}
              <header className="bg-[#191919] text-[#F1EEE7] border border-black/20 rounded-[6px] p-6 space-y-3">
                <button
                  type="button"
                  onClick={() => selectReview(null)}
                  className="md:hidden inline-flex items-center gap-1.5 min-h-[40px] px-2 -ml-2 -mt-2 text-xs font-mono text-[#B5B3AC] hover:text-white rounded-[4px] ca-focus cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  All PRs
                </button>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h1 className="text-2xl sm:text-3xl font-sans font-medium text-white tracking-[-0.025em]">
                    Pull Request #{detail.prNumber}
                  </h1>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCopyLink()}
                      aria-label="Copy link to this PR review"
                      className="ca-focus inline-flex items-center gap-1.5 rounded-[4px] border border-white/[0.16] bg-[#232323] px-3 py-1 text-xs font-mono text-[#DEDEDE] hover:text-white hover:bg-[#2E2E2E] transition-colors cursor-pointer"
                    >
                      {copiedLink ? (
                        <>
                          <Check className="w-3 h-3 text-[#4ADE80]" />
                          <span className="text-[#4ADE80]">Copied</span>
                        </>
                      ) : (
                        <>
                          <Link2 className="w-3 h-3" />
                          <span>Copy link</span>
                        </>
                      )}
                    </button>
                    {detail.llmSkipped && (
                      <span className="rounded-[4px] border border-[#FF9100]/40 bg-[#FF9100]/15 px-3 py-1 text-xs font-mono font-medium text-[#FFB84D]">
                        AI skipped
                      </span>
                    )}
                    {risk ? (
                      <span className={`rounded-[4px] border px-3 py-1 text-xs font-mono font-medium ${risk.darkBadge}`}>
                        Risk {detail.riskScore} · {risk.label}
                      </span>
                    ) : (
                      <span className="rounded-[4px] border border-white/[0.16] bg-[#232323] px-3 py-1 text-xs font-mono text-[#DEDEDE]">
                        {detail.status}
                      </span>
                    )}
                  </div>
                </div>
                <p className="text-sm text-[#DEDEDE]/85">{verdictLine}</p>
                {detail.llmSkipped && (
                  <p className="rounded-[4px] border border-[#FF9100]/35 bg-[#FF9100]/12 px-3 py-2 text-xs text-[#FFD18C]">
                    AI summary was skipped due to an LLM error; deterministic AST &amp; rule findings are shown below. Re-run this PR to retry AI analysis.
                  </p>
                )}
              </header>

              {/* 2. Changed & Affected Call Sites Table */}
              <div className="bg-[#F7F5F0] border border-[#232323]/[0.14] rounded-[5px] overflow-hidden">
                <div className="px-6 py-3.5 border-b border-[#232323]/[0.12] flex items-center justify-between">
                  <h2 className="text-[11px] font-mono font-medium uppercase tracking-[0.08em] text-[#5B5A56]">
                    Affected call sites
                  </h2>
                  <span className="text-[11px] font-mono text-[#5B5A56]">
                    {blastItems.length} reference{blastItems.length === 1 ? '' : 's'}
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-[#232323]/[0.12] bg-[#ECE8DF] text-[10px] font-mono uppercase tracking-[0.08em] text-[#5B5A56]">
                        <th className="py-2.5 px-6 font-medium w-2/5">Changed</th>
                        <th className="py-2.5 px-6 font-medium">Affected (file:line)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#232323]/[0.08] font-mono text-xs sm:text-[13px]">
                      {visibleBlastItems.length === 0 ? (
                        <tr>
                          <td className="py-4 px-6 text-[#232323] align-top">
                            {changedSymbols.length > 0 ? changedSymbols.join(', ') : '—'}
                          </td>
                          <td className="py-4 px-6 text-[#5B5A56]">
                            No affected call sites recorded.
                          </td>
                        </tr>
                      ) : (
                        visibleBlastItems.map((item, idx) => {
                          const label = item.referenceLine
                            ? `${item.filePath}:${item.referenceLine}`
                            : item.filePath;
                          const changedLabel =
                            item.viaSymbol || (idx === 0 ? changedSymbols[0] : '') || '';
                          const href =
                            owner && repoName
                              ? buildGithubBlobUrl(owner, repoName, sha, item.filePath, item.referenceLine)
                              : null;

                          return (
                            <tr key={`${item.id}-${idx}`} className="align-top hover:bg-[#EFECE4]">
                              <td className="py-3 px-6 text-[#232323] font-medium break-words">
                                {changedLabel}
                              </td>
                              <td className="py-3 px-6 break-all">
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                  {href ? (
                                    <a
                                      href={href}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="ca-focus rounded inline-flex items-center gap-1.5 text-[#1D4E89] hover:underline underline-offset-2"
                                    >
                                      <span>{label}</span>
                                      <ExternalLink className="w-3 h-3 shrink-0" />
                                    </a>
                                  ) : (
                                    <span className="text-[#1D4E89]">{label}</span>
                                  )}
                                  {item.symbolName && (
                                    <span className="text-[#5B5A56] text-xs">
                                      · {item.symbolName}
                                    </span>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
                {directItems.length > 0 && transitiveItems.length > 0 && (
                  <div className="border-t border-[#232323]/[0.1] px-6 py-2.5 bg-[#ECE8DF]/70">
                    <button
                      type="button"
                      aria-expanded={showTransitive}
                      onClick={() => setShowTransitive((v) => !v)}
                      className="ca-focus rounded px-1 -ml-1 inline-flex items-center gap-1.5 text-xs font-mono text-[#5B5A56] hover:text-[#232323] transition-colors cursor-pointer"
                    >
                      <ChevronDown
                        className={`w-3.5 h-3.5 transition-transform ${
                          showTransitive ? 'rotate-180' : ''
                        }`}
                      />
                      {showTransitive
                        ? 'Hide transitive callers'
                        : `Show ${transitiveItems.length} transitive caller${
                            transitiveItems.length === 1 ? '' : 's'
                          } (Hop 2–3)`}
                    </button>
                  </div>
                )}
              </div>

              {/* 3. Findings (Severity Filter Pills) */}
              <div className="bg-[#F7F5F0] border border-[#232323]/[0.14] rounded-[5px] overflow-hidden">
                <div className="px-6 py-3.5 border-b border-[#232323]/[0.12] flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <h2 className="text-[11px] font-mono font-medium uppercase tracking-[0.08em] text-[#5B5A56]">
                      Findings
                    </h2>
                    <span className="text-[11px] font-mono text-[#5B5A56]">
                      {filteredIssues.length}
                    </span>
                  </div>
                  {sortedIssues.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Filter findings by severity">
                      {(
                        [
                          { id: 'all', label: 'All', count: sortedIssues.length },
                          { id: 'high', label: 'High', count: highIssueCount },
                          { id: 'medium', label: 'Medium', count: mediumIssueCount },
                          { id: 'low', label: 'Low', count: lowIssueCount },
                        ] as const
                      ).map((pill) => {
                        const active = severityFilter === pill.id;
                        return (
                          <button
                            key={pill.id}
                            type="button"
                            aria-pressed={active}
                            onClick={() => setSeverityFilter(pill.id)}
                            className={`ca-focus rounded-[3px] border px-2 py-0.5 text-[11px] font-mono transition-colors cursor-pointer ${
                              active
                                ? 'border-[#191919] bg-[#191919] text-[#F1EEE7]'
                                : 'border-[#232323]/18 bg-[#F1EEE7] text-[#5B5A56] hover:text-[#232323]'
                            }`}
                          >
                            {pill.label} {pill.count}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
                {sortedIssues.length === 0 ? (
                  <p className="px-6 py-6 text-sm font-mono text-[#1F6340]">No findings reported.</p>
                ) : filteredIssues.length === 0 ? (
                  <p className="px-6 py-6 text-sm text-[#5B5A56]">
                    No {severityFilter} severity findings for this PR.
                  </p>
                ) : (
                  <div className="divide-y divide-[#232323]/[0.08]">
                    {filteredIssues.map((issue) => (
                      <div
                        key={issue.id}
                        className="px-6 py-4 flex flex-col sm:flex-row sm:items-baseline gap-2 sm:gap-4"
                      >
                        <span
                          className={`inline-flex w-fit rounded-[3px] border px-2 py-0.5 text-[10px] font-mono font-semibold uppercase tracking-wide shrink-0 ${
                            severityPill[issue.severity] ?? severityPill.low
                          }`}
                        >
                          {issue.severity}
                        </span>
                        <div className="min-w-0 flex-1 space-y-1">
                          <p className="text-sm text-[#232323] leading-relaxed">
                            {issue.description}
                          </p>
                          <p className="text-[11px] font-mono text-[#1D4E89] break-all">
                            {issue.filePath}:{issue.lineNumber}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
