import type { Octokit } from '@octokit/rest';
import { QUEUE_NAMES, initQueues, isSuperseded, type ReviewJobData } from '../../../package/queue';
import { getOctokit } from '../../../package/github/client';
import { githubAppConfigured } from '../../../package/config/env';
import { prisma } from '../../../package/db/prisma';
import { findAdded } from '../../../package/repos/selection';
import { claimCheck, holdOf } from '../../../package/usage/enforce';
import { formatBytes } from '../../../package/usage/limits';
import { parseCortexRc, type CortexRcConfig } from '../../../package/ast/rules';
import { parseDiffBaseAndHeadHunks } from '../../../package/ast/diff';
import { reviewService, type ReviewSourceSnapshot } from '../services/review.service';

const MAX_SNAPSHOT_FILES = 40;
const MAX_SNAPSHOT_BYTES = 500_000;
const FETCH_CONCURRENCY = 5;

async function fetchFileAtRef(
  octokit: Octokit,
  owner: string,
  repoName: string,
  path: string,
  ref: string,
): Promise<string | null> {
  try {
    const response = await octokit.rest.repos.getContent({ owner, repo: repoName, path, ref });
    if (!Array.isArray(response.data) && 'content' in response.data && typeof response.data.content === 'string') {
      const text = Buffer.from(response.data.content, 'base64').toString('utf-8');
      if (text.length <= MAX_SNAPSHOT_BYTES) return text;
    }
  } catch {
    // Missing or unreadable file at ref — skip silently.
  }
  return null;
}

async function fetchPrSourceSnapshot(
  octokit: Octokit,
  owner: string,
  repoName: string,
  diffText: string,
  baseSha?: string,
  headSha?: string,
): Promise<ReviewSourceSnapshot> {
  const headFiles = new Map<string, string>();
  const baseFiles = new Map<string, string>();
  if (!baseSha && !headSha) return { headFiles, baseFiles };

  const entries = parseDiffBaseAndHeadHunks(diffText).slice(0, MAX_SNAPSHOT_FILES);
  for (let i = 0; i < entries.length; i += FETCH_CONCURRENCY) {
    const batch = entries.slice(i, i + FETCH_CONCURRENCY);
    await Promise.all(
      batch.map(async (entry) => {
        if (headSha && entry.status !== 'deleted') {
          const content = await fetchFileAtRef(octokit, owner, repoName, entry.newPath, headSha);
          if (content !== null) headFiles.set(entry.newPath, content);
        }
        if (baseSha && entry.status !== 'added') {
          const content = await fetchFileAtRef(octokit, owner, repoName, entry.oldPath, baseSha);
          if (content !== null) baseFiles.set(entry.oldPath, content);
        }
      }),
    );
  }

  return { headFiles, baseFiles };
}

/**
 * Loads `.cortexrc.json` from the repository at `ref` (best-effort; returns undefined
 * when absent or unreadable so reviews still proceed normally).
 */
export async function loadCortexRc(
  octokit: Octokit,
  owner: string,
  repoName: string,
  ref?: string,
): Promise<CortexRcConfig | undefined> {
  try {
    const response = await octokit.rest.repos.getContent({
      owner,
      repo: repoName,
      path: '.cortexrc.json',
      ...(ref ? { ref } : {}),
    });
    if (!Array.isArray(response.data) && 'content' in response.data && typeof response.data.content === 'string') {
      const raw = Buffer.from(response.data.content, 'base64').toString('utf-8');
      const parsed = parseCortexRc(raw);
      if (parsed.rules && parsed.rules.length > 0) {
        console.log(`[Review Worker] Loaded ${parsed.rules.length} architecture rule(s) from .cortexrc.json`);
      }
      return parsed;
    }
  } catch (err: any) {
    const status = err?.status ?? err?.response?.status;
    if (status !== 404) {
      console.warn(`[Review Worker] Could not load .cortexrc.json for ${owner}/${repoName}: ${err?.message ?? err}`);
    }
  }
  return undefined;
}

/**
 * Only post comments back to GitHub when the GitHub App is configured and installed
 * on the target repository. External public repos run read-only for the dashboard
 * so we never attempt (or accidentally send) comments using a fallback PAT.
 */
export function canPostPrComment(
  installationId: number | undefined,
  appConfigured: boolean,
): boolean {
  return installationId !== undefined && appConfigured;
}

