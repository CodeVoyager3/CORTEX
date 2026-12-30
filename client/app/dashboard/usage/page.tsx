'use client';

import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { Empty, Loading, PageHead, Pager, Tabs, plural, usePages } from '@/components/dashboard/bits';
import styles from '@/components/dashboard/dashboard.module.css';
import { useWorkspace } from '@/components/dashboard/workspace';
import { resetDay, size } from '@/components/dashboard/limits';
import { PlanPanel } from '@/components/dashboard/plan';
import type { AccountUsage, UsageInfo } from '@/lib/api';

const REPOS_PER_PAGE = 20;
const BLOCKS = 20;

function Meter({ title, used, limit, format = (n) => n.toLocaleString(), note, children }: { title: string; used: number; limit: number | null; format?: (n: number) => string; note?: string; children?: ReactNode }) {
  if (limit === null) {
    return (
      <section className={styles.meter}>
        <h2>{title}</h2>
        <p className={styles.meterValue}><b>{format(used)}</b> no limit</p>
        <p>{children}</p>
      </section>
    );
  }
  const over = used > limit;
  return (
    <section className={styles.meter} data-over={over || undefined}>
      <h2>{title}</h2>
      <p className={styles.meterValue}><b>{format(used)}</b> of {format(limit)}</p>
      <div role="meter" aria-label={title} aria-valuemin={0} aria-valuemax={limit} aria-valuenow={Math.min(used, limit)} aria-valuetext={`${format(used)} of ${format(limit)}`} className={styles.blocks} style={{ gridTemplateColumns: `repeat(${BLOCKS}, 1fr)` }}>
        {Array.from({ length: BLOCKS }, (_, i) => <i key={i} data-on={i < Math.min(BLOCKS, Math.ceil((used / limit) * BLOCKS))} style={{ animationDelay: `${i * 18}ms` }} />)}
      </div>
      <p>{note && <span className={styles.over}>{note} </span>}{children}</p>
    </section>
  );
}

function Account({ data, usage }: { data: AccountUsage; usage: UsageInfo }) {
  const { enforced } = usage;
  const limits = data.unlimited ? null : data.limits;
  /** Switched on, a limit matters once it's reached; until then, only going past it is worth a word. */
  const note = (used: number, limit: number, text: string) =>
    enforced ? (used >= limit ? text : undefined) : used > limit ? 'Above the planned limit.' : undefined;
  const planned = data.limits;
  const { shown, pager } = usePages(data.repos, REPOS_PER_PAGE, data.account);
  const reset = resetDay(usage);
  return (
    <>
      <PlanPanel account={data} />
      <div className={styles.meters}>
        <Meter title="Repositories" used={data.repositories} limit={limits?.repositories ?? null} note={note(data.repositories, planned.repositories, 'Remove one to add another.')}>
          {enforced && !data.unlimited && data.repositories >= planned.repositories ? null : 'Added to Cortex.'}
        </Meter>
        <Meter title="Storage" used={data.storageBytes} limit={limits?.storageBytes ?? null} format={size} note={note(data.storageBytes, planned.storageBytes, 'Full. Repositories may stop being updated.')}>
          The code Cortex has read and how it connects.
        </Meter>
        <Meter title="Pull requests this month" used={data.pullRequests} limit={limits?.pullRequests ?? null} note={note(data.pullRequests, planned.pullRequests, 'New pull requests aren’t checked for now.')}>
          Each counts once, however often it’s pushed to. Starts again on {reset}. Last month: {data.pullRequestsLastMonth.toLocaleString()}.
        </Meter>
      </div>

      <section className={styles.block}>
        <h2>By repository</h2>
        {data.repositories === 0 ? (
          <Empty title="Nothing here yet"><p>Add a repository on the <Link href="/dashboard/repositories">Repositories page</Link> to see what it uses.</p></Empty>
        ) : (
          <>
            <table className={styles.usage}>
              <thead><tr><th scope="col">Repository</th><th scope="col">Storage</th><th scope="col">Pull requests this month</th></tr></thead>
              <tbody>
                {shown.map((repo) => (
                  <tr key={repo.id}>
                    <th scope="row">{repo.name}{repo.owner.toLowerCase() !== data.account.toLowerCase() && <small>{repo.owner}</small>}</th>
                    <td data-label="Storage">
                      {/* This repository's part of everything the account stores. */}
                      <span className={styles.share} aria-hidden><i style={{ width: `${(100 * repo.storageBytes) / Math.max(1, data.storageBytes)}%` }} /></span>
                      {repo.storageBytes === 0 ? 'Not read yet' : size(repo.storageBytes)}
                    </td>
                    <td data-label="Pull requests this month">{repo.pullRequests.toLocaleString()}</td>
                  </tr>
                ))}
                {data.removedPullRequests > 0 && pager.page === pager.pages - 1 && (
                  <tr>
                    <th scope="row" className={styles.dim}>Removed this month</th>
                    <td data-label="Storage">0 MB</td>
                    <td data-label="Pull requests this month">{data.removedPullRequests.toLocaleString()}</td>
                  </tr>
                )}
                {data.hidden && pager.page === pager.pages - 1 && (
                  <tr>
                    <th scope="row" className={styles.dim}>{plural(data.hidden.repositories, 'repository', 'repositories')} you can’t open</th>
                    <td data-label="Storage">
                      <span className={styles.share} aria-hidden><i style={{ width: `${(100 * data.hidden.storageBytes) / Math.max(1, data.storageBytes)}%` }} /></span>
                      {size(data.hidden.storageBytes)}
                    </td>
                    <td data-label="Pull requests this month">{data.hidden.pullRequests.toLocaleString()}</td>
                  </tr>
                )}
              </tbody>
            </table>
            <Pager {...pager} label="Repositories" />
            <p className={styles.usageNote}>To free up space, remove a repository on the <Link href="/dashboard/repositories">Repositories page</Link>.</p>
          </>
        )}
      </section>
    </>
  );
}

export default function UsagePage() {
  const { usage, usageError, measureAgain } = useWorkspace();
  const [chosen, setChosen] = useState('');
  const account = usage?.accounts.find((a) => a.account === chosen) ?? usage?.accounts[0];
  return (
    <>
      <PageHead title="Usage">{usage?.enforced ? 'What each GitHub account uses of its plan.' : 'What each GitHub account uses.'} Everyone on a team shares the same numbers.</PageHead>
      {usage && !usage.enforced && (
        <p className={styles.banner}><span>The limits below are what we’re planning for the Free plan. They aren’t switched on: nothing stops working if you’re above them.</span></p>
      )}
      {usageError && !usage && (
        <Empty title="That didn’t load"><p>{usageError}</p><button type="button" className={styles.primary} onClick={measureAgain}>Try again</button></Empty>
      )}
      {!usage && !usageError && <Loading label="Measuring" />}
      {usage && !account && (
        <Empty title="Nothing to measure yet"><p>Add a repository on the <Link href="/dashboard/repositories">Repositories page</Link> first.</p></Empty>
      )}
      {usage && account && (
        <>
          {usage.accounts.length > 1 && (
            <div className={styles.tools}>
              <Tabs label="GitHub account" value={account.account} onChange={setChosen} options={usage.accounts.map((a) => ({ value: a.account, label: a.account }))} />
            </div>
          )}
          <Account key={account.account} data={account} usage={usage} />
        </>
      )}
    </>
  );
}
