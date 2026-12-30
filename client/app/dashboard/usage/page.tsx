'use client';

import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import { Empty, Loading, PageHead, Pager, Tabs, plural, usePages } from '@/components/dashboard/bits';
import styles from '@/components/dashboard/dashboard.module.css';
import { errorText, useWorkspace } from '@/components/dashboard/workspace';
import { getUsage, type AccountUsage, type UsageInfo } from '@/lib/api';

const REPOS_PER_PAGE = 20;
const BLOCKS = 20;

/** 1 MB is a million bytes here, as in most storage limits. */
function size(bytes: number): string {
  if (bytes < 100_000) return bytes === 0 ? '0 MB' : 'under 0.1 MB';
  const [value, unit] = bytes < 1e9 ? [bytes / 1e6, 'MB'] : [bytes / 1e9, 'GB'];
  return `${value.toLocaleString(undefined, { maximumFractionDigits: value < 10 ? 1 : 0 })} ${unit}`;
}

function Meter({ title, used, limit, format = (n) => n.toLocaleString(), children }: { title: string; used: number; limit: number; format?: (n: number) => string; children?: ReactNode }) {
  const share = limit > 0 ? used / limit : 0;
  const over = used > limit;
  return (
    <section className={styles.meter} data-over={over || undefined}>
      <h2>{title}</h2>
      <p className={styles.meterValue}><b>{format(used)}</b> of {format(limit)}</p>
      <div role="meter" aria-label={title} aria-valuemin={0} aria-valuemax={limit} aria-valuenow={Math.min(used, limit)} aria-valuetext={`${format(used)} of ${format(limit)}`} className={styles.blocks} style={{ gridTemplateColumns: `repeat(${BLOCKS}, 1fr)` }}>
        {Array.from({ length: BLOCKS }, (_, i) => <i key={i} data-on={i < Math.min(BLOCKS, Math.ceil(share * BLOCKS))} style={{ animationDelay: `${i * 18}ms` }} />)}
      </div>
      <p>{over && <span className={styles.over}>Above the planned limit. </span>}{children}</p>
    </section>
  );
}

function Account({ data, usage }: { data: AccountUsage; usage: UsageInfo }) {
  const { limits, resetsAt } = usage;
  const { shown, pager } = usePages(data.repos, REPOS_PER_PAGE, data.account);
  const reset = new Date(resetsAt).toLocaleDateString(undefined, { day: 'numeric', month: 'long', timeZone: 'UTC' });
  return (
    <>
      <div className={styles.meters}>
        <Meter title="Repositories" used={data.repositories} limit={limits.repositories}>
          Added to Cortex.
        </Meter>
        <Meter title="Storage" used={data.storageBytes} limit={limits.storageBytes} format={size}>
          The code Cortex has read and how it connects.
        </Meter>
        <Meter title="Pull requests this month" used={data.pullRequests} limit={limits.pullRequests}>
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
  const { repos, loaded } = useWorkspace();
  const [usage, setUsage] = useState<UsageInfo | null>(null);
  const [error, setError] = useState('');
  const [chosen, setChosen] = useState('');
  const [attempt, setAttempt] = useState(0);

  // Measured again when repositories are added, removed or finish being read.
  const version = repos.map((r) => `${r.id}:${r.lastIndexedSha ?? ''}`).join();
  useEffect(() => {
    if (!loaded) return;
    let stopped = false;
    getUsage()
      .then((next) => {
        if (stopped) return;
        setUsage(next);
        setError('');
      })
      .catch((err) => !stopped && setError(errorText(err, 'Your usage couldn’t be measured.')));
    return () => {
      stopped = true;
    };
  }, [loaded, version, attempt]);

  const account = usage?.accounts.find((a) => a.account === chosen) ?? usage?.accounts[0];
  return (
    <>
      <PageHead title="Usage">What each GitHub account uses. Everyone on a team shares the same numbers.</PageHead>
      {usage && !usage.enforced && (
        <p className={styles.banner}><span>The limits below are what we’re planning for the Free plan. They aren’t switched on: nothing stops working if you’re above them.</span></p>
      )}
      {error && !usage && (
        <Empty title="That didn’t load"><p>{error}</p><button type="button" className={styles.primary} onClick={() => setAttempt((n) => n + 1)}>Try again</button></Empty>
      )}
      {!usage && !error && <Loading label="Measuring" />}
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
