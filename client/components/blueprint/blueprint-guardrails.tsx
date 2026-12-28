'use client';

import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ArchitecturalSeam } from './primitives';
import { SHOWCASE_CASES, computeRiskScore, type ShowcaseCase } from './data';

gsap.registerPlugin(ScrollTrigger);

const CASE_RAMP = ' .:-=+*#%@';

function InteractiveAsciiCanvas({
  seed,
  dimmed,
}: {
  seed: number;
  dimmed: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pointerRef = useRef({ x: -9999, y: -9999, vx: 0, vy: 0, active: false });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const host = canvas.parentElement;
    if (!host) return;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    type Particle = {
      homeX: number;
      homeY: number;
      ox: number;
      oy: number;
      vx: number;
      vy: number;
      ch: string;
      alpha: number;
    };

    let width = 0;
    let height = 0;
    let dpr = 1;
    let cellW = 7;
    let cellH = 10;
    let particles: Particle[] = [];
    let raf = 0;

    const build = () => {
      const cols = Math.max(48, Math.floor(width / cellW));
      const rows = Math.max(20, Math.floor(height / cellH));
      const padX = (width - cols * cellW) * 0.5;
      const padY = (height - rows * cellH) * 0.5;
      const next: Particle[] = [];

      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          const nx = x / cols;
          const ny = y / rows;
          const blockA = nx > 0.08 && nx < 0.44 && ny > 0.16 && ny < 0.84 ? 0.55 : 0;
          const blockB =
            nx > 0.5 && nx < 0.92 && ny > (seed % 2 === 0 ? 0.12 : 0.36) && ny < 0.88 ? 0.52 : 0;
          const bar =
            Math.abs(ny - ((seed % 3) * 0.18 + 0.28)) < 0.055 && nx > 0.12 && nx < 0.88 ? 0.65 : 0;
          const wave =
            Math.sin(nx * (6 + (seed % 5)) + seed) *
            Math.cos(ny * (5 + (seed % 3)) + seed * 0.4) *
            0.35;
          const val = Math.max(
            0,
            Math.min(1, blockA * 0.7 + blockB * 0.55 + bar * 0.6 + wave + 0.22),
          );
          const idx = Math.min(CASE_RAMP.length - 1, Math.floor(val * CASE_RAMP.length));
          const ch = CASE_RAMP[idx]!;
          if (ch !== ' ') {
            next.push({
              homeX: padX + (x + 0.5) * cellW,
              homeY: padY + (y + 0.5) * cellH,
              ox: 0,
              oy: 0,
              vx: 0,
              vy: 0,
              ch,
              alpha: 0.3 + val * 0.68,
            });
          }
        }
      }
      particles = next;
    };

    const resize = () => {
      const rect = host.getBoundingClientRect();
      dpr = Math.min(2, window.devicePixelRatio || 1);
      width = Math.max(1, Math.floor(rect.width));
      height = Math.max(1, Math.floor(rect.height));
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cellW = width < 480 ? 6 : 7.5;
      cellH = width < 480 ? 9 : 11;
      build();
    };

    const draw = () => {
      const ptr = pointerRef.current;
      ctx.clearRect(0, 0, width, height);
      ctx.font = `${cellW < 7 ? 8 : 9.5}px var(--ascii-font), ui-monospace, monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const radius = 115;
      const rSq = radius * radius;
      const speed = Math.min(18, Math.hypot(ptr.vx, ptr.vy));

      for (let i = 0; i < particles.length; i++) {
        const pt = particles[i]!;
        if (!reduced) {
          if (ptr.active) {
            const dx = pt.homeX + pt.ox - ptr.x;
            const dy = pt.homeY + pt.oy - ptr.y;
            const d2 = dx * dx + dy * dy;
            if (d2 < rSq && d2 > 0.01) {
              const d = Math.sqrt(d2);
              const f = Math.pow(1 - d / radius, 1.45);
              const nx = dx / d;
              const ny = dy / d;
              const push = f * (6.2 + speed * 0.32);
              pt.vx += nx * push - ny * f * 1.8;
              pt.vy += ny * push + nx * f * 1.8;
            }
          }
          pt.vx += -pt.ox * 0.085;
          pt.vy += -pt.oy * 0.085;
          pt.vx *= 0.82;
          pt.vy *= 0.82;
          pt.ox += pt.vx;
          pt.oy += pt.vy;
          if (Math.abs(pt.ox) < 0.05 && Math.abs(pt.vx) < 0.05) pt.ox = pt.vx = 0;
          if (Math.abs(pt.oy) < 0.05 && Math.abs(pt.vy) < 0.05) pt.oy = pt.vy = 0;
        }

        const disp = Math.hypot(pt.ox, pt.oy);
        let ch = pt.ch;
        let alpha = pt.alpha;
        if (disp > 3.5) {
          const decay = Math.min(1, disp / 54);
          const idx = Math.max(
            1,
            Math.min(CASE_RAMP.length - 1, Math.round((1 - decay * 0.7) * (CASE_RAMP.length - 1))),
          );
          ch = CASE_RAMP[idx]!;
          alpha = Math.max(0.18, pt.alpha * (1 - decay * 0.45));
        }

        ctx.globalAlpha = alpha;
        ctx.fillStyle = '#DEDEDE';
        ctx.fillText(ch, pt.homeX + pt.ox, pt.homeY + pt.oy);
      }
      ctx.globalAlpha = 1;
      ptr.vx *= 0.6;
      ptr.vy *= 0.6;

      if (!reduced) raf = requestAnimationFrame(draw);
    };

    resize();
    draw();

    const onMove = (e: PointerEvent) => {
      const rect = host.getBoundingClientRect();
      const nx = e.clientX - rect.left;
      const ny = e.clientY - rect.top;
      const ptr = pointerRef.current;
      if (ptr.active) {
        ptr.vx = nx - ptr.x;
        ptr.vy = ny - ptr.y;
      }
      ptr.x = nx;
      ptr.y = ny;
      ptr.active = true;
    };
    const onLeave = () => {
      pointerRef.current.active = false;
      pointerRef.current.vx = 0;
      pointerRef.current.vy = 0;
    };

    window.addEventListener('resize', resize);
    host.addEventListener('pointermove', onMove);
    host.addEventListener('pointerleave', onLeave);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      host.removeEventListener('pointermove', onMove);
      host.removeEventListener('pointerleave', onLeave);
    };
  }, [seed]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`absolute inset-0 w-full h-full block transition-opacity duration-300 ${
        dimmed ? 'opacity-28' : 'opacity-95'
      }`}
    />
  );
}

function AsciiCaseCard({ item }: { item: ShowcaseCase }) {
  const [revealed, setRevealed] = useState(false);
  const score = computeRiskScore(item.risk);

  return (
    <article data-showcase-card className="group space-y-3 will-change-transform">
      <button
        type="button"
        onClick={() => setRevealed((v) => !v)}
        onMouseEnter={() => setRevealed(true)}
        onMouseLeave={() => setRevealed(false)}
        aria-expanded={revealed}
        className="ca-focus relative w-full aspect-[16/10] bg-[#191919] border border-white/[0.12] rounded-[3px] overflow-hidden text-left cursor-pointer block transition-colors duration-200 hover:border-white/30"
      >
        {/* High-density interactive monochrome ASCII dissolve field */}
        <InteractiveAsciiCanvas seed={item.patternSeed} dimmed={revealed} />

        {/* Revealed Deterministic Verdict Overlay */}
        <div
          className={`absolute inset-0 z-10 p-5 sm:p-7 flex flex-col justify-between bg-[#191919]/78 transition-opacity duration-300 ${
            revealed ? 'opacity-100' : 'opacity-0 pointer-events-none'
          }`}
        >
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="font-mono text-[10.5px] uppercase tracking-[0.08em] text-[#9E9C95]">
                example: <span className="text-[#FF9100]">{item.scope}</span>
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
          {revealed ? 'HIDE DETAILS' : `RISK ${score}`}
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
            Example pull requests from a shop app.
          </h2>
          <p className="text-[16px] sm:text-[17.5px] leading-[1.48] text-[#B5B3AC] max-w-[54ch]">
            Hover or click any example pull request frame to see the affected callers,
            rule checks and risk score summary.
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
