'use client';

import { useEffect, useMemo, useRef } from 'react';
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

interface SeamCell {
  id: string;
  col: number;
  row: number;
  ch: string;
  kind: 'solid' | 'invert' | 'glyph';
}

const SEAM_COLS = 96;
const SEAM_ROWS = 14;

/**
 * Deterministic monochrome ASCII/pixel-block dissolution band with subtle
 * ScrollTrigger-scrubbed horizontal counter-drift across alternating rows.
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

  const { bgTop, bgBottom, evenCells, oddCells } = useMemo(() => {
    const rand = mulberry32(seed * 7919 + (direction === 'light-to-dark' ? 11 : 97));
    const even: SeamCell[] = [];
    const odd: SeamCell[] = [];
    const tokens = SEAM_TOKENS;

    for (let r = 0; r < SEAM_ROWS; r++) {
      const distFromMid = Math.abs(r - (SEAM_ROWS - 1) / 2) / ((SEAM_ROWS - 1) / 2);
      const density = Math.pow(1 - distFromMid, 1.55);
      const target = r % 2 === 0 ? even : odd;

      let c = 0;
      while (c < SEAM_COLS) {
        const roll = rand();
        if (roll < density * 0.42) {
          const token = tokens[Math.floor(rand() * tokens.length)]!;
          const invertBlock = rand() < 0.34;
          const solidBlock = !invertBlock && rand() < 0.25;
          for (let k = 0; k < token.length && c + k < SEAM_COLS; k++) {
            const ch = token[k]!;
            if (ch === ' ' && rand() < 0.2) continue;
            target.push({
              id: `${r}-${c + k}`,
              col: c + k,
              row: r,
              ch,
              kind: invertBlock ? 'invert' : solidBlock ? 'solid' : 'glyph',
            });
          }
          c += token.length + Math.floor(rand() * 4) + 1;
        } else if (roll < density * 0.72) {
          const ch = tokens[Math.floor(rand() * tokens.length)]![0] ?? ':';
          target.push({
            id: `${r}-${c}`,
            col: c,
            row: r,
            ch,
            kind: rand() < 0.22 ? 'invert' : 'glyph',
          });
          c += Math.floor(rand() * 3) + 1;
        } else {
          c += 1;
        }
      }
    }

    return {
      bgTop: direction === 'light-to-dark' ? '#F1EEE7' : darkBg,
      bgBottom: direction === 'light-to-dark' ? darkBg : '#F1EEE7',
      evenCells: even,
      oddCells: odd,
    };
  }, [direction, darkBg, seed]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const mm = gsap.matchMedia();
    mm.add('(prefers-reduced-motion: no-preference)', () => {
      const evenLayer = el.querySelector('.seam-layer-even');
      const oddLayer = el.querySelector('.seam-layer-odd');
      if (evenLayer) {
        gsap.fromTo(
          evenLayer,
          { xPercent: -2.2 },
          {
            xPercent: 2.2,
            ease: 'none',
            scrollTrigger: {
              trigger: el,
              start: 'top bottom',
              end: 'bottom top',
              scrub: 0.5,
            },
          },
        );
      }
      if (oddLayer) {
        gsap.fromTo(
          oddLayer,
          { xPercent: 2.2 },
          {
            xPercent: -2.2,
            ease: 'none',
            scrollTrigger: {
              trigger: el,
              start: 'top bottom',
              end: 'bottom top',
              scrub: 0.5,
            },
          },
        );
      }
    });

    return () => mm.revert();
  }, []);

  const renderCells = (list: SeamCell[]) =>
    list.map((cell) => {
      const onLightHalf =
        direction === 'light-to-dark'
          ? cell.row < SEAM_ROWS / 2
          : cell.row >= SEAM_ROWS / 2;

      let bg = 'transparent';
      let fg = onLightHalf ? '#232323' : '#F1EEE7';

      if (cell.kind === 'invert') {
        bg = onLightHalf ? darkBg : '#F1EEE7';
        fg = onLightHalf ? '#F1EEE7' : '#232323';
      } else if (cell.kind === 'solid') {
        bg = onLightHalf ? 'rgba(35,35,35,0.14)' : 'rgba(241,238,231,0.14)';
        fg = onLightHalf ? '#232323' : '#DEDEDE';
      }

      return (
        <span
          key={cell.id}
          className="flex items-center justify-center overflow-hidden"
          style={{
            gridColumn: cell.col + 1,
            gridRow: cell.row + 1,
            backgroundColor: bg,
            color: fg,
            opacity: cell.kind === 'glyph' ? 0.68 : 1,
          }}
        >
          {cell.ch}
        </span>
      );
    });

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="relative w-full h-[210px] sm:h-[260px] lg:h-[300px] overflow-hidden select-none pointer-events-none"
      style={{
        background: `linear-gradient(to bottom, ${bgTop} 0%, ${bgTop} 49%, ${bgBottom} 50%, ${bgBottom} 100%)`,
      }}
    >
      <div
        className="seam-layer-even absolute inset-0 grid font-mono text-[9px] sm:text-[10px] leading-none will-change-transform"
        style={{
          gridTemplateColumns: `repeat(${SEAM_COLS}, minmax(0, 1fr))`,
          gridTemplateRows: `repeat(${SEAM_ROWS}, minmax(0, 1fr))`,
        }}
      >
        {renderCells(evenCells)}
      </div>
      <div
        className="seam-layer-odd absolute inset-0 grid font-mono text-[9px] sm:text-[10px] leading-none will-change-transform"
        style={{
          gridTemplateColumns: `repeat(${SEAM_COLS}, minmax(0, 1fr))`,
          gridTemplateRows: `repeat(${SEAM_ROWS}, minmax(0, 1fr))`,
        }}
      >
        {renderCells(oddCells)}
      </div>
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
