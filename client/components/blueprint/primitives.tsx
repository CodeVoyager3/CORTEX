'use client';

import { useEffect, useRef } from 'react';
import Link from 'next/link';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SEAM_TOKENS } from './data';

gsap.registerPlugin(ScrollTrigger);

/* ─── Per-Character Staggered Rolling Text (Observed 520ms Wave) ───── */
export function RollText({ text }: { text: string }) {
  return (
    <span className="ca-roll" aria-label={text}>
      <span className="sr-only">{text}</span>
      {text.split('').map((ch, idx) => {
        const display = ch === ' ' ? '\u00A0' : ch;
        const delay = `${Math.min(idx, 14) * 14}ms`;
        return (
          <span key={idx} className="ca-roll-char" aria-hidden="true">
            <span style={{ transitionDelay: delay }}>{display}</span>
            <span style={{ transitionDelay: delay }}>{display}</span>
          </span>
        );
      })}
    </span>
  );
}

/* ─── Two-Part Perforated Ticket Button (Exact Reference Hover) ─────── */
interface TicketButtonProps {
  left: string;
  right: string;
  variant?: 'dark' | 'light';
  notchBg?: string;
  showDot?: boolean;
  href?: string;
  external?: boolean;
  onClick?: () => void;
  className?: string;
}

export function TicketButton({
  left,
  right,
  variant = 'dark',
  notchBg = '#F1EEE7',
  showDot = true,
  href,
  external = false,
  onClick,
  className = '',
}: TicketButtonProps) {
  const inner = (
    <>
      <span className="ca-ticket-half ca-ticket-half-left">
        <RollText text={left} />
      </span>
      <span className="ca-ticket-half ca-ticket-half-right">
        <RollText text={right} />
        {showDot && (
          <span
            aria-hidden="true"
            className="absolute top-[5px] right-[5px] size-[5px] inline-flex items-center justify-center"
          >
            <span className="ca-status-ping absolute inset-0 rounded-full bg-[#FF9100]" />
            <span className="relative size-[5px] rounded-full bg-[#FF9100]" />
          </span>
        )}
        <span
          aria-hidden="true"
          className="ca-ticket-notch -top-[4px]"
          style={{ backgroundColor: notchBg }}
        />
        <span
          aria-hidden="true"
          className="ca-ticket-notch -bottom-[4px]"
          style={{ backgroundColor: notchBg }}
        />
      </span>
    </>
  );

  const classes = `ca-ticket-btn ca-roll-trigger ca-focus ${
    variant === 'dark' ? 'ca-ticket-btn-dark' : 'ca-ticket-btn-light'
  } ${className}`;

  if (href && external) {
    return (
      <a href={href} target="_blank" rel="noreferrer" className={classes}>
        {inner}
      </a>
    );
  }
  if (href) {
    return (
      <Link href={href} className={classes}>
        {inner}
      </Link>
    );
  }
  return (
    <button type="button" onClick={onClick} className={classes}>
      {inner}
    </button>
  );
}

/* ─── Seeded PRNG for Hydration-Safe Deterministic Noise Seams ──────── */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SEAM_RAMP = ' .:-=+*#%@';
const SEAM_NOISE_GLYPHS = '.:;+=xX#%@/|\\[]_-~';

interface SeamParticle {
  homeX: number;
  homeY: number;
  ox: number;
  oy: number;
  vx: number;
  vy: number;
  ch: string;
  row: number;
  kind: 'solid' | 'invert' | 'glyph' | 'ambient';
  onLightHalf: boolean;
  phase: number;
  driftDir: number;
  baseAlpha: number;
}

/**
 * High-density monochrome ASCII dissolution divider rendered on <canvas>.
 * Hovering physically scatters, spreads, and dissolves glyphs via damped
 * spring physics with zero colour highlighting.
 */
