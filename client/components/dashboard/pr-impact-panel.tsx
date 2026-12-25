'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Loader2,
  ExternalLink,
  ArrowRight,
  GitPullRequest,
  ShieldCheck,
  AlertTriangle,
  FolderGit2,
  Copy,
  Check,
  Cpu,
  Flame,
  Boxes,
  Ghost,
  FileCode2,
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

const CORTEXRC_STARTER = `{
  "rules": {
    "layers": {
      "controllers": { "cannotImport": ["prisma", "workers"] },
      "services": { "cannotImport": ["controllers"] }
    },
    "requireTestsForBlastRadius": 3,
    "blockHighRiskWithoutTests": true
  }
}`;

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
  const [reviews, setReviews] = useState<ReviewListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [hotspots, setHotspots] = useState<HotspotsResponse | null>(null);
  const [hotspotsLoading, setHotspotsLoading] = useState(false);
  const [radarTab, setRadarTab] = useState<RadarTab>('hotspots');
  const [copiedPolicy, setCopiedPolicy] = useState(false);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<ReviewDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const [prNumber, setPrNumber] = useState('');
  const [runningJob, setRunningJob] = useState<{ jobId: string; prNumber: number } | null>(null);
  const [runError, setRunError] = useState<string | null>(null);

  const [greeting, setGreeting] = useState('Welcome back');
  const [todayLabel, setTodayLabel] = useState('');

  useEffect(() => {
    const now = new Date();
    setGreeting(getGreetingForHour(now.getHours()));
    setTodayLabel(
      now.toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
      }),
    );
  }, []);

  const targetRepo = activeRepo ?? repos[0];

  const loadReviews = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await listReviews(activeRepo?.id);
      setReviews(data);
      setSelectedId((prev) => (prev && data.some((r) => r.id === prev) ? prev : null));
    } catch (err) {
      setError(
        err instanceof TypeError
          ? 'Could not reach the server. Please try again.'
          : err instanceof Error
          ? err.message
          : 'Failed to load reviews.',
      );
    } finally {
      setLoading(false);
    }
  }, [activeRepo?.id]);

  useEffect(() => {
    void loadReviews();
  }, [loadReviews]);

  useEffect(() => {
    if (!targetRepo?.id) {
      setHotspots(null);
      return;
    }
    let mounted = true;
    setHotspotsLoading(true);
    getHotspots(targetRepo.id)
      .then((res) => {
        if (mounted) setHotspots(res);
      })
      .catch(() => {
        if (mounted) setHotspots(null);
      })
      .finally(() => {
        if (mounted) setHotspotsLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [targetRepo?.id]);

  useEffect(() => {
    if (!selectedId) {
      setDetail(null);
      return;
    }
    let mounted = true;
    setDetailLoading(true);
    getReview(selectedId)
      .then((res) => {
        if (mounted) setDetail(res);
      })
      .catch(() => {
        if (mounted) setDetail(null);
      })
      .finally(() => {
        if (mounted) setDetailLoading(false);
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

  const handleCopyPolicy = async () => {
    try {
      await navigator.clipboard.writeText(CORTEXRC_STARTER);
      setCopiedPolicy(true);
      setTimeout(() => setCopiedPolicy(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  useEffect(() => {
    if (!runningJob) return;
    const interval = setInterval(async () => {
      try {
        const job = await getJob('review', runningJob.jobId);
        if (job.state === 'completed') {
          setPrNumber('');
          setRunningJob(null);
          void loadReviews();
        } else if (job.state === 'failed') {
          setRunError(job.failedReason ?? 'Review failed.');
          setRunningJob(null);
        }
      } catch {
        // transient poll error
      }
    }, 4000);
    return () => clearInterval(interval);
  }, [runningJob, loadReviews]);

  const { attentionReviews, weeklyReviews, avgRisk, riskyCount } = useMemo(() => {
    const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const weekly = reviews.filter((r) => new Date(r.createdAt).getTime() >= weekAgo);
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
  }, [reviews]);

  const blastItems: ReviewBlastItem[] = Array.isArray(detail?.blastRadius)
    ? detail.blastRadius
    : [];
  const changedSymbols = Array.isArray(detail?.changedSymbols) ? detail.changedSymbols : [];
  const sortedIssues = detail
    ? [...detail.issues].sort(
        (a, b) => (severityOrder[a.severity] ?? 9) - (severityOrder[b.severity] ?? 9),
      )
    : [];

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
  const sha = detail?.repository?.lastIndexedSha ?? targetRepo?.lastIndexedSha;
  const risk = typeof detail?.riskScore === 'number' ? riskLabel(detail.riskScore) : null;

  const summaryLine =
    reviews.length === 0
      ? 'Run a pull request check or inspect live AST hotspots across your indexed codebase.'
      : attentionReviews.length > 0
      ? `${attentionReviews.length} PR${attentionReviews.length === 1 ? '' : 's'} need${
          attentionReviews.length === 1 ? 's' : ''
        } a look today.`
      : 'All clear today — no risky PRs or rule violations waiting.';

  const edgeCount = targetRepo?.edgeCount ?? 0;
  const unprotectedList = hotspots?.unprotectedHotspots ?? [];
  const godList = hotspots?.godFunctions ?? [];
  const deadList = hotspots?.deadSymbols ?? [];

  return (
    <div className="flex-1 flex flex-col md:flex-row overflow-hidden bg-black text-[#f0f0f0]">
      {/* Left: PR list sidebar */}
      <aside className="w-full md:w-64 lg:w-72 border-b md:border-b-0 md:border-r border-white/[0.08] bg-[#030405] flex flex-col shrink-0 max-h-[38dvh] md:max-h-none">
        <div className="px-4 py-3 flex items-center justify-between border-b border-white/[0.06]">
          <button
            type="button"
            onClick={() => setSelectedId(null)}
            className="text-[11px] font-mono uppercase tracking-wider text-[#a1a4a5] hover:text-[#f0f0f0] transition-colors cursor-pointer"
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
            <p className="p-4 text-xs text-[#ff2047]">{error}</p>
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
                  ? 'clean'
                  : `${issueCount} issue${issueCount === 1 ? '' : 's'}`;

              return (
                <button
                  key={rev.id}
                  type="button"
                  onClick={() => setSelectedId(rev.id)}
                  className={`w-full flex items-center justify-between gap-2 px-4 py-3 text-left text-sm transition-colors cursor-pointer ${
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
                type="number"
                min={1}
                value={prNumber}
                onChange={(e) => setPrNumber(e.target.value)}
                placeholder="PR #"
                aria-label="Pull request number"
                className="flex-1 min-w-0 h-8 px-2.5 text-xs font-mono rounded-lg bg-[#0a0b0e] border border-white/[0.12] text-[#f0f0f0] placeholder:text-[#a1a4a5]/60 focus:outline-none focus:border-white/30"
              />
              <button
                type="submit"
                disabled={!prNumber || Boolean(runningJob)}
                className="resend-btn-primary h-8 px-3 rounded-lg disabled:opacity-45 text-xs font-medium shrink-0 inline-flex items-center gap-1.5 cursor-pointer"
              >
                {runningJob && <Loader2 className="w-3 h-3 animate-spin" />}
                Review
              </button>
            </form>
            {runError && (
              <p className="text-[11px] text-[#ff2047] truncate" title={runError}>
                {runError}
              </p>
            )}
          </div>
        )}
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
              {/* Editorial Header Row + Quick PR Review Form */}
              <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 pb-1">
                <div className="space-y-2">
                  <p className="text-[11px] font-mono uppercase tracking-wider text-[#a1a4a5]">
                    {todayLabel}
                    {targetRepo ? ` · ${targetRepo.owner}/${targetRepo.name}` : ''}
                  </p>
                  <h1 className="font-editorial text-4xl sm:text-5xl font-normal tracking-[-0.02em] leading-[1.02] bg-gradient-to-b from-white via-[#f0f2f5] to-[#9fa3a8] bg-clip-text text-transparent">
                    {greeting}
                    {userFirstName ? `, ${userFirstName}` : ''}
                  </h1>
                  <p className="text-sm text-[#a1a4a5] max-w-xl">{summaryLine}</p>
                </div>

                {targetRepo && (
                  <form
                    onSubmit={handleRunReview}
                    className="resend-card-obsidian rounded-xl p-2 flex items-center gap-2 w-full lg:w-auto shrink-0"
                  >
                    <input
                      type="number"
                      min={1}
                      value={prNumber}
                      onChange={(e) => setPrNumber(e.target.value)}
                      placeholder="Enter PR # (e.g. 42)"
                      aria-label="Quick pull request number"
                      className="h-9 w-full lg:w-48 px-3 text-xs font-mono rounded-lg bg-black border border-white/[0.1] text-[#f0f0f0] placeholder:text-[#a1a4a5]/60 focus:outline-none focus:border-white/30"
                    />
                    <button
                      type="submit"
                      disabled={!prNumber || Boolean(runningJob)}
                      className="resend-btn-primary h-9 px-4 rounded-lg disabled:opacity-45 text-xs font-medium inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                    >
                      {runningJob && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      Run review
                    </button>
                  </form>
                )}
              </header>

              {/* 4-Column KPI Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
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
                        onClick={() => setSelectedId(attentionReviews[0]!.id)}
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

                <div className="resend-card-obsidian rounded-2xl p-5 flex flex-col justify-between gap-4 transition-colors hover:border-white/[0.24]">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-mono uppercase tracking-wider text-[#a1a4a5]">
                      Analysis engine
                    </span>
                    <Cpu className="w-4 h-4 text-[#a1a4a5]" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-2xl font-normal tracking-tight font-mono text-[#f0f0f0]">
                      {edgeCount > 0 ? 'ts-morph' : 'Basic AST'}
                    </p>
                    <p className="text-xs font-mono text-[#a1a4a5] truncate">
                      {edgeCount > 0
                        ? `${edgeCount} verified edges`
                        : targetRepo?.lastIndexedSha
                        ? `sha ${targetRepo.lastIndexedSha.slice(0, 7)}`
                        : 'Pending index'}
                    </p>
                  </div>
                </div>
              </div>

              {/* 2-Column Main Intelligence Bento */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
                {/* Left: Architecture Radar */}
                <div className="lg:col-span-7 resend-card-obsidian rounded-2xl p-5 sm:p-6 flex flex-col">
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/[0.07]">
                    <div>
                      <h2 className="text-sm font-medium text-[#f0f0f0]">Architecture Radar</h2>
                      <p className="text-xs text-[#a1a4a5] mt-0.5">
                        Live static signals from your indexed PostgreSQL graph
                      </p>
                    </div>

                    <div className="flex items-center gap-1 rounded-lg border border-white/[0.09] bg-black p-1">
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
                            type="button"
                            onClick={() => setRadarTab(tab.id)}
                            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                              active
                                ? 'bg-white/[0.12] text-white'
                                : 'text-[#a1a4a5] hover:text-[#f0f0f0]'
                            }`}
                          >
                            <Icon className="w-3 h-3" />
                            <span>{tab.label}</span>
                            <span className="font-mono text-[10px] opacity-75">{tab.count}</span>
                          </button>
                        );
                      })}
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

                {/* Right: Recent Activity + Guard Setup & Policy */}
                <div className="lg:col-span-5 flex flex-col gap-5">
                  {reviews.length > 0 && (
                    <div className="resend-card-obsidian rounded-2xl p-5 space-y-3">
                      <div className="flex items-center justify-between">
                        <h2 className="text-sm font-medium text-[#f0f0f0]">Recent Activity</h2>
                        <span className="text-[11px] font-mono text-[#a1a4a5]">
                          Last {Math.min(reviews.length, 5)}
                        </span>
                      </div>
                      <div className="divide-y divide-white/[0.06]">
                        {reviews.slice(0, 5).map((rev) => {
                          const issueCount = rev._count?.issues ?? 0;
                          const r = typeof rev.riskScore === 'number' ? riskLabel(rev.riskScore) : null;
                          return (
                            <button
                              key={rev.id}
                              type="button"
                              onClick={() => setSelectedId(rev.id)}
                              className="w-full py-2.5 flex items-center justify-between gap-3 text-left hover:bg-white/[0.03] px-2 -mx-2 rounded-lg transition-colors cursor-pointer"
                            >
                              <div className="min-w-0">
                                <p className="font-mono text-xs text-[#f0f0f0]">
                                  PR #{rev.prNumber}
                                </p>
                                <p className="text-[11px] text-[#a1a4a5] truncate">
                                  {issueCount > 0
                                    ? `${issueCount} finding${issueCount === 1 ? '' : 's'}`
                                    : rev.status === 'completed'
                                    ? 'Clean'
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
                  )}

                  {/* Guard Setup & Policy */}
                  <div className="resend-card-obsidian rounded-2xl p-5 flex-1 flex flex-col justify-between gap-4">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <FileCode2 className="w-4 h-4 text-[#a1a4a5]" />
                          <h2 className="text-sm font-medium text-[#f0f0f0]">
                            Guard Setup &amp; Policy
                          </h2>
                        </div>
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-mono ${
                            targetRepo?.lastIndexedSha
                              ? 'border-[#46fea5]/30 bg-[#46fea5]/10 text-[#46fea5]'
                              : 'border-[#ffc53d]/30 bg-[#ffc53d]/10 text-[#ffc53d]'
                          }`}
                        >
                          <span
                            className={`size-1.5 rounded-full ${
                              targetRepo?.lastIndexedSha ? 'bg-[#46fea5]' : 'bg-[#ffc53d]'
                            }`}
                          />
                          {targetRepo?.lastIndexedSha ? 'Indexed' : 'Setup needed'}
                        </span>
                      </div>

                      <p className="text-xs leading-relaxed text-[#a1a4a5]">
                        Drop <span className="font-mono text-[#f0f0f0]">.cortexrc.json</span> on your
                        base branch to enforce layer boundaries and require tests on high-impact PRs.
                      </p>

                      <div className="rounded-xl border border-white/[0.08] bg-black overflow-hidden">
                        <div className="flex items-center justify-between px-3 py-2 border-b border-white/[0.06] text-[11px] font-mono text-[#a1a4a5]">
                          <span>.cortexrc.json</span>
                          <button
                            type="button"
                            onClick={handleCopyPolicy}
                            className="inline-flex items-center gap-1 text-[#a1a4a5] hover:text-[#f0f0f0] transition-colors cursor-pointer"
                          >
                            {copiedPolicy ? (
                              <>
                                <Check className="w-3 h-3 text-[#46fea5]" />
                                <span className="text-[#46fea5]">Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>
                        </div>
                        <pre className="p-3 font-mono text-[11px] leading-relaxed text-[#d4d8dd] overflow-x-auto">
                          {CORTEXRC_STARTER}
                        </pre>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={onNavigateRepos}
                      className="inline-flex items-center justify-between w-full rounded-xl border border-white/[0.1] bg-white/[0.03] px-3.5 py-2.5 text-xs font-medium text-[#f0f0f0] hover:bg-white/[0.08] transition-colors cursor-pointer"
                    >
                      <span>Manage repositories</span>
                      <ArrowRight className="w-3.5 h-3.5 text-[#a1a4a5]" />
                    </button>
                  </div>
                </div>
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
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h1 className="text-2xl font-editorial font-normal text-[#f0f0f0] tracking-tight">
                    Pull Request #{detail.prNumber}
                  </h1>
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
                <p className="text-sm text-[#a1a4a5]">{verdictLine}</p>
              </header>

              {/* 2. Changed & Affected Call Sites Table */}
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
                      {blastItems.length === 0 ? (
                        <tr>
                          <td className="py-4 px-6 text-[#f0f0f0] align-top">
                            {changedSymbols.length > 0 ? changedSymbols.join(', ') : '—'}
                          </td>
                          <td className="py-4 px-6 text-[#a1a4a5]">
                            No affected call sites recorded.
                          </td>
                        </tr>
                      ) : (
                        blastItems.map((item, idx) => {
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
                                {href ? (
                                  <a
                                    href={href}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1.5 text-[#70b8ff] hover:underline underline-offset-2"
                                  >
                                    <span>{label}</span>
                                    <ExternalLink className="w-3 h-3 opacity-70 shrink-0" />
                                  </a>
                                ) : (
                                  <span className="text-[#70b8ff]">{label}</span>
                                )}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* 3. Findings */}
              <div className="resend-card-obsidian rounded-2xl overflow-hidden">
                <div className="px-6 py-3.5 border-b border-white/[0.07] flex items-center justify-between">
                  <h2 className="text-[11px] font-mono font-medium uppercase tracking-wider text-[#a1a4a5]">
                    Findings
                  </h2>
                  <span className="text-[11px] font-mono text-[#a1a4a5]">
                    {sortedIssues.length}
                  </span>
                </div>
                {sortedIssues.length === 0 ? (
                  <p className="px-6 py-6 text-sm text-[#46fea5]">No findings reported.</p>
                ) : (
                  <div className="divide-y divide-white/[0.05]">
                    {sortedIssues.map((issue) => (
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
