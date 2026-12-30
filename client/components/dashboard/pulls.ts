import type { ApiRepo, PullSummary, ReviewListItem } from '@/lib/api';

export type PullState = PullSummary['state'] | 'unknown';

/** One pull request: what GitHub says about it, plus Cortex's latest check. */
export interface PullRow {
  key: string;
  repo: ApiRepo;
  number: number;
  title: string;
  author: string | null;
  avatarUrl: string | null;
  state: PullState;
  updatedAt: string;
  review: ReviewListItem | null;
  /** Commits were pushed after the latest check. */
  outdated: boolean;
}

export const pullKey = (repoId: string, number: number) => `${repoId}#${number}`;

export function buildPullRows(
  repos: ApiRepo[],
  reviews: ReviewListItem[],
  live: { pulls: PullSummary[]; failed: string[] } | null,
): PullRow[] {
  const repoById = new Map(repos.map((r) => [r.id, r]));
  const latest = new Map<string, ReviewListItem>();
  for (const review of reviews) {
    // Only a note that it was skipped at a limit: it must not hide an earlier result.
    if (review.status === 'limited') continue;
    const key = pullKey(review.repositoryId, review.prNumber);
    const seen = latest.get(key);
    if (!seen || seen.createdAt < review.createdAt) latest.set(key, review);
  }

  const rows = new Map<string, PullRow>();
  for (const pull of live?.pulls ?? []) {
    const repo = repoById.get(pull.repositoryId);
    if (!repo) continue;
    const key = pullKey(pull.repositoryId, pull.number);
    const review = latest.get(key) ?? null;
    rows.set(key, {
      ...pull,
      key,
      repo,
      review,
      outdated: review?.status === 'completed' && Boolean(review.headSha) && review.headSha !== pull.headSha,
    });
  }

  for (const [key, review] of latest) {
    const repo = repoById.get(review.repositoryId);
    if (!repo || rows.has(key)) continue;
    // GitHub lists every open pull request, so one it answered for but left out is closed.
    const answered = live !== null && !live.failed.includes(repo.id);
    rows.set(key, {
      key,
      repo,
      number: review.prNumber,
      title: `Pull request #${review.prNumber}`,
      author: null,
      avatarUrl: null,
      state: answered ? 'closed' : 'unknown',
      updatedAt: review.createdAt,
      review,
      outdated: false,
    });
  }
  return [...rows.values()].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export const isActive = (row: PullRow) => row.state !== 'merged' && row.state !== 'closed';

/** Same bands as the comment Cortex posts on GitHub. */
export function riskBand(score: number): 'low' | 'moderate' | 'high' {
  return score >= 65 ? 'high' : score >= 30 ? 'moderate' : 'low';
}

export const needsLook = (row: PullRow) =>
  isActive(row) &&
  row.review !== null &&
  (row.review.status === 'failed' || riskBand(row.review.riskScore ?? 0) !== 'low');

export const affectedCount = (review: ReviewListItem) =>
  review.affectedCount ?? review.blastRadius?.length ?? 0;
