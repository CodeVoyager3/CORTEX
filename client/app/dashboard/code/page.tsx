'use client';

import { ArrowLeft } from 'lucide-react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { Empty, Loading, PageHead, Path, Reach, Risk, Tabs, blobUrl, plural } from '@/components/dashboard/bits';
import styles from '@/components/dashboard/dashboard.module.css';
import { codeHref, useSymbolSearch } from '@/components/dashboard/search';
import { errorText, useWorkspace } from '@/components/dashboard/workspace';
import { getDependencies, getHotspots, type DependenciesResponse, type HotspotsResponse } from '@/lib/api';

// The 3D library is large, so it's only fetched by those who open a function.
const ImpactGraph = dynamic(() => import('@/components/dashboard/impact-graph/impact-graph'), {
  ssr: false,
  loading: () => <Loading label="Drawing the graph" />,
});

function SymbolView({ symbol, repoId, file }: { symbol: string; repoId?: string; file?: string }) {
  const { repos } = useWorkspace();
  const key = `${repoId ?? ''}:${file ?? ''}:${symbol}`;
  const [view, setView] = useState<'graph' | 'list'>('graph');
  const [flat, setFlat] = useState(false);
  const [state, setState] = useState<{ key: string; data: DependenciesResponse | null; error: string }>({ key: '', data: null, error: '' });
  useEffect(() => {
    let stopped = false;
    getDependencies(symbol, repoId, file)
      .then((data) => !stopped && setState({ key, data, error: '' }))
      .catch((err) => !stopped && setState({ key, data: null, error: errorText(err, 'This function couldn’t be loaded.') }));
    return () => {
      stopped = true;
    };
  }, [symbol, repoId, file, key]);

  const back = <Link href="/dashboard/code" className={styles.back}><ArrowLeft aria-hidden size={17} />Code explorer</Link>;
  if (state.key !== key) return <>{back}<Loading label={`Tracing ${symbol}`} /></>;
  if (!state.data?.found) {
    return <>{back}<Empty title={state.error ? 'That didn’t load' : `${symbol} wasn’t found`}><p>{state.error || 'It may have been renamed or removed since the repository was last read.'}</p></Empty></>;
  }

  const { matches, dependencies, blastRadius } = state.data;
  const main = matches[0]!;
  const repo = repos.find((r) => r.id === main.repositoryId);
  const nodes = blastRadius?.nodes ?? [];
  const links = blastRadius?.links;
  const total = blastRadius?.total ?? nodes.length;
  const href = (path: string, line?: number | null) => (repo ? blobUrl(repo, repo.lastIndexedSha, path, line) : '#');

  return (
    <article>
      {back}
      <header className={styles.reviewHead}>
        <h1 className={styles.symbol}>{symbol}</h1>
        <p>
          <a href={href(main.filePath, main.startLine)} target="_blank" rel="noreferrer">{main.filePath}{main.startLine ? `:${main.startLine}` : ''}</a> in {main.repository}
          {matches.length > 1 && <>, and {plural(matches.length - 1, 'other place')} with the same name</>}
        </p>
      </header>

      <section className={styles.block}>
        <h2>If you change this<span>{total}</span></h2>
        {nodes.length === 0 ? <p className={styles.dim}>Nothing else in the repository was found calling it.</p> : (
          <>
            <div className={styles.reachHead}>
              <Risk score={blastRadius!.riskScore} />
              {links && !flat && <Tabs label="Show as" value={view} options={[{ value: 'graph', label: 'Graph' }, { value: 'list', label: 'List' }]} onChange={setView} />}
            </div>
            {links && !flat && view === 'graph' ? (
              <ImpactGraph
                key={key}
                root={{ name: symbol, file: main.filePath, line: main.startLine }}
                nodes={nodes}
                links={links}
                total={total}
                repoId={main.repositoryId}
                blobUrl={href}
                onUnavailable={() => setFlat(true)}
              />
            ) : (
              <>
                {flat && <p className={styles.dim}>This browser can’t show the 3D graph, so here it is as a list.</p>}
                <Reach changed={[symbol]} items={nodes} href={(n) => href(n.filePath, n.line)} />
                {total > nodes.length && <p className={styles.dim}>These are the closest {nodes.length} of {total.toLocaleString()}.</p>}
              </>
            )}
          </>
        )}
      </section>

      {dependencies.length > 0 && (
        <section className={styles.block}>
          <h2>What it uses<span>{dependencies.length}</span></h2>
          <ul className={styles.uses}>
            {dependencies.map((d) => {
              const [, name, where] = /^(.+) \((.+)\)$/.exec(d) ?? [];
              return (
                <li key={d}>
                  {name ? <Link href={codeHref(name, main.repositoryId, where)}><b>{name}</b><small><Path>{where!}</Path></small></Link> : <a href={href(d)} target="_blank" rel="noreferrer"><b>{d}</b></a>}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {main.content && (
        <section className={styles.block}>
          <h2>Code</h2>
          <div className={styles.codeBox}><pre tabIndex={0}>{main.content}</pre></div>
        </section>
      )}
    </article>
  );
}

function Hotspots({ repoId }: { repoId?: string }) {
  const [state, setState] = useState<{ key: string; data: HotspotsResponse | null }>({ key: '-', data: null });
  const key = repoId ?? '';
  useEffect(() => {
    let stopped = false;
    getHotspots(repoId)
      .then((data) => !stopped && setState({ key, data }))
      .catch(() => !stopped && setState({ key, data: null }));
    return () => {
      stopped = true;
    };
  }, [repoId, key]);
  if (state.key !== key) return <Loading label="Looking through your code" />;
  if (!state.data) return <Empty title="Suggestions didn’t load"><p>Search still works.</p></Empty>;

  const lists = [
    { title: 'Used a lot, with no tests', items: state.data.unprotectedHotspots.map((s) => ({ ...s, why: plural(s.fanIn, 'caller') })) },
    { title: 'Large functions', items: state.data.godFunctions.map((s) => ({ ...s, why: plural(s.lines, 'line') })) },
    { title: 'Possibly unused', items: state.data.deadSymbols.map((s) => ({ ...s, why: plural(s.lines, 'line') })) },
  ].filter((l) => l.items.length > 0);
  if (lists.length === 0) return <Empty title="Nothing stands out"><p>Search for a function to see what depends on it.</p></Empty>;
  return (
    <div className={styles.hotspots}>
      {lists.map((l) => (
        <section key={l.title}>
          <h2>{l.title}</h2>
          <ul>
            {l.items.map((s) => (
              <li key={`${s.filePath}-${s.symbolName}`}>
                <Link href={codeHref(s.symbolName, repoId, s.filePath)}><b>{s.symbolName}</b><small><Path>{s.filePath}</Path></small><span>{s.why}</span></Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function Explorer() {
  const params = useSearchParams();
  const { scope, repos, loaded } = useWorkspace();
  const [query, setQuery] = useState('');
  const { symbols, loading, failed } = useSymbolSearch(query, scope?.id);
  const symbol = params.get('symbol');
  if (!loaded) return <Loading label="Opening the code explorer" />;
  if (symbol) return <SymbolView symbol={symbol} repoId={params.get('in') ?? scope?.id} file={params.get('file') ?? undefined} />;

  const searching = query.trim().length >= 2;
  return (
    <>
      <PageHead title="Code explorer">Find a function to see what would be affected if you changed it.</PageHead>
      <input type="search" className={`${styles.input} ${styles.wide}`} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Function or class name" aria-label="Search functions and classes" spellCheck={false} />
      {searching ? (
        loading ? <Loading label="Searching" /> : symbols.length === 0 ? (
          <Empty title={failed ? 'Search isn’t responding' : `Nothing called “${query.trim()}”`} />
        ) : (
          <ul className={styles.uses}>
            {symbols.map((s) => (
              <li key={`${s.repositoryId}-${s.filePath}-${s.name}`}>
                <Link href={codeHref(s.name, s.repositoryId, s.filePath)}><b>{s.name}</b><small>{scope || repos.length < 2 ? '' : `${repos.find((r) => r.id === s.repositoryId)?.name ?? ''} `}{s.filePath}</small></Link>
              </li>
            ))}
          </ul>
        )
      ) : repos.length === 0 ? <Empty title="No repositories yet"><p><Link href="/dashboard/repositories">Add one</Link> to explore its code.</p></Empty> : <Hotspots repoId={scope?.id} />}
    </>
  );
}

export default function CodePage() {
  return <Suspense><Explorer /></Suspense>;
}
