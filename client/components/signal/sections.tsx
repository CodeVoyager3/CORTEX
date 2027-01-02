'use client';

import { useId, useState } from 'react';
import { FaGithub } from 'react-icons/fa';
import { CortexLogo, CortexMark } from '@/components/brand/cortex-logo';
import { POLICIES, policiesReady } from '@/lib/business';
import { FAQ_ITEMS, GITHUB_REPO_URL } from '../blueprint/data';
import type { InstallTarget } from '../blueprint/live-data';
import { EXCERPTS, excerptUrl, RESULT } from './evidence';
import { Flyover } from './flyover';
import { Canvas } from './fx';
import { LINKS } from './nav';
import s from './signal.module.css';
import { ascii, type Kind, ring, tile } from './tiles';

const external = (t: InstallTarget) => (t.external ? { target: '_blank', rel: 'noreferrer' } : {});

/* ── staircase: [kind, column, row, height] ───────────────────────── */
const STAIRS: Array<[Kind, number, number, number]> = [
  ['hatch', 0, 4.95, 1], ['dither', 1, 4.7, 1.5], ['circuit', 1, 3.7, 1],
  ['halftone', 2, 3.5, 1.5], ['hex', 2, 2.5, 1], ['field', 3, 2.25, 1.5],
  ['bars', 3, 1.25, 1], ['waves', 4, 1, 1.5], ['plus', 4, 0, 1],
];
const ROWS = 6.25;
const STEPS = [
  ['The change', 'The function you edited. This is all a diff shows you.'],
  ['One step out', 'The code that calls it directly.'],
  ['Two and three steps out', 'The code that relies on those callers, often in files you never opened.'],
];

export function Reach() {
  return (
    <section className={s.reach} id="reach" data-reach>
      <div>
        <h2 className={s.display} data-rise>A diff shows the lines. Not what they hit.</h2>
        <ol className={s.steps}>
          {STEPS.map(([title, body]) => (
            <li key={title} data-step data-on=""><b>{title}</b><span>{body}</span></li>
          ))}
        </ol>
      </div>
      <div className={s.stairs} aria-hidden>
        {STAIRS.map(([kind, col, row, size]) => (
          <div key={kind} className={s.stair} data-stair style={{ left: `${col * 20}%`, top: `${(row / ROWS) * 100}%`, height: `${(size / ROWS) * 100}%` }}>
            <Canvas draw={tile(kind)} className={s.fill} />
          </div>
        ))}
      </div>
    </section>
  );
}