export interface PostCommentResult {
  posted: boolean;
  action?: 'created' | 'updated';
  commentId?: number;
  skippedReason?: string;
}

/**
 * Posts or updates the CORTEX PR comment on GitHub.
 *
 * When a user checks a PR on a public/third-party repo where the GitHub App is not
 * installed (or the token lacks write permission), GitHub returns 401/403/404/410/422.
 * Treat those as non-fatal skips so the saved dashboard review completes instead of
 * retrying and failing the whole background job.
 */
export async function postPrComment(
  octokit: Octokit,
  owner: string,
  repoName: string,
  prNumber: number,
  commentBody: string,
  kind: 'review' | 'limit' = 'review',
): Promise<PostCommentResult> {
  const markerOf = (name: 'review' | 'limit') => `<!-- cortex-${name}:pr-${prNumber} -->`;
  const marker = markerOf(kind);
  try {
    const { data: comments } = await octokit.rest.issues.listComments({
      owner,
      repo: repoName,
      issue_number: prNumber,
      per_page: 100,
    });
    const existing = comments.find((c) => c.body?.includes(marker));

    // Once a pull request is checked, a note that it wasn't is out of date.
    const outdated = kind === 'review' ? comments.find((c) => c.body?.includes(markerOf('limit'))) : undefined;
    if (outdated) {
      await octokit.rest.issues
        .deleteComment({ owner, repo: repoName, comment_id: outdated.id })
        .catch((err: Error) => console.warn(`[Review Worker] Could not remove an old note: ${err.message}`));
    }

    if (existing) {
      await octokit.rest.issues.updateComment({
        owner,
        repo: repoName,
        comment_id: existing.id,
        body: commentBody,
      });
      console.log(`[Review Worker] Updated CORTEX comment #${existing.id} on PR #${prNumber}`);
      return { posted: true, action: 'updated', commentId: existing.id };
    }

    const created = await octokit.rest.issues.createComment({
      owner,
      repo: repoName,
      issue_number: prNumber,
      body: commentBody,
    });
    console.log(`[Review Worker] Posted CORTEX comment on PR #${prNumber}`);
    return {
      posted: true,
      action: 'created',
      ...(created?.data?.id !== undefined ? { commentId: created.data.id } : {}),
    };
  } catch (err: any) {
    const status = err?.status ?? err?.response?.status;
    const message = err?.message ?? String(err);
    if (status === 401 || status === 403 || status === 404 || status === 410 || status === 422) {
      console.warn(
        `[Review Worker] Skipping GitHub comment on ${owner}/${repoName}#${prNumber} (${status}: ${message}). Review is saved in the dashboard.`,
      );
      return { posted: false, skippedReason: `GitHub ${status}: ${message}` };
    }
    throw err;
  }
}

/** Tells people a pull request wasn't checked: once on GitHub, and in the dashboard. Never silently. */
async function reportUnchecked(octokit: Octokit, repositoryId: string, data: ReviewJobData, reason: string): Promise<void> {
  const { owner, repo: repoName, prNumber, installationId } = data;
  console.log(`[Review Worker] Not checking ${owner}/${repoName}#${prNumber}: ${reason}`);
  const last = await prisma.pRReview.findFirst({
    where: { repositoryId, prNumber }, orderBy: { createdAt: 'desc' }, select: { id: true, status: true },
  });
  if (last?.status === 'limited') await prisma.pRReview.update({ where: { id: last.id }, data: { createdAt: new Date() } });
  else await prisma.pRReview.create({ data: { repositoryId, prNumber, status: 'limited' } });

  if (canPostPrComment(installationId, githubAppConfigured)) {
    await postPrComment(octokit, owner, repoName, prNumber, formatUncheckedComment(prNumber, reason), 'limit');
  }
}

export function formatUncheckedComment(prNumber: number, reason: string): string {
  return [
    `<!-- cortex-limit:pr-${prNumber} -->`,
    '**Cortex didn’t check this pull request.**',
    '',
    reason,
    '',
    'This says nothing about the change itself. The Usage page in Cortex shows what is used.',
  ].join('\n');
}

