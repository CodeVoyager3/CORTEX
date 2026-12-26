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
  critical: 'bg-[#ff2047]/15 text-[#ff2047] border-[#ff2047]/30',
  high: 'bg-[#ff2047]/15 text-[#ff2047] border-[#ff2047]/30',
  medium: 'bg-[#ffc53d]/15 text-[#ffc53d] border-[#ffc53d]/30',
  low: 'bg-white/[0.06] text-[#a1a4a5] border-white/[0.12]',
};

function riskLabel(score: number): { label: string; cls: string; badge: string } {
  if (score >= 65) {
    return {
      label: 'High',
      cls: 'text-[#ff2047]',
      badge: 'bg-[#ff2047]/15 text-[#ff2047] border-[#ff2047]/30',
    };
  }
  if (score >= 30) {
    return {
      label: 'Moderate',
      cls: 'text-[#ffc53d]',
      badge: 'bg-[#ffc53d]/15 text-[#ffc53d] border-[#ffc53d]/30',
    };
  }
  return {
    label: 'Low',
    cls: 'text-[#46fea5]',
    badge: 'bg-[#46fea5]/12 text-[#46fea5] border-[#46fea5]/25',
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

  const testHitCount = blastItems.filter((b) => isTestPath(b.filePath)).length;
  const verdictLine =
    blastItems.length === 0
      ? 'No downstream callers affected'
      : `${blastItems.length} caller${blastItems.length === 1 ? '' : 's'} affected, ${
          testHitCount === 0
            ? 'no tests changed'
            : `${testHitCount} test file${testHitCount === 1 ? '' : 's'} in blast radius`
        }`;

  const owner = detail?.repository?.owner ?? targetRepo?.owner ?? '';
  const repoName = detail?.repository?.name ?? targetRepo?.name ?? '';
  const sha = detail?.headSha ?? detail?.repository?.lastIndexedSha ?? targetRepo?.lastIndexedSha;
  const risk = typeof detail?.riskScore === 'number' ? riskLabel(detail.riskScore) : null;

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
    <div className="flex-1 flex flex-col md:flex-row overflow-hidden bg-black text-[#f0f0f0]">
      {/* Left: PR list sidebar (hidden on mobile when a PR detail view is open) */}
      <aside
        className={`${
          selectedId ? 'hidden md:flex' : 'flex'
        } w-full md:w-64 lg:w-72 border-b md:border-b-0 md:border-r border-white/[0.08] bg-[#030405] flex-col shrink-0`}
      >
        <div className="px-4 py-3 flex items-center justify-between border-b border-white/[0.06]">
          <button
            type="button"
            onClick={() => selectReview(null)}
            className="focus-ring rounded px-1 -ml-1 text-[11px] font-mono uppercase tracking-wider text-[#a1a4a5] hover:text-[#f0f0f0] transition-colors cursor-pointer"
          >
            {selectedId ? '← Overview' : 'PR list'}
          </button>
          <span className="rounded-md border border-white/[0.08] bg-white/[0.03] px-1.5 py-0.5 text-[10px] font-mono text-[#a1a4a5]">
            {reviews.length}
          </span>
        </div>

        <div className="flex-1 overflow-y-auto scrollbar-hide divide-y divide-white/[0.05]">
          {loading ? (
            <div className="p-4 flex items-center gap-2 text-xs text-[#a1a4a5]">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Loading…
            </div>
          ) : error ? (
            <p role="alert" className="p-4 text-xs text-[#ff2047]">
              {error}
            </p>
          ) : reviews.length === 0 ? (
            <div className="p-5 space-y-3 text-xs text-[#a1a4a5]">
              <div className="flex size-9 items-center justify-center rounded-xl border border-white/[0.08] bg-[#0a0b0e]">
                <GitPullRequest className="w-4 h-4 text-[#a1a4a5]" />
              </div>
              <p className="leading-relaxed">No PR reviews yet. Trigger one below or open a pull request on GitHub.</p>
              {repos.length === 0 && (
                <button
                  type="button"
                  onClick={onNavigateRepos}
                  className="text-[#f0f0f0] font-medium hover:underline cursor-pointer"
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
                  className={`focus-ring w-full min-h-[44px] flex items-center justify-between gap-2 px-4 py-3 text-left text-sm transition-colors cursor-pointer ${
                    selected
                      ? 'bg-white/[0.08] text-white font-medium'
                      : 'text-[#a1a4a5] hover:bg-white/[0.03] hover:text-[#f0f0f0]'
                  }`}
                >
                  <span className="flex items-center gap-2 font-mono text-xs">
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                        selected
                          ? 'bg-white'
                          : rev.status === 'failed'
                          ? 'bg-[#ff2047]'
                          : typeof rev.riskScore === 'number' && rev.riskScore >= 65
                          ? 'bg-[#ff2047]'
                          : typeof rev.riskScore === 'number' && rev.riskScore >= 30
                          ? 'bg-[#ffc53d]'
                          : 'bg-[#46fea5]/70'
                      }`}
                    />
                    #{rev.prNumber}
                  </span>
                  <span
                    className={`text-[11px] font-mono ${
                      rev.status === 'failed'
                        ? 'text-[#ff2047]'
                        : rev.llmSkipped
                        ? 'text-[#ffc53d]'
                        : issueCount === 0 && rev.status === 'completed'
                        ? 'text-[#46fea5]'
                        : 'text-[#a1a4a5]'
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
          <div className="p-3 border-t border-white/[0.08] space-y-1.5 shrink-0 bg-black/60">
            <form onSubmit={handleRunReview} className="flex items-center gap-2">
              <input
                ref={prInputRef}
                type="number"
                min={1}
                value={prNumber}
                onChange={(e) => setPrNumber(e.target.value)}
                placeholder="PR #"
                aria-label="Pull request number"
                className="focus-ring flex-1 min-w-0 h-9 sm:h-8 px-2.5 text-xs font-mono rounded-lg bg-[#0a0b0e] border border-white/[0.12] text-[#f0f0f0] placeholder:text-[#a1a4a5]"
              />
              <button
                type="submit"
                disabled={!prNumber || Boolean(runningJob)}
                className="resend-btn-primary focus-ring h-9 sm:h-8 px-3 rounded-lg disabled:opacity-45 text-xs font-medium shrink-0 inline-flex items-center gap-1.5 cursor-pointer"
              >
                {runningJob && <Loader2 className="w-3 h-3 animate-spin" />}
                Review
              </button>
            </form>
            {runningJob && (
              <p
                role="status"
                aria-live="polite"
                className="text-[11px] font-mono text-[#a1a4a5]"
              >
                Reviewing PR #{runningJob.prNumber}…
              </p>
            )}
            {runError && (
              <p role="alert" className="text-[11px] text-[#ff2047] truncate" title={runError}>
                {runError}
              </p>
            )}
          </div>
        )}

        {/* Keyboard navigation hint (desktop) */}
        <div className="hidden md:flex items-center justify-between px-3 py-1.5 border-t border-white/[0.06] text-[10px] font-mono text-[#a1a4a5]">
          <span>j/k nav</span>
          <span>/ PR #</span>
          <span>esc home</span>
        </div>
      </aside>

      {/* Right: Rich Obsidian Bento Home View OR Verdict → Affected → Findings */}
      <section className="relative flex-1 overflow-y-auto scrollbar-hide bg-black">
        {/* Subtle Resend overhead spotlight inside dashboard canvas */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-[340px] resend-spotlight"
        />

        <div className="relative z-10 p-5 sm:p-8 lg:p-10">
          {!selectedId ? (
            <div className="max-w-6xl mx-auto space-y-7 animate-fade-in">
              {/* Editorial Header Row */}
              <header className="space-y-2 pb-1">
                <p className="text-[11px] font-mono uppercase tracking-wider text-[#a1a4a5]">
                  {todayLabel}
                  {targetRepo ? ` · ${targetRepo.owner}/${targetRepo.name}` : ''}
                </p>
                <h1 className="font-editorial text-4xl sm:text-5xl font-normal tracking-[-0.02em] leading-[1.02] bg-gradient-to-b from-white via-[#f0f2f5] to-[#9fa3a8] bg-clip-text text-transparent">
                  {greeting}
                  {userFirstName ? `, ${userFirstName}` : ''}
                </h1>
                <p className="text-sm text-[#a1a4a5] max-w-xl">{summaryLine}</p>
              </header>

              {/* 3-Column KPI Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="resend-card-obsidian rounded-2xl p-5 flex flex-col justify-between gap-4 transition-colors hover:border-white/[0.24]">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-mono uppercase tracking-wider text-[#a1a4a5]">
                      Needs attention
                    </span>
                    {attentionReviews.length > 0 ? (
                      <AlertTriangle className="w-4 h-4 text-[#ffc53d]" />
                    ) : (
                      <ShieldCheck className="w-4 h-4 text-[#46fea5]" />
                    )}
                  </div>
                  {attentionReviews.length > 0 ? (
                    <div className="space-y-1.5">
                      <p className="text-3xl font-normal tracking-tight font-mono text-[#f0f0f0]">
                        {attentionReviews.length}
                      </p>
                      <button
                        type="button"
                        onClick={() => selectReview(attentionReviews[0]!.id)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#ffc53d] hover:underline cursor-pointer"
                      >
                        Open PR #{attentionReviews[0]!.prNumber}
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-1">
                      <p className="text-3xl font-normal tracking-tight font-mono text-[#f0f0f0]">0</p>
                      <p className="text-xs text-[#46fea5]/90">Nothing flagged</p>
                    </div>
                  )}
                </div>

                <div className="resend-card-obsidian rounded-2xl p-5 flex flex-col justify-between gap-4 transition-colors hover:border-white/[0.24]">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-mono uppercase tracking-wider text-[#a1a4a5]">
                      Reviews (7d)
                    </span>
                    <GitPullRequest className="w-4 h-4 text-[#a1a4a5]" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-3xl font-normal tracking-tight font-mono text-[#f0f0f0]">
                      {weeklyReviews.length}{' '}
                      <span className="text-xs font-normal text-[#a1a4a5]">
                        PR{weeklyReviews.length === 1 ? '' : 's'}
                      </span>
                    </p>
                    <p className="text-xs font-mono text-[#a1a4a5]">
                      {weeklyReviews.length > 0
                        ? `${riskyCount} risky · avg risk ${avgRisk}`
                        : 'No reviews in past 7d'}
                    </p>
                  </div>
                </div>

                <div className="resend-card-obsidian rounded-2xl p-5 flex flex-col justify-between gap-4 transition-colors hover:border-white/[0.24]">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-mono uppercase tracking-wider text-[#a1a4a5]">
                      Indexed codebase
                    </span>
                    <FolderGit2 className="w-4 h-4 text-[#70b8ff]" />
                  </div>
                  {targetRepo ? (
                    <div className="space-y-1">
                      <p className="text-3xl font-normal tracking-tight font-mono text-[#f0f0f0]">
                        {targetRepo.fileCount}{' '}
                        <span className="text-xs font-normal text-[#a1a4a5]">files</span>
                      </p>
                      <p className="text-xs font-mono text-[#a1a4a5]">
                        {targetRepo.chunkCount} indexed symbols
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      <p className="text-sm font-medium text-[#f0f0f0]">No repo connected</p>
                      <button
                        type="button"
                        onClick={onNavigateRepos}
                        className="text-xs font-medium text-[#70b8ff] hover:underline cursor-pointer"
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
                  } resend-card-obsidian rounded-2xl p-5 sm:p-6 flex flex-col`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/[0.07]">
                    <div>
                      <h2 className="text-sm font-medium text-[#f0f0f0]">Architecture Radar</h2>
                      <p className="text-xs text-[#a1a4a5] mt-0.5">
                        Live static signals from your indexed PostgreSQL graph
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <div
                        role="tablist"
                        aria-label="Architecture radar categories"
                        className="flex items-center gap-1 rounded-lg border border-white/[0.09] bg-black p-1"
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
                              className={`focus-ring inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                                active
                                  ? 'bg-white/[0.12] text-white'
                                  : 'text-[#a1a4a5] hover:text-[#f0f0f0]'
                              }`}
                            >
                              <Icon className="w-3 h-3" />
                              <span>{tab.label}</span>
                              <span className="font-mono text-[10px]">{tab.count}</span>
                            </button>
                          );
                        })}
                      </div>

                      {reviews.length === 0 && (
                        <button
                          type="button"
                          onClick={onNavigateRepos}
                          className="text-xs font-medium text-[#a1a4a5] hover:text-[#f0f0f0] transition-colors cursor-pointer"
                        >
                          Manage repositories →
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex-1 pt-4">
                    {!targetRepo ? (
                      <div className="py-12 text-center space-y-3">
                        <p className="text-sm text-[#a1a4a5]">
                          Connect a repository to inspect unprotected hotspots and high-coupling functions.
                        </p>
                        <button
                          type="button"
                          onClick={onNavigateRepos}
                          className="resend-btn-primary h-8 px-4 rounded-lg text-xs font-medium cursor-pointer"
                        >
                          Connect repository
                        </button>
                      </div>
                    ) : hotspotsLoading ? (
                      <div className="space-y-3 py-2">
                        {[0, 1, 2, 3].map((i) => (
                          <div
                            key={i}
                            className="h-12 rounded-xl border border-white/[0.06] bg-white/[0.02] animate-pulse"
                          />
                        ))}
                      </div>
                    ) : radarTab === 'hotspots' ? (
                      unprotectedList.length === 0 ? (
                        <div className="py-12 text-center space-y-1.5">
                          <ShieldCheck className="w-5 h-5 text-[#46fea5] mx-auto" />
                          <p className="text-sm text-[#f0f0f0]">No unprotected hotspots detected</p>
                          <p className="text-xs text-[#a1a4a5]">
                            High fan-in symbols either have test callers or low coupling.
                          </p>
                        </div>
                      ) : (
                        <div className="divide-y divide-white/[0.06]">
                          {unprotectedList.slice(0, 6).map((item, idx) => (
                            <div
                              key={`${item.filePath}-${item.symbolName}-${idx}`}
                              className="py-3 flex items-center justify-between gap-3"
                            >
                              <div className="min-w-0 space-y-0.5">
                                <p className="font-mono text-xs sm:text-[13px] text-[#f0f0f0] truncate">
                                  {item.symbolName}
                                </p>
                                <p className="font-mono text-[11px] text-[#70b8ff] truncate">
                                  {item.filePath}
                                </p>
                              </div>
                              <div className="flex items-center gap-2 shrink-0 font-mono text-[11px]">
                                <span className="rounded-md border border-[#ffc53d]/30 bg-[#ffc53d]/12 px-2 py-0.5 text-[#ffc53d]">
                                  {item.fanIn} callers
                                </span>
                                <span className="rounded-md border border-[#ff2047]/30 bg-[#ff2047]/12 px-2 py-0.5 text-[#ff2047]">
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
                          <p className="text-sm text-[#f0f0f0]">No oversized functions found</p>
                          <p className="text-xs text-[#a1a4a5]">
                            Functions stay well within complexity and length thresholds.
                          </p>
                        </div>
                      ) : (
                        <div className="divide-y divide-white/[0.06]">
                          {godList.slice(0, 6).map((item, idx) => (
                            <div
                              key={`${item.filePath}-${item.symbolName}-${idx}`}
                              className="py-3 flex items-center justify-between gap-3"
                            >
                              <div className="min-w-0 space-y-0.5">
                                <p className="font-mono text-xs sm:text-[13px] text-[#f0f0f0] truncate">
                                  {item.symbolName}
                                </p>
                                <p className="font-mono text-[11px] text-[#70b8ff] truncate">
                                  {item.filePath}
                                </p>
                              </div>
                              <div className="flex items-center gap-2 shrink-0 font-mono text-[11px]">
                                <span className="rounded-md border border-white/[0.12] bg-white/[0.05] px-2 py-0.5 text-[#f0f0f0]">
                                  {item.lines} lines
                                </span>
                                <span className="rounded-md border border-[#ffc53d]/30 bg-[#ffc53d]/12 px-2 py-0.5 text-[#ffc53d]">
                                  {item.callCount} calls
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      )
                    ) : deadList.length === 0 ? (
                      <div className="py-12 text-center space-y-1.5">
                        <p className="text-sm text-[#f0f0f0]">No unreferenced symbols found</p>
                        <p className="text-xs text-[#a1a4a5]">
                          All indexed non-entrypoint symbols appear referenced.
                        </p>
                      </div>
                    ) : (
                      <div className="divide-y divide-white/[0.06]">
                        {deadList.slice(0, 6).map((item, idx) => (
                          <div
                            key={`${item.filePath}-${item.symbolName}-${idx}`}
                            className="py-3 flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0 space-y-0.5">
                              <p className="font-mono text-xs sm:text-[13px] text-[#f0f0f0] truncate">
                                {item.symbolName}
                              </p>
                              <p className="font-mono text-[11px] text-[#70b8ff] truncate">
                                {item.filePath}
                              </p>
                            </div>
                            <span className="shrink-0 rounded-md border border-white/[0.1] bg-white/[0.04] px-2 py-0.5 font-mono text-[11px] text-[#a1a4a5]">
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
                    <div className="resend-card-obsidian rounded-2xl p-5 space-y-3 flex-1">
                      <div className="flex items-center justify-between">
                        <h2 className="text-sm font-medium text-[#f0f0f0]">Recent Activity</h2>
                        <span className="text-[11px] font-mono text-[#a1a4a5]">
                          Last {Math.min(reviews.length, 6)}
                        </span>
                      </div>
                      <div className="divide-y divide-white/[0.06]">
                        {reviews.slice(0, 6).map((rev) => {
                          const issueCount = rev._count?.issues ?? 0;
                          const r = typeof rev.riskScore === 'number' ? riskLabel(rev.riskScore) : null;
                          return (
                            <button
                              key={rev.id}
                              type="button"
                              onClick={() => selectReview(rev.id)}
                              className="w-full py-2.5 flex items-center justify-between gap-3 text-left hover:bg-white/[0.03] px-2 -mx-2 rounded-lg transition-colors cursor-pointer"
                            >
                              <div className="min-w-0">
                                <p className="font-mono text-xs text-[#f0f0f0]">
                                  PR #{rev.prNumber}
                                </p>
                                <p
                                  className={`text-[11px] truncate ${
                                    rev.llmSkipped ? 'text-[#ffc53d]' : 'text-[#a1a4a5]'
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
                                  <span className={`rounded-md border px-2 py-0.5 ${r.badge}`}>
                                    Risk {rev.riskScore}
                                  </span>
                                )}
                                <span className="text-[#a1a4a5]">{timeAgo(rev.createdAt)}</span>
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
            <div className="flex items-center gap-2 text-sm text-[#a1a4a5]">
              <Loader2 className="w-4 h-4 animate-spin" />
              Loading review…
            </div>
          ) : !detail ? (
            <p className="text-sm text-[#a1a4a5]">Could not load this pull request review.</p>
          ) : (
            <div className="max-w-4xl mx-auto space-y-6 animate-fade-in">
              {/* 1. Verdict */}
              <header className="resend-card-obsidian rounded-2xl p-6 space-y-2">
                <button
                  type="button"
                  onClick={() => selectReview(null)}
                  className="md:hidden inline-flex items-center gap-1.5 min-h-[44px] px-2 -ml-2 -mt-2 text-xs font-mono text-[#a1a4a5] hover:text-white rounded-lg focus-ring cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  All PRs
                </button>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h1 className="text-2xl font-editorial font-normal text-[#f0f0f0] tracking-tight">
                    Pull Request #{detail.prNumber}
                  </h1>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCopyLink()}
                      aria-label="Copy link to this PR review"
                      className="focus-ring inline-flex items-center gap-1.5 rounded-full border border-white/[0.12] bg-white/[0.04] px-3 py-1 text-xs font-mono text-[#a1a4a5] hover:text-[#f0f0f0] hover:bg-white/[0.08] transition-colors cursor-pointer"
                    >
                      {copiedLink ? (
                        <>
                          <Check className="w-3 h-3 text-[#46fea5]" />
                          <span className="text-[#46fea5]">Copied</span>
                        </>
                      ) : (
                        <>
                          <Link2 className="w-3 h-3" />
                          <span>Copy link</span>
                        </>
                      )}
                    </button>
                    {detail.llmSkipped && (
                      <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs font-mono font-medium text-amber-300">
                        AI skipped
                      </span>
                    )}
                    {risk ? (
                      <span className={`rounded-full border px-3 py-1 text-xs font-mono font-medium ${risk.badge}`}>
                        Risk {detail.riskScore} · {risk.label}
                      </span>
                    ) : (
                      <span className="rounded-full border border-white/[0.12] bg-white/[0.04] px-3 py-1 text-xs font-mono text-[#a1a4a5]">
                        {detail.status}
                      </span>
                    )}
                  </div>
                </div>
                <p className="text-sm text-[#a1a4a5]">{verdictLine}</p>
                {detail.llmSkipped && (
                  <p className="rounded-lg border border-amber-500/25 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                    AI summary was skipped due to an LLM error; deterministic AST &amp; rule findings are shown below. Re-run this PR to retry AI analysis.
                  </p>
                )}
              </header>

              {/* 2. Changed & Affected Call Sites Table (Progressive Disclosure) */}
              <div className="resend-card-obsidian rounded-2xl overflow-hidden">
                <div className="px-6 py-3.5 border-b border-white/[0.07] flex items-center justify-between">
                  <h2 className="text-[11px] font-mono font-medium uppercase tracking-wider text-[#a1a4a5]">
                    Affected call sites
                  </h2>
                  <span className="text-[11px] font-mono text-[#a1a4a5]">
                    {blastItems.length} reference{blastItems.length === 1 ? '' : 's'}
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-white/[0.06] bg-black/50 text-[10px] font-mono uppercase tracking-wider text-[#a1a4a5]">
                        <th className="py-2.5 px-6 font-medium w-2/5">Changed</th>
                        <th className="py-2.5 px-6 font-medium">Affected (file:line)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.05] font-mono text-xs sm:text-[13px]">
                      {visibleBlastItems.length === 0 ? (
                        <tr>
                          <td className="py-4 px-6 text-[#f0f0f0] align-top">
                            {changedSymbols.length > 0 ? changedSymbols.join(', ') : '—'}
                          </td>
                          <td className="py-4 px-6 text-[#a1a4a5]">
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
                            <tr key={`${item.id}-${idx}`} className="align-top hover:bg-white/[0.02]">
                              <td className="py-3 px-6 text-[#f0f0f0] break-words">
                                {changedLabel}
                              </td>
                              <td className="py-3 px-6 break-all">
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                  {href ? (
                                    <a
                                      href={href}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="focus-ring rounded inline-flex items-center gap-1.5 text-[#70b8ff] hover:underline underline-offset-2"
                                    >
                                      <span>{label}</span>
                                      <ExternalLink className="w-3 h-3 shrink-0" />
                                    </a>
                                  ) : (
                                    <span className="text-[#70b8ff]">{label}</span>
                                  )}
                                  {item.symbolName && (
                                    <span className="text-[#a1a4a5] text-xs">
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
                  <div className="border-t border-white/[0.06] px-6 py-2.5 bg-black/40">
                    <button
                      type="button"
                      aria-expanded={showTransitive}
                      onClick={() => setShowTransitive((v) => !v)}
                      className="focus-ring rounded px-1 -ml-1 inline-flex items-center gap-1.5 text-xs font-mono text-[#a1a4a5] hover:text-[#f0f0f0] transition-colors cursor-pointer"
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
              <div className="resend-card-obsidian rounded-2xl overflow-hidden">
                <div className="px-6 py-3.5 border-b border-white/[0.07] flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <h2 className="text-[11px] font-mono font-medium uppercase tracking-wider text-[#a1a4a5]">
                      Findings
                    </h2>
                    <span className="text-[11px] font-mono text-[#a1a4a5]">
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
                            className={`focus-ring rounded-md border px-2 py-0.5 text-[11px] font-mono transition-colors cursor-pointer ${
                              active
                                ? 'border-white/25 bg-white/[0.12] text-white'
                                : 'border-white/[0.08] bg-black/50 text-[#a1a4a5] hover:text-[#f0f0f0]'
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
                  <p className="px-6 py-6 text-sm text-[#46fea5]">No findings reported.</p>
                ) : filteredIssues.length === 0 ? (
                  <p className="px-6 py-6 text-sm text-[#a1a4a5]">
                    No {severityFilter} severity findings for this PR.
                  </p>
                ) : (
                  <div className="divide-y divide-white/[0.05]">
                    {filteredIssues.map((issue) => (
                      <div
                        key={issue.id}
                        className="px-6 py-4 flex flex-col sm:flex-row sm:items-baseline gap-2 sm:gap-4"
                      >
                        <span
                          className={`inline-flex w-fit rounded-md border px-2 py-0.5 text-[10px] font-mono font-semibold uppercase tracking-wide shrink-0 ${
                            severityPill[issue.severity] ?? severityPill.low
                          }`}
                        >
                          {issue.severity}
                        </span>
                        <div className="min-w-0 flex-1 space-y-1">
                          <p className="text-sm text-[#f0f0f0] leading-relaxed">
                            {issue.description}
                          </p>
                          <p className="text-[11px] font-mono text-[#70b8ff] break-all">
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