/* ── pinned walk through a real example ───────────────────────────── */
const drawRing = ring(['body.ts', 'timeout.ts', 'Ky.ts', 'index.ts']);
const uses = (line: string) => /cancelBody|then\(cancelReturnedBody/.test(line);

export function Trace() {
  return (
    <section className={s.trace} id="trace" data-trace>
      <Canvas draw={drawRing} className={s.ring} fps={30} />
      <div className={s.rail} data-rail>
        <header className={s.traceHead}>
          <h2 className={s.display} data-rise>Every dependent, with its evidence.</h2>
          <p className={s.lede} data-fade>Real code from ky, a popular open-source HTTP client. Change <code>cancelBody</code> and Cortex walks outward to everything that relies on it.</p>
        </header>
        {EXCERPTS.map((c, i) => (
          <article key={c.from} className={s.card} data-card data-first={i === 0 || undefined}>
            <h3><span>{c.note}</span>{c.name}</h3>
            <pre tabIndex={0} aria-label={`${c.path}, from line ${c.from}`}>
              {c.lines.map((l, n) => <code key={n} data-hit={uses(l) || undefined}><i aria-hidden>{c.from + n}</i>{l}</code>)}
            </pre>
            <a href={excerptUrl(c)} target="_blank" rel="noreferrer">{c.path}<span className={s.srOnly}> on GitHub</span></a>
          </article>
        ))}
        <div className={s.verdict} data-card>
          <CortexMark />
          <p>Then we checked it with the compiler. Renaming <code>cancelBody</code> broke two files, <code>Ky.ts</code> and <code>timeout.ts</code>. Cortex had listed both.</p>
        </div>
        <span className={s.railLine} aria-hidden><i data-rail-fill /></span>
      </div>
    </section>
  );
}

/* ── the score card that fills the screen ─────────────────────────── */
export function Score() {
  const signals = [
    ['Direct callers', RESULT.direct],
    ['Two steps away', RESULT.twoStep],
    ['Three steps away', RESULT.threeStep],
    ['Affected files', RESULT.files],
    ['Rule findings', RESULT.ruleFindings],
  ] as const;
  return (
    <section className={s.score} id="score" data-score>
      <div className={s.scoreCard} data-score-card>
        <div className={s.scoreCopy} data-score-side>
          <h2 className={s.display}>One number to decide where to look.</h2>
          <p>It rises with callers, files and rule findings, and flattens as it climbs so large changes stay distinct. It is a guide, not a chance of failure.</p>
        </div>
        <div className={s.scoreMid}>
          <p className={s.big}>
            <span className={s.srOnly}>Risk score {RESULT.score} out of 100</span>
            <span aria-hidden><span data-score-number={RESULT.score}>{RESULT.score}</span><small>/100</small></span>
          </p>
          <div className={s.blocks} aria-hidden>
            {Array.from({ length: 25 }, (_, i) => <i key={i} data-score-bar data-on={i < Math.round(RESULT.score / 4) ? '' : undefined} />)}
          </div>
        </div>
        <div className={s.scoreFacts} data-score-side>
          <dl>
            {signals.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
          </dl>
          <p>Recorded result for {RESULT.symbol} in {RESULT.repo} at {RESULT.commit}.</p>
        </div>
      </div>
    </section>
  );
}

/* ── measured accuracy: method and projects in server/eval/README.md ── */
const PROOF = [
  { language: 'TypeScript', broke: 129, listed: 120 },
  { language: 'Python', broke: 237, listed: 227 },
  { language: 'C', broke: 156, listed: 156 },
  { language: 'C++', broke: 144, listed: 124 },
];

export function Proof() {
  return (
    <section className={s.proof} id="accuracy">
      <div>
        <h2 className={s.display} data-rise>We broke the code to check.</h2>
        <p className={s.lede} data-fade>We renamed functions and classes in 11 public projects, none of them used for tuning, and checked which files broke. Each square is one of those files. The filled ones, Cortex had listed.</p>
        <p className={s.fine} data-fade>Results vary by codebase. C was measured on a single project. C++ built mostly from templates, and changes to types alone, are traced less reliably.</p>
        <div className={s.limit} data-fade>
          <h3>Finding callers isn’t the same as catching bugs.</h3>
          <p>We also took 77 changes that really broke a Python project. Only 8 broke a file the change hadn’t touched, and Cortex named 2 of those. Keep your tests and your reviewers.</p>
          <a href={`${GITHUB_REPO_URL}/blob/main/docs/case-study.md`} target="_blank" rel="noreferrer">Read the case study</a>
        </div>
      </div>
      <ul className={s.languages}>
        {PROOF.map(({ language, broke, listed }) => (
          <li key={language}>
            <h3>{language}</h3>
            <p><b>{Math.round((100 * listed) / broke)}%</b> {listed} of {broke} files</p>
            <div className={s.files} data-files={listed} aria-hidden>
              {Array.from({ length: broke }, (_, i) => <i key={i} data-on={i < listed ? '' : undefined} />)}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

/* ── the repository ───────────────────────────────────────────────── */
const CLONE = `git clone ${GITHUB_REPO_URL}.git`;

export function Source() {
  const [copied, setCopied] = useState<'no' | 'yes' | 'failed'>('no');
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(CLONE);
      setCopied('yes');
    } catch {
      setCopied('failed');
    }
    window.setTimeout(() => setCopied('no'), 2200);
  };
  return (
    <section className={s.source} id="source">
      <div className={s.frame} data-frame>
        <Canvas draw={ascii} className={s.frameArt} fps={15} />
        <div className={s.frameCopy}>
          <h2 className={s.display} data-rise>See exactly how it decides.</h2>
          <p className={s.lede} data-fade>There is no AI inside Cortex and nothing hidden. Read how it traces callers, checks your rules and works out the score, or run it on your own server.</p>
          <a className={s.repo} href={GITHUB_REPO_URL} target="_blank" rel="noreferrer">
            <FaGithub size={30} aria-hidden />
            <span>CodeVoyager3/<wbr /><b>CORTEX</b></span>
          </a>
          <div className={s.clone}>
            <code>{CLONE}</code>
            <button type="button" onClick={copy}><span aria-live="polite">{copied === 'yes' ? 'Copied' : copied === 'failed' ? 'Couldn’t copy' : 'Copy'}</span></button>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ── questions ────────────────────────────────────────────────────── */
const sentence = (q: string) => q.charAt(0) + q.slice(1).toLowerCase().replace(/\bai\b/g, 'AI').replace(/\bcortex\b/g, 'Cortex');

export function Questions() {
  const [open, setOpen] = useState<number | null>(0);
  const id = useId();
  return (
    <section className={s.faq} id="faq">
      <h2 className={s.display} data-rise>Before you install.</h2>
      <ul>
        {FAQ_ITEMS.map((f, i) => (
          <li key={f.code} data-open={open === i || undefined}>
            <h3>
              <button type="button" aria-expanded={open === i} aria-controls={`${id}-${i}`} onClick={() => setOpen(open === i ? null : i)}>
                {sentence(f.q)}<span aria-hidden />
              </button>
            </h3>
            <div id={`${id}-${i}`} className={s.answer} inert={open !== i}><p>{f.a}</p></div>
          </li>
        ))}
      </ul>
    </section>
  );
}

/* ── through the mark, to the end ─────────────────────────────────── */
export function Closing({ installTarget }: { installTarget: InstallTarget }) {
  return (
    <section className={s.closing} data-fly>
      <div className={s.closingView}>
        <div className={s.closingWords} data-fly-words>
          <h2 className={s.huge}>Merge with your eyes open.</h2>
          <div className={s.actions}>
            <a className={s.button} href={installTarget.href} {...external(installTarget)}>Continue with GitHub</a>
            <a className={s.textLink} href={GITHUB_REPO_URL} target="_blank" rel="noreferrer">View the source</a>
          </div>
        </div>
        <Flyover />
      </div>
    </section>
  );
}

export function Footer() {
  return (
      <footer className={s.footer}>
        <div>
          <CortexLogo />
          <p>See what depends on a change before you merge it.</p>
        </div>
        <nav aria-label="Footer">
          {LINKS.map(([href, label]) => <a key={href} href={href}>{label}</a>)}
          <a href="/pricing">Pricing</a>
          <a href="/dashboard">Dashboard</a>
          <a href="/uptime">Uptime</a>
          <a href={GITHUB_REPO_URL} target="_blank" rel="noreferrer">GitHub</a>
          {policiesReady && POLICIES.map(([href, label]) => <a key={href} href={href}>{label}</a>)}
        </nav>
        <p className={s.credits}>
          Cheetah footage by <a href="https://commons.wikimedia.org/wiki/File:Cheetahs_on_the_Edge_(Director%27s_Cut).ogv" target="_blank" rel="noreferrer">Gregory Wilson</a>, <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noreferrer">CC BY 3.0</a>, cropped, graded and drawn over. Code samples from ky, <a href="/third-party/ky-license.txt">MIT licence</a>.
        </p>
      </footer>
  );
}