export function ArchitecturalSeam({
  direction,
  darkBg = '#191919',
  seed = 42,
}: {
  direction: 'light-to-dark' | 'dark-to-light';
  darkBg?: '#191919' | '#232323';
  seed?: number;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pointerRef = useRef({ x: -9999, y: -9999, vx: 0, vy: 0, active: false });
  const scrollShiftRef = useRef(0);

  const bgTop = direction === 'light-to-dark' ? '#F1EEE7' : darkBg;
  const bgBottom = direction === 'light-to-dark' ? darkBg : '#F1EEE7';

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let width = 0;
    let height = 0;
    let dpr = 1;
    let cellW = 9;
    let cellH = 12;
    let particles: SeamParticle[] = [];
    let raf = 0;

    const buildField = () => {
      const rand = mulberry32(seed * 7919 + (direction === 'light-to-dark' ? 11 : 97));
      cellW = width < 640 ? 8 : 9;
      cellH = width < 640 ? 10 : 11;
      const cols = Math.max(40, Math.floor(width / cellW));
      const rows = Math.max(18, Math.floor(height / cellH));
      const padY = (height - rows * cellH) * 0.5;
      const padX = (width - cols * cellW) * 0.5;
      const tokens = SEAM_TOKENS;
      const next: SeamParticle[] = [];

      // Precompute an organic noise-shaped seam midline per column (no straight horizontal line)
      const colMid = new Float32Array(cols);
      for (let c = 0; c < cols; c++) {
        const u = c / Math.max(1, cols - 1);
        const w1 = Math.sin(u * 9.5 + seed * 1.1) * 0.08;
        const w2 = Math.cos(u * 23.0 - seed * 0.7) * 0.045;
        const w3 = (rand() - 0.5) * 0.06;
        colMid[c] = 0.5 + w1 + w2 + w3;
      }

      for (let r = 0; r < rows; r++) {
        const yNorm = r / Math.max(1, rows - 1);
        const driftDir = r % 2 === 0 ? 1 : -1;

        let c = 0;
        while (c < cols) {
          const mid = colMid[c] ?? 0.5;
          const distFromMid = Math.abs(yNorm - mid) * 2;
          const density = Math.pow(Math.max(0, 1 - distFromMid), 1.05);
          const onLightHalf = direction === 'light-to-dark' ? yNorm < mid : yNorm >= mid;
          const wave =
            0.5 +
            0.5 *
              Math.sin((c / cols) * 14 + seed * 0.7 + r * 0.55) *
              Math.cos((c / cols) * 6.5 - r * 0.35);
          const roll = rand();

          // Embedded monochrome token strips
          if (roll < density * 0.14 && c < cols - 8) {
            const token = tokens[Math.floor(rand() * tokens.length)]!;
            const isInvert = rand() < 0.45;
            const isSolid = !isInvert && rand() < 0.32;
            for (let k = 0; k < token.length && c + k < cols; k++) {
              const ch = token[k]!;
              const localMid = colMid[c + k] ?? mid;
              const localLight = direction === 'light-to-dark' ? yNorm < localMid : yNorm >= localMid;
              next.push({
                homeX: padX + (c + k + 0.5) * cellW,
                homeY: padY + (r + 0.5) * cellH,
                ox: 0,
                oy: 0,
                vx: 0,
                vy: 0,
                ch,
                row: r,
                kind: isInvert ? 'invert' : isSolid ? 'solid' : 'glyph',
                onLightHalf: localLight,
                phase: rand() * Math.PI * 2,
                driftDir,
                baseAlpha: isInvert ? 1 : isSolid ? 0.94 : 0.84,
              });
            }
            c += token.length + Math.floor(rand() * 3) + 1;
            continue;
          }

          // Dense organic ASCII + pixel-block dissolution forming the actual boundary
          const fillChance = density * (0.72 + wave * 0.28);
          if (roll < fillChance) {
            const glyphRoll = Math.min(
              1,
              Math.max(0, density * 0.7 + wave * 0.3 + (rand() - 0.5) * 0.25),
            );
            const isBlock = distFromMid < 0.42 && rand() < 0.32 + (1 - distFromMid / 0.42) * 0.28;
            const ch =
              rand() < 0.28
                ? SEAM_NOISE_GLYPHS[Math.floor(rand() * SEAM_NOISE_GLYPHS.length)]!
                : SEAM_RAMP[Math.min(SEAM_RAMP.length - 1, Math.floor(glyphRoll * SEAM_RAMP.length))]!;
            if (ch !== ' ' || isBlock) {
              next.push({
                homeX: padX + (c + 0.5) * cellW,
                homeY: padY + (r + 0.5) * cellH,
                ox: 0,
                oy: 0,
                vx: 0,
                vy: 0,
                ch: ch === ' ' ? ':' : ch,
                row: r,
                kind: isBlock ? 'invert' : 'ambient',
                onLightHalf,
                phase: rand() * Math.PI * 2,
                driftDir,
                baseAlpha: isBlock ? 0.96 : 0.32 + glyphRoll * 0.64,
              });
            }
          }
          c += 1;
        }
      }

      particles = next;
    };

    const resize = () => {
      const rect = container.getBoundingClientRect();
      dpr = Math.min(2, window.devicePixelRatio || 1);
      width = Math.max(1, Math.floor(rect.width));
      height = Math.max(1, Math.floor(rect.height));
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      buildField();
    };

    const draw = (timeMs: number) => {
      const t = reduced ? 0 : timeMs * 0.001;
      const ptr = pointerRef.current;
      const shift = reduced ? 0 : scrollShiftRef.current;

      // Smooth seamless gradient background — NO solid horizontal dividing line
      const grad = ctx.createLinearGradient(0, 0, 0, height);
      grad.addColorStop(0, bgTop);
      grad.addColorStop(0.24, bgTop);
      grad.addColorStop(0.76, bgBottom);
      grad.addColorStop(1, bgBottom);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);

      ctx.font = `500 ${cellW === 8 ? 8.5 : 9.5}px var(--ascii-font), ui-monospace, Menlo, monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const radius = 152;
      const rSq = radius * radius;
      const ptrSpeed = Math.min(18, Math.hypot(ptr.vx, ptr.vy));

      for (let i = 0; i < particles.length; i++) {
        const pt = particles[i]!;
        const scrollX = pt.driftDir * shift;
        const ambientX = reduced ? 0 : Math.sin(t * 0.9 + pt.phase) * 0.9;
        const anchorX = pt.homeX + scrollX + ambientX;
        const anchorY = pt.homeY;

        if (!reduced) {
          // Radial spread + swirling dissolve impulse from pointer
          if (ptr.active) {
            const curX = anchorX + pt.ox;
            const curY = anchorY + pt.oy;
            const dx = curX - ptr.x;
            const dy = curY - ptr.y;
            const d2 = dx * dx + dy * dy;
            if (d2 < rSq && d2 > 0.01) {
              const d = Math.sqrt(d2);
              const f = Math.pow(1 - d / radius, 1.45);
              const nx = dx / d;
              const ny = dy / d;
              const push = f * (6.8 + ptrSpeed * 0.36);
              pt.vx += nx * push - ny * f * 1.65;
              pt.vy += ny * push + nx * f * 1.65;
            }
          }

          // Damped spring back toward rest position
          pt.vx += -pt.ox * 0.085;
          pt.vy += -pt.oy * 0.085;
          pt.vx *= 0.82;
          pt.vy *= 0.82;
          pt.ox += pt.vx;
          pt.oy += pt.vy;
          if (Math.abs(pt.ox) < 0.04 && Math.abs(pt.vx) < 0.04) pt.ox = pt.vx = 0;
          if (Math.abs(pt.oy) < 0.04 && Math.abs(pt.vy) < 0.04) pt.oy = pt.vy = 0;
        }

        const disp = Math.hypot(pt.ox, pt.oy);
        const x = anchorX + pt.ox;
        const y = anchorY + pt.oy;
        if (x < -20 || x > width + 20 || y < -20 || y > height + 20) continue;

        // Contrast-aware monochrome ink relative to smooth vertical transition
        const yFrac = Math.max(0, Math.min(1, y / Math.max(1, height)));
        const onLight = direction === 'light-to-dark' ? yFrac < 0.5 : yFrac >= 0.5;
        let ch = pt.ch;
        let alpha = pt.baseAlpha;

        // When disturbed, glyphs morph/dissolve into lighter fragments
        if (disp > 3.5) {
          const decay = Math.min(1, disp / 58);
          if (pt.kind !== 'invert') {
            const rampIdx = Math.max(
              1,
              Math.min(SEAM_RAMP.length - 1, Math.round((1 - decay) * (SEAM_RAMP.length - 2))),
            );
            if (disp > 10) ch = SEAM_RAMP[rampIdx]!;
          }
          alpha = Math.max(0.24, pt.baseAlpha * (1 - decay * 0.4));
        }

        ctx.globalAlpha = alpha;
        if (pt.kind === 'invert') {
          const bw = disp > 8 ? cellW * Math.max(0.42, 1 - Math.min(0.58, disp / 88)) : cellW + 0.4;
          const bh = disp > 8 ? cellH * Math.max(0.42, 1 - Math.min(0.58, disp / 88)) : cellH + 0.4;
          ctx.fillStyle = onLight ? darkBg : '#F1EEE7';
          ctx.fillRect(x - bw * 0.5, y - bh * 0.5, bw, bh);
          ctx.fillStyle = onLight ? '#F1EEE7' : '#232323';
          ctx.fillText(ch, x, y + 0.5);
        } else if (pt.kind === 'solid') {
          ctx.fillStyle = onLight ? 'rgba(35,35,35,0.16)' : 'rgba(241,238,231,0.16)';
          ctx.fillRect(x - cellW * 0.5, y - cellH * 0.5, cellW, cellH);
          ctx.fillStyle = onLight ? '#232323' : '#DEDEDE';
          ctx.fillText(ch, x, y + 0.5);
        } else {
          ctx.fillStyle = onLight ? '#232323' : '#F1EEE7';
          ctx.fillText(ch, x, y + 0.5);
        }
      }

      ctx.globalAlpha = 1;
      ptr.vx *= 0.6;
      ptr.vy *= 0.6;

      if (!reduced) {
        raf = requestAnimationFrame(draw);
      }
    };

    const st = !reduced
      ? ScrollTrigger.create({
          trigger: container,
          start: 'top bottom',
          end: 'bottom top',
          scrub: 0.5,
          onUpdate: (self) => {
            scrollShiftRef.current = (self.progress - 0.5) * 44;
          },
        })
      : null;

    resize();
    draw(0);

    const onMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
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
    container.addEventListener('pointermove', onMove);
    container.addEventListener('pointerleave', onLeave);

    return () => {
      cancelAnimationFrame(raf);
      st?.kill();
      window.removeEventListener('resize', resize);
      container.removeEventListener('pointermove', onMove);
      container.removeEventListener('pointerleave', onLeave);
    };
  }, [bgTop, bgBottom, darkBg, direction, seed]);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="relative w-full h-[210px] sm:h-[260px] lg:h-[300px] overflow-hidden select-none cursor-crosshair"
      style={{
        background: `linear-gradient(to bottom, ${bgTop} 0%, ${bgTop} 24%, ${bgBottom} 76%, ${bgBottom} 100%)`,
      }}
    >
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full block" />
    </div>
  );
}

/* ─── Monumental Odometer Drum Counter ──────────────────────────────── */
const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

export function OdometerNumber({
  value,
  prefix,
  minDigits = 2,
  className = '',
}: {
  value: number;
  prefix?: string;
  minDigits?: number;
  className?: string;
}) {
  const padded = String(Math.max(0, Math.round(value))).padStart(minDigits, '0');

  return (
    <div
      className={`inline-flex items-baseline font-sans font-medium tracking-[-0.04em] leading-none tabular-nums select-none ${className}`}
      aria-label={`${prefix ?? ''}${value}`}
    >
      {prefix && <span className="mr-1 sm:mr-2">{prefix}</span>}
      <span className="inline-flex overflow-hidden h-[1em] align-bottom">
        {padded.split('').map((char, idx) => {
          const digit = Number(char);
          return (
            <span
              key={idx}
              className="relative inline-block w-[0.62em] h-[1em] overflow-hidden"
            >
              <span
                className="flex flex-col transition-transform duration-500 ease-[cubic-bezier(0.23,1,0.32,1)]"
                style={{ transform: `translateY(-${digit * 10}%)` }}
              >
                {DIGITS.map((d) => (
                  <span
                    key={d}
                    className="h-[1em] flex items-center justify-center"
                  >
                    {d}
                  </span>
                ))}
              </span>
            </span>
          );
        })}
      </span>
    </div>
  );
}
