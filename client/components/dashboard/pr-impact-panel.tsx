'use client';

import { useState, useEffect, useCallback } from 'react';
import { Loader2, GitPullRequest, ShieldAlert, CheckCircle2, AlertCircle, RefreshCw, Play } from 'lucide-react';
import {
  listReviews,
  getReview,
  getJob,
  triggerReview,
  type ApiRepo,
  type ReviewListItem,
  type ReviewDetail,
} from '@/lib/api';
import { type ActivityItem } from './activity-feed';

interface PRImpactPanelProps {
  activeRepo?: ApiRepo;
  repos: ApiRepo[];
  onActivity: (item: ActivityItem) => void;
  onNavigateRepos: () => void;
}

const statusStyles: Record<string, { label: string; cls: string }> = {
  completed: {
    label: 'Completed',
    cls: 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/25',
  },
  pending: {
    label: 'Running',
    cls: 'text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-500/10 border-amber-200 dark:border-amber-500/25',
  },
  failed: {
    label: 'Failed',
    cls: 'text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-500/10 border-red-200 dark:border-red-500/25',
  },
};

const severityStyles: Record<string, string> = {
  critical: 'text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-500/15 border-red-200 dark:border-red-500/30',
  high: 'text-orange-700 dark:text-orange-300 bg-orange-50 dark:bg-orange-500/15 border-orange-200 dark:border-orange-500/30',
  medium: 'text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-500/15 border-amber-200 dark:border-amber-500/30',
  low: 'text-neutral-700 dark:text-neutral-300 bg-neutral-100 dark:bg-neutral-800 border-neutral-200 dark:border-neutral-700',
};

const severityOrder: Record<string, number> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
};

