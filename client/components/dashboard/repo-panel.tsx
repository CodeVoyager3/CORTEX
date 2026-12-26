'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { Loader2, Plus, Trash2, ExternalLink, RefreshCw, Copy, Check, FileCode2 } from 'lucide-react';
import { FaGithub } from 'react-icons/fa';
import { type ActivityItem } from './activity-feed';
import {
  type ApiRepo,
  indexRepo,
  getJob,
  listRepos,
  deleteRepo,
  getInstall,
} from '@/lib/api';

interface RepoPanelProps {
  onActivity?: (item: ActivityItem) => void;
  onReposChange?: (repos: ApiRepo[]) => void;
}

const CORTEXRC_STARTER = `{
  "rules": [
    {
      "from": "app/api-service",
      "disallowImport": "worker-service",
      "severity": "high"
    }
  ]
}`;

export function RepoPanel({ onReposChange }: RepoPanelProps) {
  const [repos, setRepos] = useState<ApiRepo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [showAdd, setShowAdd] = useState(false);
  const [repoInput, setRepoInput] = useState('');
  const [indexJob, setIndexJob] = useState<{ jobId: string; label: string } | null>(null);
  const [indexError, setIndexError] = useState<string | null>(null);
  const [indexNotice, setIndexNotice] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [installUrl, setInstallUrl] = useState<string | null>(null);
  const [installConnected, setInstallConnected] = useState(false);
  const [copiedPolicy, setCopiedPolicy] = useState(false);

  const handleCopyPolicy = async () => {
    try {
      await navigator.clipboard.writeText(CORTEXRC_STARTER);
      setCopiedPolicy(true);
      setTimeout(() => setCopiedPolicy(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  const onReposChangeRef = useRef(onReposChange);
  useEffect(() => {
    onReposChangeRef.current = onReposChange;
  }, [onReposChange]);

  const loadRepos = useCallback(async () => {
    try {
      setError(null);
      const data = await listRepos();
      setRepos(data);
      onReposChangeRef.current?.(data);
    } catch (err) {
      setError(
        err instanceof TypeError
          ? 'Could not reach the server. Please try again.'
          : err instanceof Error
          ? err.message
          : 'Failed to load repositories.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    listRepos()
      .then((data) => {
        if (!mounted) return;
        setError(null);
        setRepos(data);
        onReposChangeRef.current?.(data);
      })
      .catch((err) => {
        if (!mounted) return;
        setError(
          err instanceof TypeError
            ? 'Could not reach the server. Please try again.'
            : err instanceof Error
            ? err.message
            : 'Failed to load repositories.',
        );
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    getInstall()
      .then((res) => {
        if (!mounted) return;
        if (res.configured && res.installUrl) setInstallUrl(res.installUrl);
        setInstallConnected(Boolean(res.connected));
      })
      .catch(() => {});

    return () => {
      mounted = false;
    };
  }, []);

  const startIndex = async (target: string) => {
    if (!target || indexJob) return;
    setIndexError(null);
    setIndexNotice(null);
    try {
      const res = await indexRepo(target);
      const label = `${res.repository.owner}/${res.repository.name}`;
      setIndexJob({ jobId: res.jobId, label });
      setIndexNotice(`Indexing ${label}…`);
      setRepoInput('');
    } catch (err) {
      setIndexError(err instanceof Error ? err.message : 'Failed to queue indexing.');
    }
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    await startIndex(repoInput.trim());
  };

  useEffect(() => {
    if (!indexJob) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const poll = async () => {
      try {
        const job = await getJob('rag', indexJob.jobId);
        if (cancelled) return;
        if (job.state === 'completed') {
          setIndexNotice(`Indexed ${indexJob.label}.`);
          setIndexJob(null);
          setShowAdd(false);
          void loadRepos();
          return;
        }
        if (job.state === 'failed') {
          setIndexError(job.failedReason ?? 'Indexing failed.');
          setIndexNotice(null);
          setIndexJob(null);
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
  }, [indexJob, loadRepos]);

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    setError(null);
    try {
      await deleteRepo(id);
      const next = repos.filter((r) => r.id !== id);
      setRepos(next);
      onReposChangeRef.current?.(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete repository.');
    } finally {
      setDeletingId(null);
    }
  };

  const isGithubConnected = installConnected || repos.some((r) => Boolean(r.installationId));

  return (
    <div className="relative flex-1 overflow-y-auto scrollbar-hide bg-black text-[#f0f0f0]">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-[300px] resend-spotlight"
      />

      <div className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-7 animate-fade-in">
        {/* Title + single primary specular button */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1.5">
            <h1 className="font-editorial text-4xl font-normal tracking-[-0.02em] bg-gradient-to-b from-white via-[#f0f2f5] to-[#9fa3a8] bg-clip-text text-transparent">
              Repositories
            </h1>
            <p className="text-sm text-[#a1a4a5]">
              Manage indexed codebases, symbol edge engines, and GitHub App webhooks.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setShowAdd((v) => !v);
              setIndexError(null);
            }}
            className="resend-btn-primary focus-ring h-9 inline-flex items-center gap-1.5 px-4 rounded-xl text-xs font-medium cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add repository
          </button>
        </div>

        {/* One-line GitHub App status */}
        {installUrl && (
          <div className="resend-card-obsidian flex items-center justify-between gap-3 px-4 py-3 rounded-xl text-xs text-[#a1a4a5]">
            <span className="inline-flex items-center gap-2.5 min-w-0 truncate">
              <FaGithub className="w-4 h-4 text-[#f0f0f0] shrink-0" />
              {isGithubConnected
                ? 'GitHub App connected for automatic PR reviews.'
                : 'Install the GitHub App for automatic PR reviews.'}
            </span>
            <a
              href={installUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="focus-ring rounded-md px-1 inline-flex items-center gap-1 font-medium text-[#f0f0f0] hover:underline shrink-0"
            >
              {isGithubConnected ? 'Configure' : 'Install'}
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        )}

        {/* Inline Add Repository form */}
        {showAdd && (
          <form onSubmit={handleAdd} className="resend-card-obsidian space-y-2 p-4 rounded-2xl">
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                value={repoInput}
                onChange={(e) => setRepoInput(e.target.value)}
                placeholder="owner/repo or https://github.com/owner/repo"
                aria-label="GitHub repository"
                disabled={Boolean(indexJob)}
                className="flex-1 h-9 px-3 rounded-lg bg-black border border-white/[0.12] text-sm font-mono text-[#f0f0f0] placeholder:text-[#a1a4a5] focus-ring"
              />
              <button
                type="submit"
                disabled={!repoInput.trim() || Boolean(indexJob)}
                className="resend-btn-primary focus-ring h-9 px-5 rounded-lg disabled:opacity-45 text-xs font-medium inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
              >
                {indexJob && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {indexJob ? 'Indexing…' : 'Index'}
              </button>
            </div>
          </form>
        )}

        {indexError && (
          <p role="alert" className="text-xs text-[#ff2047]">
            {indexError}
          </p>
        )}
        {indexNotice && !indexError && (
          <p role="status" aria-live="polite" className="text-xs text-[#a1a4a5] flex items-center gap-2">
            {indexJob && <Loader2 className="w-3.5 h-3.5 animate-spin text-[#70b8ff]" />}
            {indexNotice}
          </p>
        )}
        {error && (
          <p role="alert" className="text-xs text-[#ff2047]">
            {error}
          </p>
        )}

        {/* Repository cards */}
        <div className="space-y-3">
          {loading ? (
            <div className="py-8 flex items-center gap-2 text-sm text-[#a1a4a5]">
              <Loader2 className="w-4 h-4 animate-spin" />
              Loading repositories…
            </div>
          ) : repos.length === 0 ? (
            <div className="resend-card-obsidian py-14 text-sm text-[#a1a4a5] text-center rounded-2xl border-dashed">
              No repositories indexed yet.
            </div>
          ) : (
            repos.map((repo) => {
              const edges = repo.edgeCount ?? 0;
              const isIndexingThis = indexJob?.label === `${repo.owner}/${repo.name}`;
              return (
                <div
                  key={repo.id}
                  className="resend-card-obsidian p-5 rounded-2xl flex items-center justify-between gap-4 transition-colors hover:border-white/[0.26]"
                >
                  <div className="min-w-0 space-y-2">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          repo.lastIndexedSha ? 'bg-[#46fea5]' : 'bg-[#ffc53d]'
                        }`}
                      />
                      <a
                        href={`https://github.com/${repo.owner}/${repo.name}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="focus-ring rounded font-mono text-sm font-medium text-[#f0f0f0] hover:underline break-all"
                      >
                        {repo.owner}/{repo.name}
                      </a>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-mono ${
                          edges > 0
                            ? 'border-[#46fea5]/30 bg-[#46fea5]/10 text-[#46fea5]'
                            : 'border-[#70b8ff]/30 bg-[#70b8ff]/10 text-[#70b8ff]'
                        }`}
                      >
                        {edges > 0 ? `ts-morph · ${edges} edges` : 'basic AST'}
                      </span>
                    </div>
                    <p className="text-xs font-mono text-[#a1a4a5] pl-4.5">
                      {repo.lastIndexedSha ? repo.lastIndexedSha.slice(0, 7) : 'not indexed'}
                      {' · '}
                      {repo.fileCount} files
                      {' · '}
                      {repo.chunkCount} symbols
                      {' · '}
                      {repo.reviewCount} review{repo.reviewCount === 1 ? '' : 's'}
                    </p>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => void startIndex(`${repo.owner}/${repo.name}`)}
                      disabled={Boolean(indexJob)}
                      title="Re-index repository"
                      aria-label={`Re-index ${repo.owner}/${repo.name}`}
                      className="focus-ring min-h-[40px] min-w-[40px] sm:min-h-0 sm:min-w-0 inline-flex items-center justify-center p-2 rounded-lg text-[#a1a4a5] hover:text-[#f0f0f0] hover:bg-white/[0.08] disabled:opacity-40 transition-colors cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isIndexingThis ? 'animate-spin' : ''}`} />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(repo.id)}
                      disabled={deletingId === repo.id}
                      aria-label={`Delete ${repo.owner}/${repo.name}`}
                      className="focus-ring min-h-[40px] min-w-[40px] sm:min-h-0 sm:min-w-0 inline-flex items-center justify-center p-2 rounded-lg text-[#a1a4a5] hover:text-[#ff2047] hover:bg-[#ff2047]/10 transition-colors cursor-pointer"
                    >
                      {deletingId === repo.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Guard Setup & Policy card (.cortexrc.json) */}
        <div className="resend-card-obsidian rounded-2xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <FileCode2 className="w-4 h-4 text-[#a1a4a5]" />
              <h2 className="text-sm font-medium text-[#f0f0f0]">Guard Setup &amp; Policy</h2>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#46fea5]/30 bg-[#46fea5]/10 px-2.5 py-0.5 text-[10px] font-mono text-[#46fea5]">
              Base branch enforced
            </span>
          </div>

          <p className="text-xs leading-relaxed text-[#a1a4a5]">
            Add <span className="font-mono text-[#f0f0f0]">.cortexrc.json</span> to your default branch
            to block disallowed imports deterministically during every PR review. Rules are always
            loaded from the base branch.
          </p>

          <div className="rounded-xl border border-white/[0.08] bg-black overflow-hidden">
            <div className="flex items-center justify-between px-3.5 py-2 border-b border-white/[0.06] text-[11px] font-mono text-[#a1a4a5]">
              <span>.cortexrc.json</span>
              <button
                type="button"
                onClick={handleCopyPolicy}
                className="focus-ring rounded px-1.5 py-0.5 inline-flex items-center gap-1.5 text-[#a1a4a5] hover:text-[#f0f0f0] transition-colors cursor-pointer"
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
            <pre className="p-4 font-mono text-[11.5px] leading-relaxed text-[#d4d8dd] overflow-x-auto">
              {CORTEXRC_STARTER}
            </pre>
          </div>
        </div>

        {/* How it works strip */}
        {!loading && repos.length <= 3 && (
          <div className="resend-card-obsidian rounded-2xl p-6 space-y-4">
            <p className="text-[11px] font-mono uppercase tracking-wider text-[#a1a4a5]">
              How CORTEX guards your PRs
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 text-xs text-[#a1a4a5]">
              <div className="space-y-1.5">
                <p className="font-mono font-medium text-[#f0f0f0]">1. Index &amp; connect</p>
                <p className="leading-relaxed">
                  Adds TypeScript/JavaScript symbol edges from your repo&apos;s tsconfig.
                </p>
              </div>
              <div className="space-y-1.5">
                <p className="font-mono font-medium text-[#f0f0f0]">2. Open a PR</p>
                <p className="leading-relaxed">
                  Analyzes exact base and head commits against `.cortexrc.json` rules.
                </p>
              </div>
              <div className="space-y-1.5">
                <p className="font-mono font-medium text-[#f0f0f0]">3. Get impact report</p>
                <p className="leading-relaxed">
                  Posts risk score, affected `file:line` callers, and missing test warnings.
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
