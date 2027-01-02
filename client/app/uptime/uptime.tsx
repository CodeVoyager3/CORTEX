'use client';

import '@fontsource-variable/inter-tight';
import { Database, GitPullRequest, Server } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import { FaGithub } from 'react-icons/fa';
import { CortexLogo, CortexMark } from '@/components/brand/cortex-logo';
import { getUptime, type UptimeInfo, type UptimePart, type UptimeRange } from '@/lib/api';
import styles from './uptime.module.css';

type Row = UptimePart | 'overall';
type RangeName = 'day' | 'month';
type Live = { state: 'checking' } | { state: 'answered'; info: UptimeInfo; ms: number } | { state: 'silent'; at: number };

const EVERY_MS = 20_000;
const GIVE_UP_MS = 9_000;
const PARTS: Array<{ part: UptimePart; name: string; icon: ReactNode }> = [
  { part: 'server', name: 'Server', icon: <Server size={19} /> },
  { part: 'database', name: 'Database', icon: <Database size={19} /> },
  { part: 'jobs', name: 'Checking pull requests', icon: <GitPullRequest size={19} /> },
  { part: 'github', name: 'GitHub', icon: <FaGithub size={19} /> },
];
const nameOf = (part: UptimePart) => PARTS.find((p) => p.part === part)!.name;
const list = new Intl.ListFormat('en', { type: 'conjunction' });
const LENGTH: Record<RangeName, number> = { day: 36, month: 30 };