function formatDate(iso: string): string {
  return new Date(iso).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function PRImpactPanel({
  activeRepo,
  repos,
  onActivity,
  onNavigateRepos,
}: PRImpactPanelProps) {
  const [reviews, setReviews] = useState<ReviewListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<ReviewDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const [prNumber, setPrNumber] = useState('');
  const [runningJob, setRunningJob] = useState<{ jobId: string; prNumber: number } | null>(null);
  const [runState, setRunState] = useState<'idle' | 'running' | 'success' | 'error'>('idle');
  const [runMessage, setRunMessage] = useState('');

  const loadReviews = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await listReviews(activeRepo?.id);
      setReviews(data);
      setSelectedId((prev) => (prev && data.some((r) => r.id === prev) ? prev : data[0]?.id ?? null));
    } catch (err) {
      setError(
        err instanceof TypeError
          ? 'Could not reach the API server. Please try again.'
          : err instanceof Error
          ? err.message
          : 'Failed to load PR reviews',
      );
    } finally {
      setLoading(false);
    }
  }, [activeRepo?.id]);

  useEffect(() => {
    void loadReviews();
  }, [loadReviews]);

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
    const targetRepo = activeRepo ?? repos[0];
    const num = Number(prNumber);
    if (!targetRepo || !Number.isInteger(num) || num <= 0 || runState === 'running') return;

    setRunState('running');
    setRunMessage(`Queueing impact analysis for ${targetRepo.owner}/${targetRepo.name}#${num}…`);

    try {
      const res = await triggerReview(targetRepo.owner, targetRepo.name, num);
      setRunningJob({ jobId: res.jobId, prNumber: num });
      onActivity({
        id: crypto.randomUUID(),
        query: `Reviewed PR #${num} on ${targetRepo.owner}/${targetRepo.name}`,
        type: 'dependency',
        time: 'just now',
      });
    } catch (err) {
      setRunState('error');
      setRunMessage(err instanceof Error ? err.message : 'Failed to queue PR review.');
    }
  };

  useEffect(() => {
    if (!runningJob || runState !== 'running') return;
    const interval = setInterval(async () => {
      try {
        const job = await getJob('review', runningJob.jobId);
        if (job.state === 'completed') {
          setRunState('success');
          setRunMessage(`PR #${runningJob.prNumber} analysis completed.`);
          setPrNumber('');
          setRunningJob(null);
          void loadReviews();
        } else if (job.state === 'failed') {
          setRunState('error');
          setRunMessage(job.failedReason ?? 'PR review failed.');
          setRunningJob(null);
        } else {
          setRunMessage(`Analyzing PR #${runningJob.prNumber} (diff, blast radius, rules)…`);
        }
      } catch {
        // transient error — keep polling
      }
    }, 2000);
    return () => clearInterval(interval);
  }, [runningJob, runState, loadReviews]);

  const totalIssues = reviews.reduce((sum, r) => sum + (r._count?.issues ?? 0), 0);
  const completedCount = reviews.filter((r) => r.status === 'completed').length;
  const sortedIssues = detail
    ? [...detail.issues].sort(
        (a, b) => (severityOrder[a.severity] ?? 9) - (severityOrder[b.severity] ?? 9),
      )
    : [];

  const targetRepo = activeRepo ?? repos[0];
  const hasTsMorphEdges = (targetRepo?.edgeCount ?? 0) > 0;

  return (
    <div className="flex-1 flex flex-col overflow-hidden animate-fade-in">
      {/* Header */}
      <div className="px-4 sm:px-6 lg:px-7 py-4 border-b border-neutral-200 dark:border-neutral-800/80 flex flex-wrap items-center justify-between gap-3 shrink-0 bg-white dark:bg-neutral-950">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-orange-500/10 border border-orange-500/20 flex items-center justify-center shrink-0">
            <GitPullRequest className="w-4 h-4 text-orange-500" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-sm font-bold text-neutral-900 dark:text-neutral-100 tracking-tight">
                PR Impact Feed
              </h1>
              {targetRepo && (
                <span
                  className={`text-[10px] font-mono px-2 py-0.5 rounded-full border ${
                    hasTsMorphEdges
                      ? 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/25 text-emerald-700 dark:text-emerald-300'
                      : 'bg-neutral-100 dark:bg-neutral-800 border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300'
                  }`}
                >
                  {hasTsMorphEdges
                    ? `ts-morph · ${targetRepo.edgeCount} verified edges`
                    : 'basic AST mode'}
                </span>
              )}
            </div>
            <p className="text-xs text-neutral-600 dark:text-neutral-300 truncate">
              {targetRepo
                ? `Blast-radius checks & .cortexrc.json guardrails for ${targetRepo.owner}/${targetRepo.name}`
                : 'Automated PR blast-radius and architecture guardrail checks'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {targetRepo && (
            <form onSubmit={handleRunReview} className="flex items-center gap-1.5">
              <input
                type="number"
                min={1}
                value={prNumber}
                onChange={(e) => setPrNumber(e.target.value)}
                placeholder="PR #"
                aria-label="Pull Request Number"
                className="w-20 h-8 px-2.5 text-xs font-mono rounded-md bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-1 focus:ring-orange-500"
              />
              <button
                type="submit"
                disabled={!prNumber || runState === 'running'}
                className="h-8 inline-flex items-center gap-1.5 px-3 rounded-md bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white text-xs font-semibold transition-colors"
              >
                {runState === 'running' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Play className="w-3 h-3" />
                )}
                Review PR
              </button>
            </form>
          )}
          <button
            type="button"
            onClick={() => void loadReviews()}
            className="h-8 inline-flex items-center gap-1.5 px-2.5 rounded-md border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 hover:bg-neutral-50 dark:hover:bg-neutral-800 text-xs text-neutral-700 dark:text-neutral-200 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* Inline run status banner */}
      {runState !== 'idle' && runMessage && (
        <div
          className={`px-4 sm:px-6 lg:px-7 py-2 text-xs border-b shrink-0 flex items-center gap-2 ${
            runState === 'error'
              ? 'bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-900/40 text-red-700 dark:text-red-300'
              : runState === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900/40 text-emerald-700 dark:text-emerald-300'
              : 'bg-orange-50 dark:bg-orange-950/20 border-orange-200 dark:border-orange-900/40 text-orange-700 dark:text-orange-300'
          }`}
        >
          {runState === 'running' && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
          {runState === 'success' && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
          {runState === 'error' && <AlertCircle className="w-3.5 h-3.5 shrink-0" />}
          <span>{runMessage}</span>
        </div>
      )}

      {/* Summary strip */}
      <div className="px-4 sm:px-6 lg:px-7 py-3 border-b border-neutral-100 dark:border-neutral-800/60 grid grid-cols-3 gap-3 shrink-0 bg-neutral-50/60 dark:bg-neutral-900/20">
        <div>
          <p className="text-[10px] font-mono uppercase tracking-wider text-neutral-600 dark:text-neutral-300">
            PRs Reviewed
          </p>
          <p className="text-base font-bold text-neutral-900 dark:text-neutral-100 font-mono">
            {reviews.length}
          </p>
        </div>
        <div>
          <p className="text-[10px] font-mono uppercase tracking-wider text-neutral-600 dark:text-neutral-300">
            Completed Runs
          </p>
          <p className="text-base font-bold text-emerald-600 dark:text-emerald-400 font-mono">
            {completedCount}
          </p>
        </div>
        <div>
          <p className="text-[10px] font-mono uppercase tracking-wider text-neutral-600 dark:text-neutral-300">
            Findings Caught
          </p>
          <p className="text-base font-bold text-orange-600 dark:text-orange-400 font-mono">
            {totalIssues}
          </p>
        </div>
      </div>

      {/* Main content */}
      <div className="flex-1 overflow-y-auto xl:overflow-hidden scrollbar-hide bg-white dark:bg-neutral-950">
        {loading ? (
          <div className="h-full min-h-[300px] flex flex-col items-center justify-center gap-2 text-neutral-600 dark:text-neutral-300 text-sm">
            <Loader2 className="w-5 h-5 animate-spin text-orange-500" />
            Loading PR impact reports…
          </div>
        ) : error ? (
          <div className="p-6">
            <div className="p-4 rounded-xl border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 text-red-700 dark:text-red-300 text-sm">
              {error}
            </div>
          </div>
        ) : reviews.length === 0 ? (
          <div className="h-full min-h-[340px] flex flex-col items-center justify-center gap-3 px-6 text-center">
            <div className="w-12 h-12 rounded-xl bg-orange-500/10 border border-orange-500/20 flex items-center justify-center">
              <ShieldAlert className="w-6 h-6 text-orange-500" />
            </div>
            <h2 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
              No PR impact reviews yet
            </h2>
            <p className="text-xs text-neutral-600 dark:text-neutral-300 max-w-md leading-relaxed">
              {repos.length === 0
                ? 'Connect and index a GitHub repository first, then trigger a PR review or let GitHub webhooks run automatically.'
                : 'Enter a PR number above to run blast-radius & .cortexrc.json checks, or open a pull request with the GitHub App installed.'}
            </p>
            {repos.length === 0 && (
              <button
                type="button"
                onClick={onNavigateRepos}
                className="mt-1 px-3.5 py-2 rounded-lg bg-orange-500 hover:bg-orange-600 text-white text-xs font-semibold transition-colors"
              >
                Go to Repositories &amp; Rules
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-3 min-h-full xl:h-full">
            {/* Left: Review list */}
            <div className="xl:border-r border-b xl:border-b-0 border-neutral-200 dark:border-neutral-800/80 xl:overflow-y-auto scrollbar-hide divide-y divide-neutral-100 dark:divide-neutral-800/60">
              {reviews.map((rev) => {
                const isSelected = rev.id === selectedId;
                const st = statusStyles[rev.status] ?? {
                  label: rev.status,
                  cls: 'text-neutral-600 dark:text-neutral-300 bg-neutral-100 dark:bg-neutral-800 border-neutral-200 dark:border-neutral-700',
                };
                const repoLabel = rev.repository ? `${rev.repository.owner}/${rev.repository.name}` : '';
                const issueCount = rev._count?.issues ?? 0;

                return (
                  <button
                    key={rev.id}
                    type="button"
                    onClick={() => setSelectedId(rev.id)}
                    className={`w-full text-left px-4 sm:px-5 py-3.5 transition-colors flex flex-col gap-1.5 ${
                      isSelected
                        ? 'bg-orange-500/8 dark:bg-orange-500/10 border-l-2 border-l-orange-500'
                        : 'hover:bg-neutral-50 dark:hover:bg-neutral-900/50 border-l-2 border-l-transparent'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-sm font-bold text-neutral-900 dark:text-neutral-100">
                        PR #{rev.prNumber}
                      </span>
                      <span className={`text-[10px] font-medium px-2 py-0.5 rounded-full border ${st.cls}`}>
                        {st.label}
                      </span>
                    </div>
                    {repoLabel && (
                      <p className="text-xs font-mono text-neutral-600 dark:text-neutral-300 truncate">
                        {repoLabel}
                      </p>
                    )}
                    <div className="flex items-center justify-between text-[11px] text-neutral-500 dark:text-neutral-400">
                      <span>
                        {issueCount} finding{issueCount === 1 ? '' : 's'}
                      </span>
                      <span>{formatDate(rev.createdAt)}</span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Right: Selected review detail */}
            <div className="xl:col-span-2 p-4 sm:p-6 xl:overflow-y-auto scrollbar-hide">
              {detailLoading ? (
                <div className="flex items-center gap-2 text-sm text-neutral-600 dark:text-neutral-300">
                  <Loader2 className="w-4 h-4 animate-spin text-orange-500" />
                  Loading findings…
                </div>
              ) : !detail ? (
                <p className="text-sm text-neutral-600 dark:text-neutral-300">
                  Select a PR review on the left to inspect its findings.
                </p>
              ) : (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-neutral-100 dark:border-neutral-800/60">
                    <div>
                      <h2 className="text-base font-bold font-mono text-neutral-900 dark:text-neutral-100">
                        {detail.repository ? `${detail.repository.owner}/${detail.repository.name}` : 'Repository'} · PR #{detail.prNumber}
                      </h2>
                      <p className="text-xs text-neutral-600 dark:text-neutral-300 mt-0.5">
                        Reviewed {formatDate(detail.createdAt)} · {sortedIssues.length} finding{sortedIssues.length === 1 ? '' : 's'}
                      </p>
                    </div>
                  </div>

                  {sortedIssues.length === 0 ? (
                    <div className="p-5 rounded-xl border border-emerald-200 dark:border-emerald-500/25 bg-emerald-50/60 dark:bg-emerald-500/5 flex items-center gap-3 text-emerald-800 dark:text-emerald-300 text-sm">
                      <CheckCircle2 className="w-5 h-5 shrink-0" />
                      No breaking issues, rule violations, or untested blast-radius warnings reported on this PR.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {sortedIssues.map((issue) => (
                        <div
                          key={issue.id}
                          className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-900/40 space-y-2"
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`text-[10px] font-mono font-semibold uppercase px-2 py-0.5 rounded border ${
                                severityStyles[issue.severity] ?? severityStyles.low
                              }`}
                            >
                              {issue.severity}
                            </span>
                            <code className="text-xs font-mono text-neutral-800 dark:text-neutral-200 break-all">
                              {issue.filePath}:{issue.lineNumber}
                            </code>
                          </div>
                          <p className="text-xs sm:text-sm text-neutral-700 dark:text-neutral-200 leading-relaxed">
                            {issue.description}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
