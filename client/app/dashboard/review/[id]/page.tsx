'use client';

import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Blocks, CopyButton, Empty, Loading, Reach, Severity, bandLabel, blobUrl, isTestPath, plural, severityRank, timeAgo } from '@/components/dashboard/bits';
import styles from '@/components/dashboard/dashboard.module.css';
import { Impact } from '@/components/dashboard/impact-graph/impact';
import { isActive, pullKey, riskBand } from '@/components/dashboard/pulls';
import { errorText, useWorkspace } from '@/components/dashboard/workspace';
import { getReview, type ReviewDetail } from '@/lib/api';

const list = new Intl.ListFormat('en', { type: 'conjunction' });

export default function ReviewPage() {
  const { id } = useParams<{ id: string }>();
  const { rows, repos, loaded, isBusy, failure, checkPull } = useWorkspace();
  const [state, setState] = useState<{ id: string; review: ReviewDetail | null; error: string }>({ id: '', review: null, error: '' });

  useEffect(() => {
    let stopped = false;
    getReview(id)
      .then((review) => !stopped && setState({ id, review, error: '' }))
      .catch((err) => !stopped && setState({ id, review: null, error: errorText(err, 'This check couldn’t be loaded.') }));
    return () => {
      stopped = true;
    };
  }, [id]);

  const back = <Link href="/dashboard" className={styles.back}><ArrowLeft aria-hidden size={17} />Pull requests</Link>;
  if (state.id !== id) return <>{back}<Loading label="Loading the check" /></>;
  const { review } = state;
  if (!review) return <>{back}<Empty title="This check isn’t available"><p>{state.error}</p></Empty></>;

  const repo = { owner: review.repository?.owner ?? '', name: review.repository?.name ?? '' };
  const key = pullKey(review.repositoryId, review.prNumber);
  const row = rows.find((r) => r.key === key);
  const apiRepo = repos.find((r) => r.id === review.repositoryId);
  const newer = row?.review && row.review.id !== review.id && row.review.createdAt > review.createdAt ? row.review : null;
  const url = `https://github.com/${repo.owner}/${repo.name}/pull/${review.prNumber}`;

  const reach = review.blastRadius ?? [];
  const changed = review.changedSymbols ?? [];
  const issues = [...review.issues].sort((a, b) => severityRank(a.severity) - severityRank(b.severity));
  const tests = [...new Set(reach.map((r) => r.filePath).filter(isTestPath))];
  const files = new Set(reach.map((r) => r.filePath)).size;
  const direct = reach.filter((r) => r.hopDepth <= 1).length;
  const score = review.riskScore ?? null;
  const reasons = [
    direct && plural(direct, 'direct caller'),
    reach.length - direct && plural(reach.length - direct, 'indirect caller'),
    files && plural(files, 'affected file'),
    issues.length && plural(issues.length, 'finding'),
  ].filter((r): r is string => Boolean(r));

  const busy = isBusy(key) || row?.review?.status === 'pending';
  const old = review.aiFree === false && review.status === 'completed';
  const canCheck = apiRepo && !apiRepo.isPublicDemo && !newer && (row?.outdated || old || review.status === 'failed') && (!row || isActive(row) || old);

  return (
    <article>
      {back}
      <header className={styles.reviewHead}>
        <h1>{row?.title ?? `Pull request #${review.prNumber}`}</h1>
        <p>
          <a href={url} target="_blank" rel="noreferrer">{repo.owner}/{repo.name} #{review.prNumber}</a>
          {row?.author && <> by {row.author}</>}, checked {timeAgo(review.createdAt)}
          {review.headSha && <> at <code>{review.headSha.slice(0, 7)}</code></>}
        </p>
        <div className={styles.actions}>
          <a className={styles.primary} href={url} target="_blank" rel="noreferrer">Open on GitHub</a>
          {canCheck && (
            <button type="button" className={styles.secondary} disabled={busy} onClick={() => void checkPull(apiRepo, review.prNumber)}>{busy ? 'Checking…' : 'Check again'}</button>
          )}
          <CopyButton text={() => window.location.href} label="Copy link" />
        </div>
      </header>

      {failure(key) && <p className={styles.banner} role="alert">{failure(key)}</p>}
      {newer ? (
        <p className={styles.banner}><span>There’s a newer check of this pull request.</span><Link href={`/dashboard/review/${newer.id}`}>Open it</Link></p>
      ) : row?.outdated ? (
        <p className={styles.banner}>New commits were pushed after this check, so it may be out of date.</p>
      ) : old ? (
        <p className={styles.banner}>This check is from an earlier version of Cortex and may include AI-written findings. Check again to replace it.</p>
      ) : null}

      {review.status !== 'completed' ? (
        <Empty title={review.status === 'limited' ? 'This pull request wasn’t checked' : review.status === 'failed' ? 'This check didn’t finish' : 'Still checking'}>
          <p>{review.status === 'limited' ? 'The account was at a limit of its plan. The Usage page shows what is used.' : review.status === 'failed' ? 'Try again. If it keeps failing, the repository may need to be read again.' : 'The result appears in your pull requests when it’s done.'}</p>
        </Empty>
      ) : (
        <>
          <div className={styles.verdict}>
            {score !== null && (
              <section className={styles.scoreBox} data-band={riskBand(score)} aria-label="Risk score">
                <p className={styles.big}>{score}<small>/100</small></p>
                <Blocks score={score} count={25} />
                <p><b>{bandLabel(score)} risk.</b> {reasons.length ? `Based on ${list.format(reasons)}.` : 'Nothing else in the repository depends on this change.'} It shows where to look first, not the chance of a failure.</p>
              </section>
            )}
            <section className={styles.tests}>
              <h2>Tests to run</h2>
              {tests.length > 0 ? (
                <>
                  <ul>{tests.map((t) => <li key={t}><a href={blobUrl(repo, review.repository?.lastIndexedSha, t)} target="_blank" rel="noreferrer">{t}</a></li>)}</ul>
                  <CopyButton text={() => tests.join(' ')} label="Copy file names" />
                </>
              ) : (
                <p>{reach.length ? 'No test reaches the affected code. Check it by hand before merging.' : 'No tests depend on this change.'}</p>
              )}
            </section>
          </div>

          <section className={styles.block}>
            <h2>Findings<span>{issues.length}</span></h2>
            {issues.length === 0 ? <p className={styles.dim}>No broken rules and no gaps to report.</p> : (
              <ul className={styles.findings}>
                {issues.map((issue) => (
                  <li key={issue.id}>
                    <Severity level={issue.severity} />
                    <div>
                      <p>{issue.description}</p>
                      <a href={blobUrl(repo, review.headSha, issue.filePath, issue.lineNumber)} target="_blank" rel="noreferrer">{issue.filePath}:{issue.lineNumber}</a>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className={styles.block}>
            <h2>What depends on this change<span>{reach.length}</span></h2>
            {reach.length === 0 ? <p className={styles.dim}>Nothing else in the repository was found calling the changed code.</p> : (
              <Impact
                graph={review.graph && review.graph.changed.length > 0 ? {
                  pull: true,
                  changed: review.graph.changed,
                  nodes: reach,
                  links: review.graph.links,
                  total: reach.length,
                  unused: changed.filter((name) => !review.graph!.changed.some((c) => c.name === name)).length,
                  repoId: review.repositoryId,
                  blobUrl: (file, line, isChanged) => blobUrl(repo, isChanged ? review.headSha : review.repository?.lastIndexedSha, file, line),
                } : null}
              >
                <Reach changed={changed} items={reach} href={(i) => blobUrl(repo, review.repository?.lastIndexedSha, i.filePath, i.referenceLine)} />
              </Impact>
            )}
          </section>
        </>
      )}
      {!loaded && <span className={styles.srOnly} role="status">Loading pull request details</span>}
    </article>
  );
}
