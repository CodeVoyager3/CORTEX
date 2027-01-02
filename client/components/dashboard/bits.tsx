'use client';

import { Fragment, useState, type ReactNode } from 'react';
import { CortexMark } from '@/components/brand/cortex-logo';
import type { BlastRadiusNode, ReviewBlastItem } from '@/lib/api';
import styles from './dashboard.module.css';
import { riskBand } from './pulls';

export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;

export function timeAgo(iso: string): string {
  const seconds = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (seconds < 60) return 'just now';
  const [size, unit] = seconds < 3600 ? [60, 'minute'] : seconds < 86_400 ? [3600, 'hour'] : seconds < 2_592_000 ? [86_400, 'day'] : [2_592_000, 'month'];
  return `${plural(Math.floor(seconds / (size as number)), unit as string)} ago`;
}

/** Keep in step with `isTestFile` in server/package/ast/languages.ts. */
export const isTestPath = (path: string) =>
  /(^|\/)(__tests__|tests?)\/|\.(test|spec)\.|(^|\/)(test_[^/]*|[^/]*_test|conftest)\.py$|(^|[/_-])(unit)?tests?\.(c|cc|cpp|cxx)$/i.test(path);

/** Lets long paths wrap after a slash instead of mid-word. */
export function Path({ children }: { children: string }) {
  return children.split('/').map((part, i, all) => (
    <Fragment key={i}>{part}{i < all.length - 1 && <>/<wbr /></>}</Fragment>
  ));
}

export function blobUrl(repo: { owner: string; name: string }, sha: string | null | undefined, path: string, line?: number | null) {
  const file = path.split('/').map(encodeURIComponent).join('/');
  return `https://github.com/${repo.owner}/${repo.name}/blob/${sha || 'HEAD'}/${file}${line ? `#L${line}` : ''}`;
}

const BAND = { low: 'Low', moderate: 'Moderate', high: 'High' } as const;

/** The landing page's block meter: always paired with the number and the word. */
export function Blocks({ score, count = 10 }: { score: number; count?: number }) {
  return (
    <span className={styles.blocks} aria-hidden data-band={riskBand(score)} style={{ gridTemplateColumns: `repeat(${count}, 1fr)` }}>
      {Array.from({ length: count }, (_, i) => (
        <i key={i} data-on={i < Math.ceil((score / 100) * count)} style={{ animationDelay: `${i * 18}ms` }} />
      ))}
    </span>
  );
}

export function Risk({ score }: { score: number }) {
  const band = riskBand(score);
  return (
    <span className={styles.risk} data-band={band}>
      <span><b>{score}</b> {BAND[band]}<span className={styles.srOnly}> risk</span></span>
      <Blocks score={score} />
    </span>
  );
}

export const bandLabel = (score: number) => BAND[riskBand(score)];

export const SEVERITIES = ['critical', 'high', 'medium', 'low'] as const;
export const severityRank = (s: string) => {
  const i = SEVERITIES.indexOf(s.toLowerCase() as (typeof SEVERITIES)[number]);
  return i < 0 ? SEVERITIES.length : i;
};
export function Severity({ level }: { level: string }) {
  return <span className={styles.severity} data-level={level.toLowerCase()}>{level.toLowerCase()}</span>;
}

export function PageHead({ title, children, action }: { title: ReactNode; children?: ReactNode; action?: ReactNode }) {
  return (
    <header className={styles.head}>
      <div>
        <h1>{title}</h1>
        {children && <p>{children}</p>}
      </div>
      {action}
    </header>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className={styles.empty}>
      <h2>{title}</h2>
      {children}
    </div>
  );
}

export function Loading({ label }: { label: string }) {
  return (
    <div role="status" className={styles.loading}>
      <CortexMark />
      <span>{label}</span>
    </div>
  );
}

