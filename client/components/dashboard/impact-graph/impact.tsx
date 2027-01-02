'use client';

import dynamic from 'next/dynamic';
import { useState, type ComponentProps, type ReactNode } from 'react';
import { Loading, Tabs } from '../bits';
import styles from '../dashboard.module.css';
import type ImpactGraphView from './impact-graph';

// The 3D library is large, so it's only fetched by those who get to see a graph.
const ImpactGraph = dynamic(() => import('./impact-graph'), { ssr: false, loading: () => <Loading label="Drawing the graph" /> });

type GraphProps = Omit<ComponentProps<typeof ImpactGraphView>, 'onUnavailable'>;

/** What a change affects, as a graph or as a list. Only the list where there are no links, or no 3D. */
export function Impact({ graph, lead, children }: { graph: GraphProps | null; lead?: ReactNode; children: ReactNode }) {
  const [view, setView] = useState<'graph' | 'list'>('graph');
  const [flat, setFlat] = useState(false);
  const can = graph !== null && !flat;
  return (
    <>
      {(lead || can) && (
        <div className={styles.reachHead}>
          {lead}
          {can && <Tabs label="Show as" value={view} options={[{ value: 'graph', label: 'Graph' }, { value: 'list', label: 'List' }]} onChange={setView} />}
        </div>
      )}
      {can && view === 'graph' ? <ImpactGraph {...graph} onUnavailable={() => setFlat(true)} /> : (
        <>
          {flat && <p className={styles.dim}>This browser can’t show the 3D graph, so here it is as a list.</p>}
          {children}
        </>
      )}
    </>
  );
}
