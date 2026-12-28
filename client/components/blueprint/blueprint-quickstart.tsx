'use client';

import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Check, Copy } from 'lucide-react';
import { OdometerNumber, TicketButton } from './primitives';
import { CORTEXRC_SNIPPET, TICKET_CHECKLIST, TICKET_PRESETS } from './data';
import { DEFAULT_INSTALL_TARGET, type InstallTarget } from './live-data';

gsap.registerPlugin(ScrollTrigger);

export function BlueprintQuickstart({
  installTarget = DEFAULT_INSTALL_TARGET,
}: {
  installTarget?: InstallTarget;
}) {
  const sectionRef = useRef<HTMLElement | null>(null);
  const [presetId, setPresetId] = useState(TICKET_PRESETS[0]!.id);
  const [copied, setCopied] = useState(false);
  const [entered, setEntered] = useState(false);
  const preset = TICKET_PRESETS.find((p) => p.id === presetId) ?? TICKET_PRESETS[0]!;

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      queueMicrotask(() => setEntered(true));
      return;
    }

    const mm = gsap.matchMedia();
    mm.add('(prefers-reduced-motion: no-preference)', () => {
      const ticket = el.querySelector('.ticket-shell');
      const items = el.querySelectorAll('.ticket-check-item');

      if (ticket) {
        gsap.fromTo(
          ticket,
          { opacity: 0.25, y: 32 },
          {
            opacity: 1,
            y: 0,
            duration: 0.72,
            ease: 'power3.out',
            scrollTrigger: {
              trigger: ticket,
              start: 'top 78%',
              once: true,
              onEnter: () => setEntered(true),
            },
          },
        );
      }

      if (items.length > 0) {
        gsap.fromTo(
          items,
          { opacity: 0, x: 12 },
          {
            opacity: 1,
            x: 0,
            duration: 0.5,
            stagger: 0.06,
            ease: 'power3.out',
            scrollTrigger: {
              trigger: ticket ?? el,
              start: 'top 72%',
              once: true,
            },
          },
        );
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
    <section
      ref={sectionRef}
      id="engine"
      className="relative bg-[#F1EEE7] text-[#232323] px-5 sm:px-10 lg:px-20 py-20 sm:py-32 scroll-mt-0"
    >
      <div className="max-w-[1280px] mx-auto space-y-12">
        {/* Top row matching reference 11-pricing.png */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
          <h2 className="font-sans text-[clamp(2.25rem,3.6vw,3.15rem)] font-medium leading-[1.06] tracking-[-0.03em] text-[#232323]">
            Install once.
            <br />
            See what breaks.
            <br />
            Merge clearly.
          </h2>

          <div className="flex items-center gap-3 font-mono text-[11px] uppercase tracking-[0.06em] text-[#5B5A56]">
            <span className="inline-flex -space-x-2" aria-hidden="true">
              {['TS', 'JS', 'PY', 'C++'].map((lang) => (
                <span
                  key={lang}
                  className="size-8 rounded-full bg-[#232323] text-[#F1EEE7] ring-2 ring-[#F1EEE7] inline-flex items-center justify-center text-[9px] font-medium"
                >
                  {lang}
                </span>
              ))}
            </span>
            <span>BEST FOR TS &amp; JS · BASIC PY &amp; C++</span>
          </div>
        </div>

        {/* ─── Giant Perforated Dark Ticket (Exact Reference Centerpiece) ─── */}
        <div className="ticket-shell relative bg-[#1C1C1C] text-white rounded-[10px] overflow-hidden shadow-[0_28px_70px_-34px_rgba(0,0,0,0.45)] will-change-transform">
          <div className="grid grid-cols-1 lg:grid-cols-[1.12fr_1fr]">
            {/* Left Side: Monumental Odometer Drum Digits */}
            <div className="relative p-7 sm:p-10 lg:p-12 flex flex-col justify-between min-h-[300px] sm:min-h-[360px]">
              <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11.5px] uppercase tracking-[0.06em] text-[#DEDEDE]">
                <span>{preset.eyebrow}</span>
                <span className="text-[#8E8C84]">{preset.caption}</span>
              </div>

              <div className="py-6 overflow-hidden">
                <OdometerNumber
                  value={entered ? preset.value : 0}
                  prefix={preset.prefix}
                  minDigits={preset.prefix ? 1 : 2}
                  className="text-[clamp(6.5rem,14vw,12.5rem)] text-white"
                />
              </div>

              {/* Quick preset switcher */}
              <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Ticket metric presets">
                {TICKET_PRESETS.map((p) => {
                  const active = p.id === preset.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setPresetId(p.id)}
                      className={`ca-focus px-2.5 py-1 rounded-[3px] font-mono text-[10.5px] uppercase tracking-[0.05em] border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#F1EEE7] text-[#232323] border-[#F1EEE7]'
                          : 'bg-transparent text-[#9E9C95] border-white/15 hover:text-white'
                      }`}
                    >
                      {p.tabLabel}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Perforation line + circular punch notches */}
            <div className="relative lg:border-l-0 border-t lg:border-t-0 border-white/15 p-7 sm:p-10 lg:p-12 flex flex-col justify-between gap-8">
              <div
                aria-hidden="true"
                className="hidden lg:block absolute left-0 inset-y-0 w-[1px] ca-ticket-perf"
              />
              <span
                aria-hidden="true"
                className="hidden lg:block absolute -left-[14px] -top-[14px] size-[28px] rounded-full bg-[#F1EEE7]"
              />
              <span
                aria-hidden="true"
                className="hidden lg:block absolute -left-[14px] -bottom-[14px] size-[28px] rounded-full bg-[#F1EEE7]"
              />

              {/* 01-05 Checklist */}
              <ul className="divide-y divide-white/[0.12] font-mono text-[11.5px] sm:text-[12px] uppercase tracking-[0.04em]">
                {TICKET_CHECKLIST.map((item, idx) => (
                  <li key={item} className="ticket-check-item py-3.5 flex items-baseline gap-4">
                    <span className="text-[#8E8C84] tabular-nums shrink-0">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <span className="text-[#F1EEE7]">{item}</span>
                  </li>
                ))}
              </ul>

              {/* Bottom CTA row matching reference */}
              <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
                <button
                  type="button"
                  onClick={() => void handleCopy()}
                  className="ca-focus inline-flex items-center gap-2 px-3.5 h-10 rounded-[4px] border border-white/20 font-mono text-[11px] uppercase tracking-[0.05em] text-[#DEDEDE] hover:text-white hover:border-white/40 transition-colors cursor-pointer"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#4ADE80]" />
                      COPIED EXAMPLE RULES
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      COPY EXAMPLE RULES
                    </>
                  )}
                </button>

                <TicketButton
                  left="INSTALL"
                  right="ON GITHUB"
                  variant="light"
                  notchBg="#1C1C1C"
                  href={installTarget.href}
                  external={installTarget.external}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Honest footnote */}
        <p className="text-[13px] leading-[1.55] text-[#5B5A56] max-w-[60ch]">
          The risk score is a guide to where to look, not a chance of failure. Scores shown
          here come from example pull requests for a fictional shop app.
        </p>
      </div>
    </section>
  );
}
