'use client';

import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Link from 'next/link';
import { CortexMark } from '@/components/brand/cortex-logo';
import { ArchitecturalSeam, TicketButton } from './primitives';
import { CORTEXRC_SNIPPET, GITHUB_REPO_URL } from './data';

gsap.registerPlugin(ScrollTrigger);

const FOOTER_RINGS = [
  { id: 'fr-1', r: 280, dir: 1, fontSize: 16, opacity: 0.72, text: 'CORTEX · PR IMPACT GUARD · TS-MORPH · ' },
  { id: 'fr-2', r: 365, dir: -1, fontSize: 19, opacity: 0.85, text: 'BASE-BRANCH .CORTEXRC.JSON · 3-HOP WALK · ' },
  { id: 'fr-3', r: 455, dir: 1, fontSize: 22, opacity: 0.94, text: 'DETERMINISTIC AST · POSTGRESQL 16 · PG-BOSS · ' },
  { id: 'fr-4', r: 550, dir: -1, fontSize: 26, opacity: 0.65, text: 'CORTEX PR IMPACT GUARD · MERGE WITH PROOF · ' },
];

export function BlueprintFooter() {
  const footerRef = useRef<HTMLElement | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const el = footerRef.current;
    if (!el) return;
    const mm = gsap.matchMedia();
    mm.add('(prefers-reduced-motion: no-preference)', () => {
      const stage = el.querySelector('.footer-vortex-stage');
      const rings = el.querySelectorAll('.footer-vortex-ring');
      if (stage && rings.length > 0) {
        rings.forEach((ring) => {
          const dir = Number((ring as HTMLElement).dataset.dir || 1);
          gsap.fromTo(
            ring,
            { rotation: 0, transformOrigin: '50% 50%' },
            {
              rotation: dir * 48,
              transformOrigin: '50% 50%',
              ease: 'none',
              scrollTrigger: {
                trigger: stage,
                start: 'top bottom',
                end: 'bottom top',
                scrub: 0.5,
              },
            },
          );
        });
      }
    });
    return () => mm.revert();
  }, []);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(CORTEXRC_SNIPPET);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <footer ref={footerRef} id="footer" className="relative bg-[#F1EEE7] text-[#232323]">
      {/* Closing Circular Vortex Portal Bookend (Matches Reference footer-20400.png) */}
      <div className="footer-vortex-stage relative w-full min-h-[72svh] sm:min-h-[82svh] bg-[#191919] flex items-center justify-center overflow-hidden px-4 py-20">
        <svg
          viewBox="-620 -620 1240 1240"
          aria-hidden="true"
          className="absolute w-[112vmax] h-[112vmax] max-w-none pointer-events-none select-none"
        >
          <defs>
            {FOOTER_RINGS.map((ring) => (
              <path
                key={ring.id}
                id={ring.id}
                d={`M 0,0 m -${ring.r},0 a ${ring.r},${ring.r} 0 1,1 ${ring.r * 2},0 a ${ring.r},${ring.r} 0 1,1 -${ring.r * 2},0`}
              />
            ))}
          </defs>
          {FOOTER_RINGS.map((ring) => {
            const circumference = 2 * Math.PI * ring.r;
            const approxCharW = ring.fontSize * 0.76;
            const unitW = ring.text.length * approxCharW;
            const count = Math.max(1, Math.floor((circumference * 0.96) / unitW));
            const fitted = ring.text.repeat(count);
            return (
              <g key={ring.id} className="footer-vortex-ring" data-dir={ring.dir}>
                <text
                  fill="#F1EEE7"
                  fillOpacity={ring.opacity}
                  fontSize={ring.fontSize}
                  fontFamily="var(--font-geist-mono), ui-monospace, monospace"
                  letterSpacing="0.14em"
                  textLength={Math.round(circumference * 0.97)}
                  lengthAdjust="spacing"
                >
                  <textPath href={`#${ring.id}`} startOffset="0%">
                    {fitted}
                  </textPath>
                </text>
              </g>
            );
          })}
        </svg>

        {/* Centered circular warm-paper CTA portal */}
        <div className="relative z-10 w-[min(86vw,410px)] aspect-square rounded-full bg-[#F1EEE7] text-[#232323] flex flex-col items-center justify-center text-center px-8 gap-6 shadow-2xl">
          <h2 className="font-sans text-[clamp(1.85rem,3.4vw,2.65rem)] font-medium leading-[1.06] tracking-[-0.03em] text-[#232323]">
            The next merge
            <br />
            is yours.
          </h2>
          <TicketButton
            left="OPEN"
            right="DASHBOARD"
            variant="dark"
            notchBg="#F1EEE7"
            href="/dashboard"
          />
        </div>
      </div>

      {/* Dissolution seam into warm footer directory */}
      <ArchitecturalSeam direction="dark-to-light" darkBg="#191919" seed={131} />

      {/* Main Footer Grid (Matches Reference footer-20900.png) */}
      <div className="max-w-[1440px] mx-auto px-6 sm:px-12 lg:px-20 pt-10 pb-16 grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
        <div className="lg:col-span-6 space-y-6">
          <div className="inline-flex items-center gap-3.5 text-[#232323]">
            <CortexMark className="size-8 text-[#232323]" strokeWidth={3.2} />
            <div className="font-mono text-[16px] leading-[1.1] tracking-[0.04em] uppercase font-medium">
              <div>CORTEX</div>
              <div>PR IMPACT GUARD</div>
            </div>
          </div>

          <p className="text-[14.5px] leading-[1.5] text-[#5B5A56] max-w-[38ch]">
            Drop this valid rule config at your repo root—CORTEX reads it from your base
            branch on every pull request.
          </p>

          <div className="flex flex-wrap items-center gap-2 max-w-[520px]">
            <input
              type="text"
              readOnly
              value=".cortexrc.json · no-api-to-worker"
              aria-label="Starter configuration identifier"
              className="flex-1 min-w-[200px] h-[40px] px-3.5 rounded-[5px] bg-[#E8E5DD] border border-[#232323]/[0.12] font-mono text-[12px] text-[#232323] outline-none"
            />
            <TicketButton
              left={copied ? 'COPIED' : 'COPY'}
              right="CONFIG"
              variant="dark"
              notchBg="#F1EEE7"
              showDot={!copied}
              onClick={() => void handleCopy()}
            />
          </div>
        </div>

        <div className="lg:col-span-6 lg:pl-20 grid grid-cols-2 gap-10 font-mono text-[12px] uppercase tracking-[0.05em]">
          <div className="space-y-3">
            <div className="font-sans normal-case tracking-normal text-[13px] text-[#5B5A56]">
              Product
            </div>
            <ul className="space-y-2 text-[#232323]">
              <li><a href="#features" className="hover:text-[#FF9100] transition-colors">FEATURES</a></li>
              <li><a href="#the-repo" className="hover:text-[#FF9100] transition-colors">THE REPO</a></li>
              <li><a href="#showcase" className="hover:text-[#FF9100] transition-colors">SHOWCASE</a></li>
              <li><a href="#engine" className="hover:text-[#FF9100] transition-colors">ENGINE</a></li>
            </ul>
          </div>

          <div className="space-y-3">
            <div className="font-sans normal-case tracking-normal text-[13px] text-[#5B5A56]">
              Resources
            </div>
            <ul className="space-y-2 text-[#232323]">
              <li><Link href="/dashboard" className="hover:text-[#FF9100] transition-colors">DASHBOARD</Link></li>
              <li><Link href="/login" className="hover:text-[#FF9100] transition-colors">SIGN IN</Link></li>
              <li><a href="#faq" className="hover:text-[#FF9100] transition-colors">FAQ</a></li>
              <li>
                <a href={GITHUB_REPO_URL} target="_blank" rel="noreferrer" className="hover:text-[#FF9100] transition-colors">
                  GITHUB ↗
                </a>
              </li>
            </ul>
          </div>
        </div>
      </div>

      <div className="max-w-[1440px] mx-auto px-6 sm:px-12 lg:px-20 py-6 border-t border-[#232323]/[0.1] flex flex-wrap items-center justify-between gap-3 font-mono text-[11px] uppercase tracking-[0.06em] text-[#5B5A56]">
        <span>© 2026 CORTEX</span>
        <span>PR IMPACT GUARD · EXAMPLE DATA LABELLED</span>
      </div>
    </footer>
  );
}
