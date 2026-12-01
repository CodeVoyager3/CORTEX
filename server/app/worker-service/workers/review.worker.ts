import { QUEUE_NAMES, initQueues, type ReviewJobData } from '../../../package/queue';
import { getOctokit } from '../../../package/github/client';
import { upsertRepository } from '../../../package/db/prisma';
import { parseCortexRc, type CortexRcConfig } from '../../../package/ast/rules';
import { reviewService } from '../services/review.service';

async function loadCortexRc(
  octokit: ReturnType<typeof getOctokit>,
  owner: string,
  repo: string,
): Promise<CortexRcConfig | undefined> {
  try {
    const res = await octokit.rest.repos.getContent({
      owner,
      repo,
      path: '.cortexrc.json',
    });
    if ('content' in res.data && typeof res.data.content === 'string') {
      const raw = Buffer.from(res.data.content, 'base64').toString('utf-8');
      return parseCortexRc(raw);
    }
  } catch {
    // .cortexrc.json is optional per repository
  }
  return undefined;
}

async function processReviewJob(data: ReviewJobData): Promise<void> {
  const { owner, repo: repoName, prNumber, installationId } = data;
  console.log(`[Review Worker] Processing PR #${prNumber} for ${owner}/${repoName}`);

  const octokit = getOctokit(installationId);
  const repo = await upsertRepository(owner, repoName);

  let diffText: string;
  try {
    const diffResponse = await octokit.rest.pulls.get({
      owner,
      repo: repoName,
      pull_number: prNumber,
      mediaType: { format: 'diff' },
    });
    diffText = diffResponse.data as unknown as string;
  } catch (err) {
    throw new Error(`Failed to fetch PR diff: ${(err as Error).message}`);
  }

  if (!diffText) {
    console.log(`[Review Worker] PR #${prNumber} has no diff to review. Skipping.`);
    return;
  }

  const cortexRc = await loadCortexRc(octokit, owner, repoName);
  const result = await reviewService.reviewPullRequest(repo.id, prNumber, diffText, cortexRc);

  if (result.status !== 'completed' || !result.commentBody) {
    console.warn(`[Review Worker] Skipping GitHub comment — review status=${result.status}`);
    return;
  }

  const marker = `<!-- cortex-review:pr-${prNumber} -->`;
  const { data: comments } = await octokit.rest.issues.listComments({
    owner,
    repo: repoName,
    issue_number: prNumber,
    per_page: 100,
  });
  const existing = comments.find((c) => c.body?.includes(marker));

  if (existing) {
    await octokit.rest.issues.updateComment({
      owner,
      repo: repoName,
      comment_id: existing.id,
      body: result.commentBody,
    });
    console.log(`[Review Worker] Updated CORTEX comment #${existing.id} on PR #${prNumber}`);
  } else {
    await octokit.rest.issues.createComment({
      owner,
      repo: repoName,
      issue_number: prNumber,
      body: result.commentBody,
    });
    console.log(`[Review Worker] Posted CORTEX comment on PR #${prNumber}`);
  }

  // Post inline committable suggestion blocks when provided by the model
  const inlineSuggestions = result.issues
    .filter((i) => i.filePath && i.lineNumber > 0 && i.suggestion)
    .slice(0, 10)
    .map((i) => ({
      path: i.filePath,
      line: i.lineNumber,
      body: `**[${i.severity}]** ${i.description}\n\n\`\`\`suggestion\n${i.suggestion}\n\`\`\``,
    }));

  if (inlineSuggestions.length > 0) {
    try {
      await octokit.rest.pulls.createReview({
        owner,
        repo: repoName,
        pull_number: prNumber,
        event: 'COMMENT',
        comments: inlineSuggestions,
      });
    } catch (err) {
      console.warn(`[Review Worker] Inline PR suggestions skipped: ${(err as Error).message}`);
    }
  }
}

export async function startReviewWorker(): Promise<void> {
  const boss = await initQueues();
  await boss.work<ReviewJobData>(QUEUE_NAMES.review, async (jobs) => {
    for (const job of jobs) {
      console.log(`[Review Worker] Picked up job #${job.id}`);
      try {
        await processReviewJob(job.data);
        console.log(`[Review Worker] Job #${job.id} completed successfully`);
      } catch (err) {
        console.error(`[Review Worker] Job #${job.id} failed: ${(err as Error).message}`);
        throw err;
      }
    }
  });
}

void startReviewWorker().catch((err) => {
  console.error('[Review Worker] Failed to start:', err);
});
