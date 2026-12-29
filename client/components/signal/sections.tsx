'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Canvas, type Frame, prefersReducedMotion, Scramble, Slice, useInView } from './fx';
import { ascii, backdrop, type Kind, LILAC, ring, SAGE, tile } from './tiles';
import s from './signal.module.css';
import { CortexMark } from '@/components/brand/cortex-logo';
import { FAQ_ITEMS, GITHUB_REPO_URL } from '../blueprint/data';
import type { InstallTarget } from '../blueprint/live-data';
import { EXCERPTS, excerptUrl, RESULT } from './evidence';

const external = (t: InstallTarget) => (t.external ? { target: '_blank', rel: 'noreferrer' } : {});

export function Backdrop() {
  return <div className={s.backdrop}><Canvas draw={backdrop} className={s.fill} fps={2} /></div>;
}

export function Nav({ installTarget }: { installTarget: InstallTarget }) {
  const [past, setPast] = useState(false);
  useEffect(() => {
    const on = () => setPast(window.scrollY > window.innerHeight * 0.7);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  return (
    <header className={s.nav} data-show={past}>
      <a href="#top" className={s.brand}><CortexMark />Cortex</a>
      <nav aria-label="Main">
        <a href="#reach">Reach</a>
        <a href="#trace">Trace</a>
        <a href="#score">Score</a>
        <a href="#faq">Questions</a>
      </nav>
      <div className={s.navEnd}>
        <a href="/dashboard">Dashboard</a>
        <a className={s.navButton} href={installTarget.href} {...external(installTarget)}>Get started</a>
      </div>
    </header>
  );
}

/* ── the staircase of patterns: [kind, column, row, height, step] ─── */
const STAIRS: Array<[Kind, number, number, number, number]> = [
  ['hatch', 0, 4.95, 1, 0], ['dither', 1, 4.7, 1.5, 1], ['circuit', 1, 3.7, 1, 2],
  ['halftone', 2, 3.5, 1.5, 3], ['hex', 2, 2.5, 1, 4], ['field', 3, 2.25, 1.5, 5],
  ['bars', 3, 1.25, 1, 6], ['waves', 4, 1, 1.5, 7], ['plus', 4, 0, 1, 8],
];
const ROWS = 6.25;

export function Reach() {
  return (
    <section className={s.reach} id="reach">
      <div>
        <h2 className={s.display}><Scramble text="A diff shows the lines. Not what they hit." /></h2>
        <p className={s.lede}>One edited function can reach callers you never opened. Cortex follows the change outward, up to three steps.</p>
      </div>
      <div className={s.stairs} aria-hidden>
        {STAIRS.map(([kind, col, row, size, step]) => (
          <Slice key={kind} className={s.stair} delay={step * 90} style={{ left: `${col * 20}%`, top: `${(row / ROWS) * 100}%`, width: '20%', height: `${(size / ROWS) * 100}%` }}>
            <Canvas draw={tile(kind)} className={s.fill} />
          </Slice>
        ))}
      </div>
    </section>
  );
}

/* ── the ring, the pattern blocks and the code ────────────────────── */
const hit = (l: string) => /cancelBody|then\(cancelReturnedBody/.test(l);
const FILES = ['body.ts', 'timeout.ts', 'Ky.ts', 'index.ts'];

export function Trace() {
  const [active, setActive] = useState(0);
  const [held, setHeld] = useState(false);
  const [ref, seen] = useInView<HTMLDivElement>(0.3);
  useEffect(() => {
    if (!seen || held || prefersReducedMotion()) return;
    const id = window.setInterval(() => setActive((a) => (a + 1) % EXCERPTS.length), 3600);
    return () => window.clearInterval(id);
  }, [seen, held]);
  const all = EXCERPTS.flatMap((c) => [...c.lines, ' ']);
  const file = EXCERPTS[active];
  return (
    <section className={s.trace} id="trace" ref={ref}>
      <Canvas draw={ring(FILES)} className={s.ring} />
      <Slice className={s.blockA}><Canvas draw={tile('dither')} className={s.fill} /></Slice>
      <Slice className={s.blockB} delay={140}><Canvas draw={tile('hex')} className={s.fill} /></Slice>
      <Slice className={s.blockC} delay={260}><Canvas draw={tile('hatch')} className={s.fill} /></Slice>
      <Slice className={s.blockD} delay={360}><Canvas draw={tile('halftone')} className={s.fill} /></Slice>

      <div className={s.traceHead}>
        <h2 className={s.display}><Scramble text="Every dependent, with its evidence." /></h2>
        <p className={s.lede}>Real code from ky, a popular open-source HTTP client. Change <b>cancelBody</b> and Cortex lists who depends on it.</p>
        <p className={s.check}>Checked with the compiler: renaming it broke Ky.ts and timeout.ts. Cortex had listed both.</p>
      </div>

      <Slice className={s.ticker} delay={420}>
        <pre aria-hidden>
          <span>
            {[...all, ...all].map((l, i) => <code key={i} data-hit={hit(l)}>{l}</code>)}
          </span>
        </pre>
      </Slice>

      <div className={s.code} onPointerEnter={() => setHeld(true)} onPointerLeave={() => setHeld(false)}>
        <div role="tablist" aria-label="Code from ky">
          {EXCERPTS.map((c, i) => (
            <button key={c.from} role="tab" aria-selected={i === active} onClick={() => setActive(i)}>
              <span>{c.name}</span><span>{c.note}</span>
            </button>
          ))}
        </div>
        <pre key={active}>
          {file.lines.map((l, i) => (
            <code key={i} style={{ animationDelay: `${i * 90}ms` }} data-hit={hit(l)}><i>{file.from + i}</i>{l}</code>
          ))}
        </pre>
        <p className={s.source}>
          <a href={excerptUrl(file)} target="_blank" rel="noreferrer">{file.path} at {RESULT.commit}</a>
          <a href="/third-party/ky-license.txt">ky, MIT licence</a>
        </p>
      </div>
    </section>
  );
}

/* ── score ────────────────────────────────────────────────────────── */
export function Score() {
  const [ref, seen] = useInView<HTMLDivElement>(0.4);
  const [n, setN] = useState<number>(RESULT.score);
  useEffect(() => {
    if (!seen || prefersReducedMotion()) return;
    let v = 0;
    const id = window.setInterval(() => {
      v = Math.min(RESULT.score, v + Math.max(1, Math.round((RESULT.score - v) / 9)));
      setN(v);
      if (v >= RESULT.score) window.clearInterval(id);
    }, 45);
    return () => window.clearInterval(id);
  }, [seen]);
  const signals = [
    ['Direct callers', RESULT.direct],
    ['Two steps away', RESULT.twoStep],
    ['Three steps away', RESULT.threeStep],
    ['Affected files', RESULT.files],
    ['Rule findings', RESULT.ruleFindings],
  ] as const;
  return (
    <section className={s.score} id="score">
      <div ref={ref}>
        <h2 className={s.display}><Scramble text="One number to decide where to look." /></h2>
        <p className={s.lede}>The score rises with callers, files and rule findings, and flattens as it climbs so large changes stay distinct. It is a guide, not a chance of failure.</p>
      </div>
      <Slice className={s.meter}>
        <div className={s.big}>{n}<small>/100</small></div>
        <div className={s.blocks} aria-hidden>
          {Array.from({ length: 25 }, (_, i) => (
            <i key={i} data-on={i < Math.round(n / 4)} />
          ))}
        </div>
        <dl>
          {signals.map(([k, v]) => (
            <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
          ))}
        </dl>
        <p>Recorded result for {RESULT.symbol} in {RESULT.repo} at {RESULT.commit}.</p>
      </Slice>
    </section>
  );
}

/* ── measured accuracy ────────────────────────────────────────────── */
export function Proof() {
  const draw = useCallback(({ ctx, w, h, t }: Frame) => {
    // 129 files that stopped compiling; 120 had been listed
    const cols = w > 520 ? 22 : 13;
    const size = w / cols;
    for (let i = 0; i < 129; i++) {
      const x = (i % cols) * size, y = Math.floor(i / cols) * size;
      const appear = Math.min(1, Math.max(0, ((t * 70) % 520) - i));
      ctx.strokeStyle = 'rgba(233,234,222,.18)';
      ctx.strokeRect(x + 3.5, y + 3.5, size - 7, size - 7);
      if (y > h) break;
      if (i < 120) {
        ctx.globalAlpha = appear;
        ctx.fillStyle = (i + Math.floor(t * 5)) % 29 === 0 ? LILAC : SAGE;
        ctx.fillRect(x + 3, y + 3, size - 6, size - 6);
        ctx.globalAlpha = 1;
      }
    }
  }, []);
  return (
    <section className={s.proof}>
      <div>
        <h2 className={s.display}><Scramble text="We broke the code to check." /></h2>
        <p className={s.lede}>We renamed code in four public TypeScript libraries, not used for tuning, and compiled to see which files broke. Cortex had listed 120 of those 129 files.</p>
        <p className={s.fine}>Results vary by codebase. Changes to types alone are traced less reliably.</p>
      </div>
      <div>
        <div className={s.big}>93<small>%</small></div>
        <div className={s.proofGrid}><Canvas draw={draw} className={s.fill} label="120 of 129 squares filled" /></div>
      </div>
    </section>
  );
}

/* ── questions: a character drum, a drawn box and a sliding selector ─ */
const TAGS = ['LANGUAGES', 'PRIVACY', 'MERGING', 'SCORE', 'RULES', 'ACCURACY', 'FALLBACK'];

export function Questions() {
  const [open, setOpen] = useState(0);
  const [held, setHeld] = useState(false);
  const [ref, seen] = useInView<HTMLDivElement>(0.3);
  const list = useRef<HTMLUListElement | null>(null);
  const [bar, setBar] = useState({ y: 0, h: 0 });

  useEffect(() => {
    if (!seen || held || prefersReducedMotion()) return;
    const id = window.setInterval(() => setOpen((o) => (o + 1) % FAQ_ITEMS.length), 3600);
    return () => window.clearInterval(id);
  }, [seen, held]);

  useEffect(() => {
    const place = () => {
      const row = list.current?.children[open + 1] as HTMLElement | undefined;
      if (row) setBar({ y: row.offsetTop, h: row.offsetHeight });
    };
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [open]);

  return (
    <section className={s.faq} id="faq">
      <Canvas draw={ascii} className={s.drum} fps={20} />
      <h2 className={s.display}><Scramble text="Before you install." block /></h2>
      <div ref={ref} className={s.box} data-seen={seen} onPointerEnter={() => setHeld(true)} onPointerLeave={() => setHeld(false)}>
        <i /><i /><i /><i />
        <ul ref={list}>
          <span className={s.bar} style={{ transform: `translateY(${bar.y}px)`, height: bar.h }} aria-hidden />
          {FAQ_ITEMS.map((f, i) => (
            <li key={f.code} style={{ transitionDelay: `${500 + i * 90}ms` }}>
              <button aria-expanded={open === i} onClick={() => setOpen(i)} onPointerEnter={(e) => e.pointerType === 'mouse' && setOpen(i)}>
                <span>{f.q.charAt(0) + f.q.slice(1).toLowerCase().replace(/\bai\b/g, 'AI').replace(/\bcortex\b/g, 'Cortex')}</span>
                <small>{TAGS[i] ?? ''}</small>
              </button>
            </li>
          ))}
        </ul>
      </div>
      <p className={s.answer} aria-live="polite" key={open}>{FAQ_ITEMS[open]?.a}</p>
    </section>
  );
}

export function Closing({ installTarget }: { installTarget: InstallTarget }) {
  return (
    <section className={s.closing}>
      <Canvas draw={ascii} className={s.fieldCanvas} fps={20} />
      <h2 className={s.huge}><Scramble text="Merge with your eyes open." block /></h2>
      <div className={s.actions}>
        <a className={s.button} href={installTarget.href} {...external(installTarget)}>Continue with GitHub</a>
        <a className={s.textLink} href="/dashboard">Open the dashboard</a>
      </div>
      <footer>
        <span>Cortex</span>
        <a href={GITHUB_REPO_URL} target="_blank" rel="noreferrer">Source on GitHub</a>
        <a href="/third-party/ky-license.txt">Code samples from ky, MIT licence</a>
      </footer>
    </section>
  );
}
