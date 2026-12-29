'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { Loader2, Plus, Trash2, ExternalLink, RefreshCw, Copy, Check, FileCode2 } from 'lucide-react';
import { FaGithub } from 'react-icons/fa';
import { type ActivityItem } from './activity-feed';
import {
  type ApiRepo,
  type InstallInfo,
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
  const [installStatus, setInstallStatus] = useState<InstallInfo['status']>('unknown');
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
        setInstallStatus(res.status);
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

  return (
    <div className="relative flex-1 overflow-y-auto scrollbar-hide bg-[#F1EEE7] text-[#232323]">
      <div className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-6 animate-fade-in">
        {/* Title + dark architectural primary button */}
        <div className="flex flex-wrap items-end justify-between gap-4 pb-5 border-b border-[#232323]/[0.14]">
          <div className="space-y-1.5">
            <p className="font-mono text-[10.5px] uppercase tracking-[0.1em] text-[#5B5A56]">
              WORKSPACE / REPOSITORIES
            </p>
            <h1 className="font-sans text-3xl sm:text-4xl font-medium tracking-[-0.03em] text-[#232323]">
              Repositories
            </h1>
            <p className="text-sm text-[#5B5A56]">
              Manage indexed codebases, symbol edge engines, and GitHub App webhooks.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setShowAdd((v) => !v);
              setIndexError(null);
            }}
            className="ca-focus h-10 inline-flex items-center gap-2 px-4 rounded-[4px] bg-[#191919] text-[#F1EEE7] hover:bg-[#2B2B2B] font-mono text-[11px] uppercase tracking-[0.06em] transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-[#FF9100]" />
            Add repository
          </button>
        </div>

        {/* One-line GitHub App status */}
        {installUrl && (
          <div className="bg-[#F7F5F0] border border-[#232323]/[0.14] flex items-center justify-between gap-3 px-4 py-3 rounded-[5px] text-xs text-[#5B5A56]">
            <span className="inline-flex items-center gap-2.5 min-w-0 truncate">
              <FaGithub className="w-4 h-4 text-[#232323] shrink-0" />
              {installStatus === 'installed'
                ? 'GitHub App connected for automatic PR reviews.'
                : installStatus === 'not_installed'
                ? 'Choose which repositories Cortex reviews automatically.'
                : 'GitHub App'}
            </span>
            <a
              href={installUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="ca-focus rounded-[3px] px-1.5 py-0.5 inline-flex items-center gap-1 font-mono text-[11px] uppercase tracking-[0.05em] font-medium text-[#232323] hover:text-[#D94826] transition-colors shrink-0"
            >
              {installStatus === 'not_installed' ? 'Choose repositories' : 'Manage on GitHub'}
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        )}

        {/* Inline Add Repository form */}
        {showAdd && (
          <form onSubmit={handleAdd} className="bg-[#F7F5F0] border border-[#232323]/[0.2] space-y-2 p-4 rounded-[5px]">
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                value={repoInput}
                onChange={(e) => setRepoInput(e.target.value)}
                placeholder="owner/repo or https://github.com/owner/repo"
                aria-label="GitHub repository"
                disabled={Boolean(indexJob)}
                className="ca-focus flex-1 h-10 px-3 rounded-[4px] bg-[#F1EEE7] border border-[#232323]/20 text-sm font-mono text-[#232323] placeholder:text-[#7A766E]"
              />
              <button
                type="submit"
                disabled={!repoInput.trim() || Boolean(indexJob)}
                className="ca-focus h-10 px-5 rounded-[4px] bg-[#191919] text-[#F1EEE7] hover:bg-[#2B2B2B] disabled:opacity-45 font-mono text-[11px] uppercase tracking-[0.06em] inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors cursor-pointer"
              >
                {indexJob && <Loader2 className="w-3.5 h-3.5 animate-spin text-[#FF9100]" />}
                {indexJob ? 'Indexing…' : 'Index'}
              </button>
            </div>
          </form>
        )}

        {indexError && (
          <p role="alert" className="text-xs font-mono text-[#B82914]">
            {indexError}
          </p>
        )}
        {indexNotice && !indexError && (
          <p role="status" aria-live="polite" className="text-xs font-mono text-[#5B5A56] flex items-center gap-2">
            {indexJob && <Loader2 className="w-3.5 h-3.5 animate-spin text-[#B45309]" />}
            {indexNotice}
          </p>
        )}
        {error && (
          <p role="alert" className="text-xs font-mono text-[#B82914]">
            {error}
          </p>
        )}

        {/* Repository cards */}
        <div className="space-y-3">
          {loading ? (
            <div className="py-8 flex items-center gap-2 text-sm text-[#5B5A56]">
              <Loader2 className="w-4 h-4 animate-spin" />
              Loading repositories…
            </div>
          ) : repos.length === 0 ? (
            <div className="bg-[#F7F5F0] border border-dashed border-[#232323]/25 py-14 text-sm text-[#5B5A56] text-center rounded-[5px]">
              No repositories indexed yet.
            </div>
          ) : (
            repos.map((repo) => {
              const edges = repo.edgeCount ?? 0;
              const isIndexingThis = indexJob?.label === `${repo.owner}/${repo.name}`;
              return (
                <div
                  key={repo.id}
                  className="bg-[#F7F5F0] border border-[#232323]/[0.14] hover:border-[#232323]/35 p-5 rounded-[5px] flex items-center justify-between gap-4 transition-colors"
                >
                  <div className="min-w-0 space-y-2">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          repo.lastIndexedSha ? 'bg-[#1F6340]' : 'bg-[#B45309]'
                        }`}
                      />
                      <a
                        href={`https://github.com/${repo.owner}/${repo.name}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="ca-focus rounded-[3px] font-mono text-sm font-medium text-[#232323] hover:text-[#D94826] hover:underline break-all"
                      >
                        {repo.owner}/{repo.name}
                      </a>
                      <span
                        className={`rounded-[3px] border px-2 py-0.5 text-[10px] font-mono uppercase tracking-[0.04em] ${
                          edges > 0
                            ? 'border-[#1F6340]/30 bg-[#E6F5EC] text-[#1F6340]'
                            : 'border-[#1D4E89]/30 bg-[#E8F0FA] text-[#1D4E89]'
                        }`}
                      >
                        {edges > 0 ? `ts-morph · ${edges} edges` : 'basic AST'}
                      </span>
                    </div>
                    <p className="text-xs font-mono text-[#5B5A56] pl-4.5">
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
                      className="ca-focus min-h-[40px] min-w-[40px] sm:min-h-0 sm:min-w-0 inline-flex items-center justify-center p-2 rounded-[4px] text-[#5B5A56] hover:text-[#232323] hover:bg-[#E6E2D8] disabled:opacity-40 transition-colors cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isIndexingThis ? 'animate-spin' : ''}`} />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(repo.id)}
                      disabled={deletingId === repo.id}
                      aria-label={`Delete ${repo.owner}/${repo.name}`}
                      className="ca-focus min-h-[40px] min-w-[40px] sm:min-h-0 sm:min-w-0 inline-flex items-center justify-center p-2 rounded-[4px] text-[#5B5A56] hover:text-[#B82914] hover:bg-[#FDECE8] transition-colors cursor-pointer"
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
        <div className="bg-[#F7F5F0] border border-[#232323]/[0.14] rounded-[5px] p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <FileCode2 className="w-4 h-4 text-[#232323]" />
              <h2 className="text-sm font-medium text-[#232323]">Guard Setup &amp; Policy</h2>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-[3px] border border-[#1F6340]/30 bg-[#E6F5EC] px-2.5 py-0.5 text-[10px] font-mono uppercase tracking-[0.04em] text-[#1F6340]">
              Base branch enforced
            </span>
          </div>

          <p className="text-xs leading-relaxed text-[#5B5A56]">
            Add <span className="font-mono text-[#232323]">.cortexrc.json</span> to your default branch
            to block disallowed imports deterministically during every PR review. Rules are always
            loaded from the base branch.
          </p>

          <div className="rounded-[5px] border border-black/15 bg-[#191919] text-[#F1EEE7] overflow-hidden">
            <div className="flex items-center justify-between px-3.5 py-2 border-b border-white/[0.08] text-[11px] font-mono text-[#B5B3AC] bg-[#232323]">
              <span>.cortexrc.json</span>
              <button
                type="button"
                onClick={handleCopyPolicy}
                className="ca-focus rounded-[3px] px-1.5 py-0.5 inline-flex items-center gap-1.5 text-[#DEDEDE] hover:text-white transition-colors cursor-pointer"
              >
                {copiedPolicy ? (
                  <>
                    <Check className="w-3 h-3 text-[#4ADE80]" />
                    <span className="text-[#4ADE80]">Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            </div>
            <pre className="p-4 font-mono text-[11.5px] leading-relaxed text-[#E5E1D8] overflow-x-auto">
              {CORTEXRC_STARTER}
            </pre>
          </div>
        </div>

        {/* How it works strip */}
        {!loading && repos.length <= 3 && (
          <div className="bg-[#F7F5F0] border border-[#232323]/[0.14] rounded-[5px] p-6 space-y-4">
            <p className="text-[11px] font-mono uppercase tracking-[0.08em] text-[#5B5A56]">
              How CORTEX guards your PRs
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 text-xs text-[#5B5A56]">
              <div className="space-y-1.5">
                <p className="font-mono font-medium text-[#232323]">
                  <span className="text-[#D94826] mr-1.5">01</span>Index &amp; connect
                </p>
                <p className="leading-relaxed">
                  Adds TypeScript/JavaScript symbol edges from your repo&apos;s tsconfig.
                </p>
              </div>
              <div className="space-y-1.5">
                <p className="font-mono font-medium text-[#232323]">
                  <span className="text-[#D94826] mr-1.5">02</span>Open a PR
                </p>
                <p className="leading-relaxed">
                  Analyzes exact base and head commits against `.cortexrc.json` rules.
                </p>
              </div>
              <div className="space-y-1.5">
                <p className="font-mono font-medium text-[#232323]">
                  <span className="text-[#D94826] mr-1.5">03</span>Get impact report
                </p>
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
