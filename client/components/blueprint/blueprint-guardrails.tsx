'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ArchitecturalSeam } from './primitives';
import { SHOWCASE_CASES, computeRiskScore, type ShowcaseCase } from './data';

gsap.registerPlugin(ScrollTrigger);

function buildAsciiArt(seed: number): string[] {
  const ramp = ' .:-=+*#%@';
  const rows = 20;
  const cols = 64;
  const lines: string[] = [];

  for (let y = 0; y < rows; y++) {
    let row = '';
    for (let x = 0; x < cols; x++) {
      const nx = x / cols;
      const ny = y / rows;
      // Distinct architectural silhouette per card seed
      const blockA =
        nx > 0.08 && nx < 0.44 && ny > 0.16 && ny < 0.84 ? 0.55 : 0;
      const blockB =
        nx > 0.5 && nx < 0.92 && ny > (seed % 2 === 0 ? 0.12 : 0.36) && ny < 0.88 ? 0.52 : 0;
      const bar =
        Math.abs(ny - ((seed % 3) * 0.18 + 0.28)) < 0.055 && nx > 0.12 && nx < 0.88 ? 0.65 : 0;
      const wave =
        Math.sin(nx * (6 + (seed % 5)) + seed) * Math.cos(ny * (5 + (seed % 3)) + seed * 0.4) * 0.35;
      const val = Math.max(0, Math.min(1, blockA * 0.7 + blockB * 0.55 + bar * 0.6 + wave + 0.22));
      const ch = ramp[Math.min(ramp.length - 1, Math.floor(val * ramp.length))]!;
      row += ch;
    }
    lines.push(row);
  }
  return lines;
}

function AsciiCaseCard({ item }: { item: ShowcaseCase }) {
  const [revealed, setRevealed] = useState(false);
  const score = computeRiskScore(item.risk);
  const ascii = useMemo(() => buildAsciiArt(item.patternSeed), [item.patternSeed]);

  return (
    <article data-showcase-card className="group space-y-3 will-change-transform">
      <button
        type="button"
        onClick={() => setRevealed((v) => !v)}
        onMouseEnter={() => setRevealed(true)}
        onMouseLeave={() => setRevealed(false)}
        aria-expanded={revealed}
        className="ca-focus relative w-full aspect-[16/10] bg-[#191919] border border-white/[0.12] rounded-[3px] overflow-hidden text-left cursor-pointer block"
      >
        {/* Dense Monochrome ASCII Artwork (Matches Reference 10-showcase-grid.png) */}
        <pre
          aria-hidden="true"
          className={`w-full h-full flex flex-col justify-center font-mono text-[clamp(6.5px,0.72vw,10.5px)] leading-[1.08] tracking-[0.04em] text-[#DEDEDE] p-3 select-none overflow-hidden transition-opacity duration-300 ${
            revealed ? 'opacity-18' : 'opacity-90'
          }`}
        >
          {ascii.map((line, i) => (
            <span key={i} className="block whitespace-pre text-center">
              {line}
            </span>
          ))}
        </pre>

        {/* Revealed Deterministic Verdict Overlay */}
        <div
          className={`absolute inset-0 p-5 sm:p-7 flex flex-col justify-between bg-[#191919]/88 transition-opacity duration-300 ${
            revealed ? 'opacity-100' : 'opacity-0 pointer-events-none'
          }`}
        >
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="font-mono text-[10.5px] uppercase tracking-[0.08em] text-[#9E9C95]">
                resolution: <span className="text-[#FF9100]">{item.resolution}</span>
              </div>
              <h3 className="text-[20px] sm:text-[22px] font-medium tracking-[-0.02em] text-white">
                {item.title}
              </h3>
            </div>
            <div className="text-right shrink-0">
              <div className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#9E9C95]">
                Risk
              </div>
              <div className="font-sans text-3xl font-medium tracking-[-0.04em] text-white tabular-nums leading-none">
                {score}
              </div>
            </div>
          </div>

          <p className="text-[14px] leading-[1.5] text-[#DEDEDE] max-w-[46ch]">
            {item.verdict}
          </p>

          <div className="border-t border-white/12 pt-3 space-y-1 font-mono text-[11px] text-[#B5B3AC]">
            {item.callSites.map((site) => (
              <div key={site} className="truncate">
                <span className="text-[#FF9100]">→ </span>
                {site}
              </div>
            ))}
          </div>
        </div>
      </button>

      <div className="flex items-center justify-between gap-3 font-mono text-[11.5px] uppercase tracking-[0.05em]">
        <span className="text-white">{item.label}</span>
        <span className="text-[#9E9C95] shrink-0">
          {revealed ? 'HIDE TRACE' : `RISK ${score}`}
        </span>
      </div>
    </article>
  );
}

export function BlueprintGuardrails() {
  const sectionRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;

    const mm = gsap.matchMedia();
    mm.add('(prefers-reduced-motion: no-preference)', () => {
      const cards = el.querySelectorAll('[data-showcase-card]');
      gsap.fromTo(
        cards,
        { opacity: 0, y: 28, clipPath: 'inset(8% 0% 0% 0%)' },
        {
          opacity: 1,
          y: 0,
          clipPath: 'inset(0% 0% 0% 0%)',
          duration: 0.72,
          stagger: 0.1,
          ease: 'power3.out',
          scrollTrigger: {
            trigger: el.querySelector('[data-showcase-grid]'),
            start: 'top 82%',
            once: true,
          },
        },
      );
    });

    return () => mm.revert();
  }, []);

  return (
    <section ref={sectionRef} id="showcase" className="relative bg-[#232323] text-white scroll-mt-0">
      <ArchitecturalSeam direction="light-to-dark" darkBg="#232323" seed={53} />

      <div className="max-w-[1440px] mx-auto px-6 sm:px-12 lg:px-20 pt-10 pb-28 sm:pt-16 sm:pb-36">
        <div className="max-w-[680px] space-y-5">
          <h2 className="font-sans text-[clamp(2.25rem,3.6vw,3.15rem)] font-medium leading-[1.08] tracking-[-0.028em] text-white">
            The regressions caught before merge.
          </h2>
          <p className="text-[16px] sm:text-[17.5px] leading-[1.48] text-[#B5B3AC] max-w-[54ch]">
            Hover or click any example pull request frame to reveal the deterministic call
            sites, resolution tier, and base-branch policy outcome behind the score.
          </p>
        </div>

        {/* 2-column ASCII Showcase Grid (Matches Reference 10-showcase-grid.png) */}
        <div data-showcase-grid className="mt-14 sm:mt-16 grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-12">
          {SHOWCASE_CASES.map((item) => (
            <AsciiCaseCard key={item.id} item={item} />
          ))}
        </div>
      </div>
    </section>
  );
}
