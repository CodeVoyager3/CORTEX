'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Empty, Loading, PageHead, Pager, SEVERITIES, Severity, Tabs, blobUrl, plural, severityRank, usePages } from '@/components/dashboard/bits';
import styles from '@/components/dashboard/dashboard.module.css';
import { isActive, pullKey } from '@/components/dashboard/pulls';
import { errorText, useWorkspace } from '@/components/dashboard/workspace';
import { listFindings, type Finding } from '@/lib/api';

export default function FindingsPage() {
  const { rows, repos, scope, loaded } = useWorkspace();
  const [findings, setFindings] = useState<Finding[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [severity, setSeverity] = useState<'all' | (typeof SEVERITIES)[number]>('all');
  const [includeClosed, setIncludeClosed] = useState(false);

  // Reload whenever a check finishes, not on a timer.
  const version = rows.map((r) => r.review?.id ?? '').sort().join();
  useEffect(() => {
    let stopped = false;
    listFindings()
      .then((list) => {
        if (stopped) return;
        setFindings(list);
        setError(null);
      })
      .catch((err) => !stopped && setError(errorText(err, 'Findings couldn’t be loaded.')));
    return () => {
      stopped = true;
    };
  }, [version]);

  const pulls = new Map(rows.map((r) => [r.key, r]));
  const inScope = (findings ?? []).filter((f) => {
    const row = pulls.get(pullKey(f.repositoryId, f.prNumber));
    return (!scope || f.repositoryId === scope.id) && (includeClosed || !row || isActive(row));
  });
  const shown = inScope
    .filter((f) => severity === 'all' || f.severity.toLowerCase() === severity)
    .sort((a, b) => severityRank(a.severity) - severityRank(b.severity));
  const page = usePages(shown, 20, `${severity}:${scope?.id ?? ''}:${includeClosed}`);
  const count = (s: string) => inScope.filter((f) => f.severity.toLowerCase() === s).length;

  return (
    <>
      <PageHead title="Findings">Broken rules and untested changes, from the latest check of each pull request{scope ? ` in ${scope.name}` : ''}.</PageHead>
      {error && <p className={styles.banner} role="alert">{error}</p>}
      {(!findings || !loaded) && !error ? <Loading label="Loading findings" /> : findings && (
        <>
          <div className={styles.tools}>
            <Tabs
              label="Severity"
              value={severity}
              onChange={setSeverity}
              options={[{ value: 'all', label: 'All', count: inScope.length }, ...SEVERITIES.filter((s) => count(s) > 0 || s === severity).map((s) => ({ value: s, label: s[0]!.toUpperCase() + s.slice(1), count: count(s) }))]}
            />
            <label className={styles.check}>
              <input type="checkbox" checked={includeClosed} onChange={(e) => setIncludeClosed(e.target.checked)} />
              Include merged and closed
            </label>
          </div>
          {shown.length === 0 ? (
            <Empty title={severity === 'all' ? 'No findings' : `No ${severity} findings`}>
              {severity === 'all' && <p>{includeClosed ? 'None of your checked pull requests broke a rule.' : 'None of your checked open pull requests broke a rule.'} You can <Link href="/dashboard/repositories#rules">set your own rules</Link>.</p>}
            </Empty>
          ) : (
            <>
              <p className={styles.srOnly} role="status">{plural(shown.length, 'finding')}</p>
              <ul className={styles.findings}>
                {page.shown.map((f) => {
                  const repo = repos.find((r) => r.id === f.repositoryId);
                  const row = pulls.get(pullKey(f.repositoryId, f.prNumber));
                  return (
                    <li key={f.id}>
                      <Severity level={f.severity} />
                      <div>
                        <p>{f.description}</p>
                        {repo && <a href={blobUrl(repo, f.headSha, f.filePath, f.lineNumber)} target="_blank" rel="noreferrer">{f.filePath}:{f.lineNumber}</a>}
                      </div>
                      <Link href={`/dashboard/review/${f.reviewId}`} className={styles.from}>
                        {row?.title ?? `Pull request #${f.prNumber}`}
                        <small>{repo?.name} #{f.prNumber}</small>
                      </Link>
                    </li>
                  );
                })}
              </ul>
              <Pager {...page.pager} label="Findings, pages" />
            </>
          )}
        </>
      )}
    </>
  );
}