/** Rounded down, so that 100% always means all of it. */
const percent = (share: number) => `${share === 1 ? '100' : (Math.floor(share * 10_000) / 100).toFixed(2)}%`;
const duration = (minutes: number) => {
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? '' : 's'}`;
  const hours = Math.floor(minutes / 60), rest = Math.round(minutes % 60);
  return `${hours} hour${hours === 1 ? '' : 's'}${rest ? ` ${rest} min` : ''}`;
};
const day = (at: number) => new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' }).format(at);
const clock = (at: number) => new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' }).format(at);

const level = (share: number | null) => (share === null ? 'none' : share >= 0.999 ? 'up' : share > 0.5 ? 'partly' : 'down');

/** Moves a saved range to where it belongs now. What happened since it was saved isn't known. */
function moveTo(range: UptimeRange, now: number): UptimeRange {
  const count = range.bars.server.length;
  const end = new Date(range.from).getTime() + count * range.step;
  const late = Math.min(count, Math.max(0, Math.ceil((now - end) / range.step)));
  if (late === 0) return range;
  const bars = {} as UptimeRange['bars'], total = {} as UptimeRange['total'];
  for (const row of Object.keys(range.bars) as Row[]) {
    bars[row] = [...range.bars[row].slice(late), ...Array<null>(late).fill(null)];
    const known = bars[row].filter((share) => share !== null);
    total[row] = known.length > 0 ? known.reduce((sum, share) => sum + share, 0) / known.length : null;
  }
  return { ...range, from: new Date(new Date(range.from).getTime() + late * range.step).toISOString(), bars, total };
}

/** What one bar stands for, in words. */
function describe(range: UptimeRange, name: RangeName, at: number, share: number | null): string {
  const from = new Date(range.from).getTime() + at * range.step, to = from + range.step;
  const when = name === 'day' ? `${day(from)}, ${clock(from)} to ${clock(to)}` : `${day(from)}, ${clock(from)} to ${day(to)}, ${clock(to)}`;
  if (share === null) return `${when}: nothing recorded`;
  const lost = Math.round(((1 - share) * range.step) / 60_000);
  return `${when}: ${lost < 1 ? 'working all the time' : `not working for about ${duration(lost)}`}`;
}

/** Asks the server over and over whether it's there, while anyone is looking. */
function useLive(): Live {
  const [live, setLive] = useState<Live>({ state: 'checking' });
  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const ask = async () => {
      if (!document.hidden) {
        const started = performance.now();
        try {
          const info = await getUptime(AbortSignal.timeout(GIVE_UP_MS));
          if (!stopped) setLive({ state: 'answered', info, ms: Math.round(performance.now() - started) });
        } catch {
          if (!stopped) setLive({ state: 'silent', at: Date.now() });
        }
      }
      if (!stopped) timer = setTimeout(ask, EVERY_MS);
    };
    const back = () => {
      if (document.hidden) return;
      clearTimeout(timer);
      void ask();
    };
    void ask();
    document.addEventListener('visibilitychange', back);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', back);
    };
  }, []);
  return live;
}

export function Uptime({ known }: { known: UptimeInfo | null }) {
  const live = useLive();
  const [view, setView] = useState<RangeName>('day');
  const [told, setTold] = useState<{ row: Row; at: number } | null>(null);

  const now = live.state === 'answered' ? live.info.live : null;
  const fresh = live.state === 'answered' ? live.info.history : null;
  const history = fresh ?? known?.history ?? null;
  const saved = fresh ? null : known?.live.checkedAt;
  const at = live.state === 'silent' ? live.at : live.state === 'answered' ? new Date(live.info.live.checkedAt).getTime() : null;
  const range = history && (at === null ? history.ranges[view] : moveTo(history.ranges[view], at));
  const works = (row: Row): boolean | null =>
    live.state === 'checking' ? null
      : live.state === 'silent' ? (row === 'server' || row === 'overall' ? false : null)
        : row === 'overall' ? now!.server && now!.database && now!.jobs : now![row];

  const broken = now ? PARTS.filter(({ part }) => !now[part]) : [];
  const ready = works('overall');
  const headline = live.state === 'checking' ? 'Checking Cortex…'
    : live.state === 'silent' ? 'Cortex isn’t answering.'
      : !ready ? 'Cortex is having trouble.' : 'Cortex is ready.';
  const detail = live.state === 'checking' ? 'This takes a moment.'
    : live.state === 'silent' ? 'The server can’t be reached. New pull requests will be checked once it’s back. This page keeps trying.'
      : broken.length === 0 ? `Everything works. The server answered in ${live.ms.toLocaleString()} ms.`
        : ready ? 'Cortex itself works, but GitHub isn’t answering, so signing in and checking pull requests may fail.'
          : `${list.format(broken.map((p) => p.name))} ${broken.length === 1 ? 'isn’t' : 'aren’t'} working right now.`;

  const bars = (row: Row, name: string) => {
    const shares = range?.bars[row] ?? Array.from({ length: LENGTH[view] }, () => null);
    const total = range?.total[row] ?? null;
    return (
      <div
        className={styles.bars}
        role="img"
        aria-label={total === null ? `${name}: nothing recorded yet` : `${name}: working ${percent(total)} of the last ${view === 'day' ? '24 hours' : '30 days'}`}
        style={{ gridTemplateColumns: `repeat(${shares.length}, minmax(0, 1fr))` }}
        onPointerLeave={(e) => e.pointerType === 'mouse' && setTold(null)}
      >
        {shares.map((share, i) => {
          // The last bar is the present, so what was just seen counts more than what was recorded.
          const is = i === shares.length - 1 && works(row) === false ? 'down' : level(share);
          return (
            <span key={`${view}-${i}`} data-told={(told?.row === row && told.at === i) || undefined} onPointerEnter={() => setTold({ row, at: i })} onPointerDown={() => setTold({ row, at: i })}>
              <i data-is={is} style={{ animationDelay: `${i * 22}ms` }} />
            </span>
          );
        })}
      </div>
    );
  };

  const line = (row: Row, name: string, icon: ReactNode) => {
    const ok = works(row);
    const total = range?.total[row] ?? null;
    return (
      <section key={row} className={styles.row} data-row={row}>
        <h3>
          {icon}
          <span>{name}</span>
          <em data-ok={ok ?? 'unknown'}><span className={styles.srOnly}>{ok === null ? 'not known' : ok ? 'working' : 'not working'}</span></em>
          <small>{total === null ? '' : percent(total)}</small>
        </h3>
        {bars(row, name)}
      </section>
    );
  };

  return (
    <div className={styles.page}>
      <header>
        <Link href="/" aria-label="Cortex home"><CortexLogo /></Link>
        <Link href="/dashboard">Dashboard</Link>
      </header>
      <main>
        <div className={styles.now} role="status" data-state={live.state === 'checking' ? 'checking' : ready ? (broken.length ? 'partly' : 'up') : 'down'}>
          <h1><i aria-hidden />{headline}</h1>
          <p>{detail}</p>
        </div>

        <div className={styles.card}>
          <div className={styles.cardHead}>
            <h2>Uptime</h2>
            <div role="group" aria-label="How far back">
              {(['day', 'month'] as const).map((name) => (
                <button key={name} type="button" aria-pressed={view === name} onClick={() => { setView(name); setTold(null); }}>{name === 'day' ? '24 hours' : '30 days'}</button>
              ))}
            </div>
          </div>
          <div className={styles.rows}>
            {PARTS.map(({ part, name, icon }) => line(part, name, icon))}
            {line('overall', 'Cortex overall', <CortexMark />)}
          </div>
          <p className={styles.told}>
            {told && range ? <><b>{told.row === 'overall' ? 'Cortex overall' : nameOf(told.row)}</b> {describe(range, view, told.at, range.bars[told.row][told.at] ?? null)}</>
              : !history ? (live.state === 'checking' ? 'Loading the history…' : live.state === 'silent' ? 'The history comes back with the server.' : 'The history isn’t available yet.')
                : saved && live.state !== 'checking' ? `Saved ${day(new Date(saved).getTime())}, ${clock(new Date(saved).getTime())}. Newer history comes back with the ${live.state === 'silent' ? 'server' : 'database'}.`
                : <span className={styles.key}><i data-is="up" />Working<i data-is="partly" />Partly<i data-is="down" />Not working<i data-is="none" />Nothing recorded</span>}
          </p>
        </div>

        {/* Times are in the visitor's own time zone, which only their browser knows. */}
        {history && live.state !== 'checking' && (
          <section className={styles.past}>
            <h2>Last 30 days</h2>
            {history.incidents.length === 0 ? <p>No problems{history.since && ` since ${day(new Date(history.since).getTime())}, when recording began`}.</p> : (
              <ul>
                {history.incidents.map((i) => (
                  <li key={`${i.part}${i.from}`}>
                    <b>{nameOf(i.part)}</b>
                    <span>Not working for about {duration(i.minutes)}</span>
                    <time dateTime={i.from}>{day(new Date(i.from).getTime())}, {clock(new Date(i.from).getTime())}</time>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
        <p className={styles.how}>Cortex checks itself once a minute. Minutes without a check are minutes the server wasn’t running. GitHub’s own trouble is shown, but doesn’t count against Cortex.</p>
      </main>
    </div>
  );
}
