'use client';

import { CircleDashed, GitMerge, GitPullRequest, GitPullRequestClosed, GitPullRequestDraft, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Empty, Loading, PageHead, Pager, Risk, Tabs, plural, timeAgo, usePages } from '@/components/dashboard/bits';
import { NoRepositories } from '@/components/dashboard/connect';
import styles from '@/components/dashboard/dashboard.module.css';
import { checksUsedUp, resetDay } from '@/components/dashboard/limits';
import { affectedCount, isActive, needsLook, type PullRow, type PullState } from '@/components/dashboard/pulls';
import { useWorkspace } from '@/components/dashboard/workspace';

const STATE: Record<PullState, { icon: LucideIcon; label: string }> = {
  open: { icon: GitPullRequest, label: 'Open' },
  draft: { icon: GitPullRequestDraft, label: 'Draft' },
  merged: { icon: GitMerge, label: 'Merged' },
  closed: { icon: GitPullRequestClosed, label: 'Closed' },
  unknown: { icon: CircleDashed, label: 'Status unknown' },
};

function greeting() {
  const hour = new Date().getHours();
  return hour < 5 ? 'Hello' : hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
}

function Row({ row, showRepo }: { row: PullRow; showRepo: boolean }) {
  const { isBusy, failure, checkPull, usage } = useWorkspace();
  const { icon: Icon, label } = STATE[row.state];
  const { review } = row;
  const checking = isBusy(row.key) || review?.status === 'pending';
  const account = usage?.accounts.find((a) => a.repos.some((r) => r.id === row.repo.id));
  const tooBig = Boolean(row.repo.neededBytes) && !row.repo.lastIndexedSha;
  const usedUp = checksUsedUp(usage, account);
  const problem = failure(row.key) ?? (review?.status === 'failed' ? 'The last check didn’t finish.' : null);
  const done = review?.status === 'completed' ? review : null;
  // One that was checked this month can be checked again for free. Any other would be refused now.
  const free = done !== null && done.createdAt.slice(0, 7) === new Date().toISOString().slice(0, 7);
  const blocked = isActive(row) && (!done || row.outdated) && (tooBig || (usedUp && !free));
  const reason = !blocked ? null : tooBig
    ? 'Not checked. There isn’t enough storage left for this repository.'
    : `${done ? 'The new commits aren’t' : 'Not'} checked. This month’s checks are used. They start again on ${resetDay(usage!)}.`;
  const findings = done?._count?.issues ?? 0;
  const callers = done ? affectedCount(done) : 0;

  return (
    <li className={styles.pull}>
      <span className={styles.state} data-state={row.state} title={label}>
        <Icon aria-hidden size={19} />
        <span className={styles.srOnly}>{label}</span>
      </span>
      <div className={styles.pullMain}>
        {done ? (
          <Link href={`/dashboard/review/${done.id}`} className={styles.pullTitle}>{row.title}</Link>
        ) : (
          <a href={`https://github.com/${row.repo.owner}/${row.repo.name}/pull/${row.number}`} target="_blank" rel="noreferrer" className={styles.pullTitle}>{row.title}</a>
        )}
        <p>
          {showRepo && <>{row.repo.name} </>}#{row.number}
          {row.author && <> by {row.author}</>}, {timeAgo(row.updatedAt)}
          {row.outdated && !checking && <span className={styles.warn}>New commits since the last check</span>}
        </p>
        {problem && !checking && <p className={styles.problem} role="alert">{problem}</p>}
        {reason && !checking && <p className={styles.over}>{reason} <Link href="/dashboard/usage" className={styles.inlineLink}>See usage</Link></p>}
      </div>
      {checking ? (
        <span className={styles.checking} role="status">Checking…</span>
      ) : (
        <>
          {(!done || (row.outdated && isActive(row))) && !row.repo.isPublicDemo && !blocked && (
            <button type="button" className={styles.secondary} onClick={() => void checkPull(row.repo, row.number)}>
              {done || problem ? 'Check again' : 'Check'}
              <span className={styles.srOnly}> #{row.number}</span>
            </button>
          )}
          {done && (
            <>
              <span className={styles.facts}>
                <span>{plural(callers, 'caller')} affected</span>
                <span>{findings ? plural(findings, 'finding') : 'No findings'}</span>
              </span>
              {typeof done.riskScore === 'number' && <Risk score={done.riskScore} />}
            </>
          )}
        </>
      )}
    </li>
  );
}

function Group({ title, rows, showRepo, resetKey }: { title: string; rows: PullRow[]; showRepo: boolean; resetKey: string }) {
  const { shown, pager } = usePages(rows, 15, resetKey);
  if (rows.length === 0) return null;
  return (
    <section className={styles.group}>
      <h2>{title}<span>{rows.length}</span></h2>
      <ul>{shown.map((row) => <Row key={row.key} row={row} showRepo={showRepo} />)}</ul>
      <Pager {...pager} label={`${title}, pages`} />
    </section>
  );
}