async function processReviewJob(data: ReviewJobData): Promise<void> {
  const { owner, repo: repoName, prNumber, installationId } = data;
  console.log(`[Review Worker] Processing PR #${prNumber} for ${owner}/${repoName}`);

  const octokit = getOctokit(installationId);
  const repo = await findAdded(owner, repoName);
  if (!repo) {
    console.log(`[Review Worker] Skipping PR #${prNumber}: ${owner}/${repoName} is no longer added`);
    return;
  }

  const hold = await holdOf(repo.id);
  if (hold && !repo.lastIndexedSha) {
    await reportUnchecked(octokit, repo.id, data, `This repository needs about ${formatBytes(hold.neededBytes)} of storage, more than the Free plan has left, so Cortex couldn’t read it.`);
    return;
  }
  const claim = await claimCheck(repo, prNumber, octokit);
  if (claim.refused) {
    await reportUnchecked(octokit, repo.id, data, claim.refused);
    return;
  }
  try {
    if (!(await checkPullRequest(octokit, repo, data, hold !== null))) await claim.release();
  } catch (error) {
    await claim.release();
    throw error;
  }
}

/** Checks one pull request and comments on it. False when there was nothing to check. */
async function checkPullRequest(
  octokit: Octokit,
  repo: { id: string; lastIndexedSha: string | null },
  { owner, repo: repoName, prNumber, installationId }: ReviewJobData,
  outOfDate: boolean,
): Promise<boolean> {
  let diffText: string;
  let prBaseSha: string | undefined;
  let prHeadSha: string | undefined;
  try {
    const [diffResponse, prMeta] = await Promise.all([
      octokit.rest.pulls.get({
        owner,
        repo: repoName,
        pull_number: prNumber,
        mediaType: { format: 'diff' },
      }),
      octokit.rest.pulls
        .get({ owner, repo: repoName, pull_number: prNumber })
        .catch(() => null),
    ]);
    diffText = diffResponse.data as unknown as string;
    prBaseSha = prMeta?.data.base.sha;
    prHeadSha = prMeta?.data.head.sha;
  } catch (err) {
    throw new Error(`Failed to fetch PR diff: ${(err as Error).message}`);
  }

  if (!diffText) {
    console.log(`[Review Worker] PR #${prNumber} has no diff to review. Skipping.`);
    return false;
  }

  // Load .cortexrc.json from the trusted BASE branch so a PR cannot delete or weaken rules it breaks.
  const [cortexRc, snapshot] = await Promise.all([
    loadCortexRc(octokit, owner, repoName, prBaseSha ?? repo.lastIndexedSha ?? undefined),
    fetchPrSourceSnapshot(octokit, owner, repoName, diffText, prBaseSha, prHeadSha),
  ]);
  const result = await reviewService.reviewPullRequest(
    repo.id,
    prNumber,
    diffText,
    cortexRc,
    snapshot,
    prHeadSha,
  );

  if (result.status !== 'completed' || !result.commentBody) {
    console.warn(`[Review Worker] Skipping GitHub comment — review status=${result.status}`);
    return result.status === 'completed';
  }

  if (!canPostPrComment(installationId, githubAppConfigured)) {
    console.log(
      `[Review Worker] Skipping GitHub comment on ${owner}/${repoName}#${prNumber} (GitHub App not installed — read-only dashboard review).`,
    );
    return true;
  }

  // Stored code that has stopped being updated can miss callers: say so where the result is read.
  const note = outOfDate
    ? `\n\n> **Note:** storage is full on the Free plan, so this check compares with the code as of ${repo.lastIndexedSha?.slice(0, 7)}. Newer callers may be missing.`
    : '';
  await postPrComment(octokit, owner, repoName, prNumber, result.commentBody + note);
  return true;
}

export async function startReviewWorker(): Promise<void> {
  const boss = await initQueues();
  await boss.work<ReviewJobData>(QUEUE_NAMES.review, async (jobs) => {
    for (const job of jobs) {
      console.log(`[Review Worker] Picked up job #${job.id}`);
      try {
        if (!job.data.requested && (await isSuperseded(QUEUE_NAMES.review, job.id, job.data))) {
          console.log(`[Review Worker] Skipping job #${job.id}: a newer push to the pull request covers it`);
          continue;
        }
        await processReviewJob(job.data);
        console.log(`[Review Worker] Job #${job.id} completed successfully`);
      } catch (err) {
        console.error(`[Review Worker] Job #${job.id} failed: ${(err as Error).message}`);
        throw err;
      }
    }
  });
}

if (require.main === module) {
  void startReviewWorker().catch((err) => {
    console.error('[Review Worker] Failed to start:', err);
  });
}