export function Tabs<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: Array<{ value: T; label: string; count?: number }>; onChange: (value: T) => void }) {
  return (
    <div role="group" aria-label={label} className={styles.tabs}>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)}>
          {o.label}
          {o.count !== undefined && <span>{o.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function CopyButton({ text, label }: { text: () => string; label: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text());
      setState('copied');
    } catch {
      setState('failed');
    }
    setTimeout(() => setState('idle'), 2_000);
  };
  return (
    <button type="button" className={styles.quiet} onClick={copy}>
      <span aria-live="polite">{state === 'copied' ? 'Copied' : state === 'failed' ? 'Couldn’t copy' : label}</span>
    </button>
  );
}

const STEP_LIMIT = 12;
type StepItem = Pick<ReviewBlastItem, 'symbolName' | 'filePath' | 'hopDepth'> & { id: string; referenceLine?: number | null } & Partial<Pick<BlastRadiusNode, 'viaSymbol' | 'line'>>;

function Step({ title, items, href }: { title: string; items: StepItem[]; href: (item: StepItem) => string }) {
  const [all, setAll] = useState(false);
  const shown = all ? items : items.slice(0, STEP_LIMIT);
  return (
    <section>
      <h3>{title}<span>{items.length}</span></h3>
      <ul>
        {shown.map((item) => (
          <li key={item.id}>
            <a href={href(item)} target="_blank" rel="noreferrer">
              <b>{item.symbolName}</b>
              <small><Path>{item.filePath}</Path>{item.referenceLine ? `:${item.referenceLine}` : ''}</small>
              {isTestPath(item.filePath) && <em>Test</em>}
            </a>
          </li>
        ))}
      </ul>
      {items.length > shown.length && (
        <button type="button" className={styles.quiet} onClick={() => setAll(true)}>Show {items.length - shown.length} more</button>
      )}
    </section>
  );
}

/** What a change reaches, laid out left to right in the order it travels. */
export function Reach({ changed, items, href }: { changed: string[]; items: StepItem[]; href: (item: StepItem) => string }) {
  const steps = [
    { title: '1 step away', items: items.filter((i) => i.hopDepth <= 1) },
    { title: '2 steps away', items: items.filter((i) => i.hopDepth === 2) },
    { title: '3 steps away', items: items.filter((i) => i.hopDepth >= 3) },
  ].filter((s) => s.items.length > 0);
  const gap = !items.some((i) => i.hopDepth <= 1);
  return (
    <>
    <div className={styles.reach}>
      <section data-changed>
        <h3>Changed<span>{changed.length}</span></h3>
        <ul>
          {changed.slice(0, STEP_LIMIT).map((name) => <li key={name}><b>{name}</b></li>)}
          {changed.length > STEP_LIMIT && <li>and {changed.length - STEP_LIMIT} more</li>}
        </ul>
      </section>
      {steps.map((s) => <Step key={s.title} {...s} href={href} />)}
    </div>
    {gap && <p className={styles.dim}>The steps in between are inside the changed code’s own file, so they aren’t listed.</p>}
    </>
  );
}

/** One page of a list. Goes back to the first page when the list is filtered differently. */
export function usePages<T>(items: T[], size: number, resetKey = '') {
  const [at, setAt] = useState({ key: resetKey, page: 0 });
  const pages = Math.max(1, Math.ceil(items.length / size));
  const page = at.key === resetKey ? Math.min(at.page, pages - 1) : 0;
  return {
    shown: items.slice(page * size, (page + 1) * size),
    pager: { page, pages, size, total: items.length, go: (next: number) => setAt({ key: resetKey, page: next }) },
  };
}

export function Pager({ page, pages, size, total, go, label }: ReturnType<typeof usePages>['pager'] & { label: string }) {
  if (pages < 2) return null;
  return (
    <nav className={styles.pager} aria-label={label}>
      <span role="status">{page * size + 1} to {Math.min(total, (page + 1) * size)} of {total}</span>
      <button type="button" className={styles.secondary} disabled={page === 0} onClick={() => go(page - 1)}>Previous</button>
      <button type="button" className={styles.secondary} disabled={page === pages - 1} onClick={() => go(page + 1)}>Next</button>
    </nav>
  );
}
