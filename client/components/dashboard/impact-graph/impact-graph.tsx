'use client';

import { ArrowUpRight, Maximize2, Minimize2, Minus, Pause, Play, Plus, RotateCcw } from 'lucide-react';
import Link from 'next/link';
import { Fragment, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import type { ImpactLink } from '@/lib/api';
import { Path, Tabs, isTestPath, plural } from '../bits';
import dash from '../dashboard.module.css';
import { codeHref } from '../search';
import styles from './impact-graph.module.css';
import { layoutImpact, pathTo, reachOf, type AffectedCode, type ChangedCode, type Layout } from './layout';
import { ImpactScene } from './scene';

interface Props {
  /** What goes in the middle: one function, or everything a pull request changed. Keep it stable between renders. */
  changed: ChangedCode[];
  /** What depends on it. Only the closest are drawn. */
  nodes: Array<Omit<AffectedCode, 'isTest'> & { referenceLine?: number | null }>;
  links: ImpactLink[];
  /** How many there are, which can be more than `nodes`. */
  total: number;
  /** The middle is what a pull request changed, rather than a function someone looked up. */
  pull?: boolean;
  /** Changed names that nothing outside the changed files was found using. */
  unused?: number;
  repoId: string;
  blobUrl: (file: string, line: number | null | undefined, changed: boolean) => string;
  /** 3D isn't available here. */
  onUnavailable: () => void;
}

const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Lets long names wrap after a dot or underscore instead of mid-word. */
const Name = ({ children }: { children: string }) =>
  children.split(/(?<=[._:])(?=[^._:])/).map((part, i) => <Fragment key={i}>{i > 0 && <wbr />}{part}</Fragment>);
/** As many as can be drawn and still be read. */
const LIMIT = 150;
const away = (steps: number) => `${plural(steps, 'step')} away`;

/** The path as people read it, with the steps that aren't dots of their own. */
function stepsTo(id: string, layout: Layout) {
  const path = pathTo(id, layout);
  return path.flatMap((at, i) => {
    const node = layout.nodes.find((n) => n.id === at)!;
    const through = i > 0 ? layout.links.find((l) => l.from === at && l.to === path[i - 1])?.through ?? [] : [];
    return [...through.map((name, k) => ({ key: `${at}-${k}`, name, node: null })), { key: at, name: node.name, node }];
  });
}

export default function ImpactGraph({ changed, nodes: all, links: allLinks, total, pull = false, unused = 0, repoId, blobUrl, onUnavailable }: Props) {
  const frame = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const labels = useRef<HTMLDivElement>(null);
  const filters = useRef<HTMLDivElement>(null);
  const tools = useRef<HTMLDivElement>(null);
  const scene = useRef<ImpactScene | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [steps, setSteps] = useState(3);
  const [tests, setTests] = useState(true);
  const [motion, setMotion] = useState(() => !calm());
  const [full, setFull] = useState(false);
  const nodes = useMemo(
    () => [...all].sort((a, b) => a.hopDepth - b.hopDepth).slice(0, LIMIT).map((n): AffectedCode => ({ ...n, line: n.line ?? n.referenceLine, isTest: isTestPath(n.filePath) })),
    [all],
  );
  const links = useMemo(() => {
    const drawn = new Set([...changed, ...nodes].map((n) => n.id));
    return allLinks.filter((l) => drawn.has(l.from) && drawn.has(l.to));
  }, [allLinks, changed, nodes]);
  const layout = useMemo(() => layoutImpact(changed, nodes, links), [changed, nodes, links]);
  const single = changed.length === 1;
  const reached = useMemo(() => changed.map((c) => ({ ...c, reach: reachOf(c.id, layout).size - 1 })).sort((a, b) => b.reach - a.reach), [changed, layout]);
  const title = single ? changed[0]!.name : `${changed.length} changes`;

  const unavailable = useRef(onUnavailable);
  useEffect(() => {
    unavailable.current = onUnavailable;
  });
  useEffect(() => {
    try {
      scene.current = new ImpactScene({
        canvas: canvas.current!, labels: labels.current!, controls: [filters.current!, tools.current!], layout, motion: !calm(),
        onSelect: setSelected, onLost: () => unavailable.current(),
      });
    } catch {
      unavailable.current();
    }
    return () => {
      scene.current?.dispose();
      scene.current = null;
    };
  }, [layout]);
  useEffect(() => scene.current?.setFilter({ steps, tests }), [steps, tests, layout]);
  useEffect(() => scene.current?.select(selected), [selected, layout]);
  useEffect(() => scene.current?.setMotion(motion), [motion, layout]);
  useEffect(() => {
    const changed = () => setFull(document.fullscreenElement === frame.current);
    document.addEventListener('fullscreenchange', changed);
    return () => document.removeEventListener('fullscreenchange', changed);
  }, []);

  const shown = layout.nodes.filter((n) => n.hop > 0 && n.hop <= steps && (tests || !n.isTest));
  const hasTests = nodes.some((n) => n.isTest);
  const farthest = Math.max(...layout.nodes.map((n) => n.hop));
  // A node that has been filtered away can't stay selected.
  const middle = layout.nodes.filter((n) => n.hop === 0);
  const picked = [...middle, ...shown].find((n) => n.id === selected);
  const source = nodes.find((n) => n.id === picked?.id);
  const origin = changed.find((n) => n.id === picked?.id);
  const opens = source?.opens ?? (pull && origin?.opens);
  const choose = (id: string | null) => setSelected(id);
  const filter = (next: { steps?: number; tests?: boolean }) => {
    const to = { steps, tests, ...next };
    setSteps(to.steps);
    setTests(to.tests);
    if (picked && (picked.hop > to.steps || (picked.isTest && !to.tests))) setSelected(null);
  };

  const keys = (e: KeyboardEvent) => {
    if (e.target !== e.currentTarget || e.ctrlKey || e.metaKey || e.altKey) return;
    const order = [...middle, ...shown];
    const at = order.findIndex((n) => n.id === selected);
    const act: Record<string, () => void> = {
      ArrowRight: () => (e.shiftKey ? scene.current?.turn(0.25, 0) : choose(order[(at + 1) % order.length]!.id)),
      ArrowLeft: () => (e.shiftKey ? scene.current?.turn(-0.25, 0) : choose(order[(at <= 0 ? order.length : at) - 1]!.id)),
      '+': () => scene.current?.zoom(0.85),
      '=': () => scene.current?.zoom(0.85),
      '-': () => scene.current?.zoom(1.18),
      Escape: () => choose(null),
    };
    if (!act[e.key] || (e.key === 'Escape' && !selected)) return;
    e.preventDefault();
    act[e.key]!();
  };

  const button = (label: string, icon: ReactNode, run: () => void) => (
    <button type="button" aria-label={label} title={label} onClick={run}>{icon}</button>
  );

  return (
    <div ref={frame} className={styles.frame}>
      <div className={styles.stage}>
        <div
          className={styles.view}
          tabIndex={0}
          role="application"
          aria-label={`3D graph of ${plural(shown.length, 'place')} that depend on ${title}. Left and right arrows move between them, plus and minus zoom, Escape clears.`}
          onKeyDown={keys}
        >
          <canvas ref={canvas} aria-hidden />
          <div ref={labels} className={styles.labels} aria-hidden />
        </div>
        <div ref={filters} className={styles.filters}>
          {farthest > 1 && (
            <Tabs
              label="How far to follow"
              value={String(Math.min(steps, farthest))}
              options={Array.from({ length: farthest }, (_, i) => ({ value: String(i + 1), label: i === 0 ? '1 step' : `${i + 1} steps` }))}
              onChange={(v) => filter({ steps: Number(v) })}
            />
          )}
          {hasTests && <label><input type="checkbox" checked={tests} onChange={(e) => filter({ tests: e.target.checked })} />Tests</label>}
        </div>
        <div ref={tools} className={styles.tools}>
          {button(motion ? 'Pause movement' : 'Start movement', motion ? <Pause size={17} /> : <Play size={17} />, () => setMotion(!motion))}
          {button('Zoom in', <Plus size={18} />, () => scene.current?.zoom(0.8))}
          {button('Zoom out', <Minus size={18} />, () => scene.current?.zoom(1.25))}
          {button('Reset view', <RotateCcw size={17} />, () => { choose(null); scene.current?.reset(); })}
          {typeof document !== 'undefined' && document.fullscreenEnabled && button(
            full ? 'Leave full screen' : 'Full screen',
            full ? <Minimize2 size={17} /> : <Maximize2 size={17} />,
            () => void (full ? document.exitFullscreen() : frame.current?.requestFullscreen())?.catch(() => {}),
          )}
        </div>
      </div>

      <div className={styles.panel}>
        <div className={dash.srOnly} role="status">{picked ? `${picked.name}, ${picked.hop ? away(picked.hop) : pull ? 'changed here' : 'the function you’re looking at'}${picked.file && `, in ${picked.file}`}` : ''}</div>
        {!picked || (picked.hop === 0 && single) ? (
          <>
            <h3 className={styles.name}><Name>{title}</Name></h3>
            <p>{total === 1 ? '1 place depends' : `${total.toLocaleString()} places depend`} on {single ? 'it' : 'them'}{total > nodes.length ? `. The graph shows the closest ${nodes.length}.` : '.'}</p>
            <ul className={styles.key}>
              <li><i data-step="0" />{pull ? 'Changed here' : 'The function you’re looking at'}{pull && <span>{middle.length}</span>}</li>
              {[1, 2, 3].map((step) => {
                const n = layout.nodes.filter((x) => x.hop === step && !x.isTest).length;
                return n > 0 && <li key={step}><i data-step={step} />{away(step)}<span>{n}</span></li>;
              })}
              {hasTests && <li><i data-step="test" />Tests<span>{nodes.filter((n) => n.isTest).length}</span></li>}
              {links.some((l) => !l.certain) && <li><i data-step="maybe" />Likely, not certain</li>}
            </ul>
            {!single && (
              <>
                <h4>What each change reaches</h4>
                <ul className={styles.changes}>
                  {reached.map((c) => <li key={c.id}><button type="button" onClick={() => choose(c.id)}><b><Name>{c.name}</Name></b><span>{c.reach}</span></button></li>)}
                </ul>
              </>
            )}
            {unused > 0 && <p>{unused === 1 ? 'One other name was changed, and nothing outside the changed files was found using it.' : `${unused} other names were changed, and nothing outside the changed files was found using them.`}</p>}
            <p className={styles.hint}>Drag to turn it. Pick a dot to see how the change gets there{!single && ', or a change to see what it reaches'}.</p>
          </>
        ) : (
          <>
            <h3 className={styles.name}><Name>{picked.name}</Name></h3>
            {picked.file && <p><Path>{picked.file}</Path>{source?.line ? `:${source.line}` : ''}</p>}
            {picked.hop > 0
              ? <p>{away(picked.hop)}{picked.isTest ? ', a test' : ''}.{picked.dependents > 0 && ` ${plural(picked.dependents, 'other place')} here ${picked.dependents === 1 ? 'depends' : 'depend'} on it.`}</p>
              : <p>Changed here. It reaches {plural(reached.find((c) => c.id === picked.id)?.reach ?? 0, 'place')}, directly or through others.</p>}
            {picked.hop > 0 && <h4>How the change gets there</h4>}
            <ol className={styles.path}>
              {picked.hop > 0 && stepsTo(picked.id, layout).map(({ key, name, node }) => (
                <li key={key} data-step={node?.hop ?? 'inside'} aria-current={node === picked || undefined}>
                  {node ? <button type="button" onClick={() => choose(node.id)}><Name>{name}</Name></button> : <p><Name>{name}</Name><small>In a changed file</small></p>}
                </li>
              ))}
            </ol>
            <div className={styles.actions}>
              {opens && <Link className={dash.secondary} href={codeHref(picked.name, repoId, picked.file)}>Explore this</Link>}
              {picked.file && <a className={dash.quiet} href={blobUrl(picked.file, source?.line, picked.hop === 0)} target="_blank" rel="noreferrer">Open on GitHub<ArrowUpRight aria-hidden size={15} /></a>}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