export default function PullsPage() {
  const router = useRouter();
  const { user, repos, rows, scope, loaded, error, unlisted, refresh, checkPull } = useWorkspace();
  const [tab, setTab] = useState<'open' | 'closed'>('open');
  const [filter, setFilter] = useState('');

  // Links from before each view had its own page.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const review = params.get('pr');
    if (review) router.replace(`/dashboard/review/${encodeURIComponent(review)}`);
    else if (params.get('view') === 'repositories') router.replace('/dashboard/repositories');
  }, [router]);

  const mine = rows.filter((r) => !scope || r.repo.id === scope.id);
  const active = mine.filter(isActive);
  const closed = mine.filter((r) => !isActive(r));
  const q = filter.trim().toLowerCase();
  const number = /^#?(\d{1,7})$/.exec(q)?.[1];
  const shown = (tab === 'open' ? active : closed).filter((r) =>
    number ? String(r.number).startsWith(number) : !q || `${r.title} ${r.author ?? ''} ${r.repo.name}`.toLowerCase().includes(q),
  );
  const view = `${tab}:${scope?.id ?? ''}:${q}`;
  const look = shown.filter(needsLook);
  const lookTotal = active.filter(needsLook).length;
  const unchecked = active.filter((r) => !r.review).length;
  const first = user.name?.split(' ')[0] || user.login;
  const missing = unlisted === null ? null : unlisted.map((id) => repos.find((r) => r.id === id)).filter((r) => r && (!scope || r.id === scope.id));

  const summary = !loaded
    ? 'Looking at your pull requests…'
    : lookTotal > 0
      ? `${plural(lookTotal, 'pull request')} ${lookTotal === 1 ? 'needs' : 'need'} a look${scope ? ` in ${scope.name}` : ''}.`
      : active.length === 0
        ? `No open pull requests${scope ? ` in ${scope.name}` : ''}.`
        : unchecked > 0
          ? `Nothing risky so far. ${plural(unchecked, 'open pull request hasn’t', 'open pull requests haven’t')} been checked yet.`
          : 'Nothing risky is waiting for you.';

  return (
    <>
      <PageHead title={`${greeting()}, ${first}`}>{repos.length || !loaded ? summary : 'Welcome to Cortex.'}</PageHead>

      {error && (
        <div className={styles.banner} role="alert">
          <span>{error}</span>
          <button type="button" className={styles.quiet} onClick={() => void refresh()}>Try again</button>
        </div>
      )}
      {!loaded && <Loading label="Loading pull requests" />}

      {loaded && !error && repos.length === 0 && (
        <NoRepositories />
      )}

      {loaded && repos.length > 0 && (
        <>
          <div className={styles.tools}>
            <Tabs
              label="Pull requests to show"
              value={tab}
              onChange={setTab}
              options={[
                { value: 'open', label: 'Open', count: active.length },
                { value: 'closed', label: 'Merged and closed', count: closed.length },
              ]}
            />
            <input type="search" className={styles.input} value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter by title, author or number" aria-label="Filter pull requests" />
          </div>

          {(missing === null || missing.length > 0) && (
            <p className={styles.note}>
              GitHub didn’t return {missing === null ? 'your open pull requests' : `pull requests for ${missing.map((r) => r!.name).join(', ')}`}. Earlier checks are still listed{scope ? ', and you can check one by typing its number above' : ''}.
            </p>
          )}

          <Group title="Needs a look" rows={look} showRepo={!scope} resetKey={view} />
          <Group title={tab === 'closed' ? 'Merged and closed' : look.length ? 'Everything else' : 'Open'} rows={shown.filter((r) => !needsLook(r))} showRepo={!scope} resetKey={view} />

          {shown.length === 0 && (
            number && scope && !scope.isPublicDemo && !mine.some((r) => String(r.number) === number) ? (
              <Empty title={`#${number} isn’t in this list`}>
                <p>Cortex can still check it if it exists in {scope.owner}/{scope.name}.</p>
                <button type="button" className={styles.primary} onClick={() => void checkPull(scope, Number(number)).then(() => setFilter(''))}>Check #{number}</button>
              </Empty>
            ) : q ? (
              <Empty title={`Nothing matches “${filter.trim()}”`} />
            ) : tab === 'open' ? (
              <Empty title="No open pull requests"><p>New ones appear here shortly after they’re opened on GitHub.</p></Empty>
            ) : (
              <Empty title="Nothing merged or closed yet" />
            )
          )}
        </>
      )}
    </>
  );
}
