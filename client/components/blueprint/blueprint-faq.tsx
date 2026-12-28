'use client';

import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { motion, AnimatePresence } from 'motion/react';
import { Minus, Plus } from 'lucide-react';
import { ArchitecturalSeam, TicketButton } from './primitives';
import { EASE_OUT_EXPO, FAQ_ITEMS } from './data';
import { DEFAULT_INSTALL_TARGET, type InstallTarget } from './live-data';

gsap.registerPlugin(ScrollTrigger);

export function BlueprintFaq({
  installTarget = DEFAULT_INSTALL_TARGET,
}: {
  installTarget?: InstallTarget;
}) {
  const sectionRef = useRef<HTMLElement | null>(null);
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const mm = gsap.matchMedia();
    mm.add('(prefers-reduced-motion: no-preference)', () => {
      const rows = el.querySelectorAll('.faq-row');
      gsap.fromTo(
        rows,
        { opacity: 0, y: 16 },
        {
          opacity: 1,
          y: 0,
          duration: 0.55,
          stagger: 0.055,
          ease: 'power3.out',
          scrollTrigger: {
            trigger: el.querySelector('.faq-list'),
            start: 'top 82%',
            once: true,
          },
        },
      );
    });
    return () => mm.revert();
  }, []);

  return (
    <section ref={sectionRef} id="faq" className="relative bg-[#232323] text-white scroll-mt-0">
      <ArchitecturalSeam direction="light-to-dark" darkBg="#232323" seed={89} />

      <div className="max-w-[1440px] mx-auto px-6 sm:px-12 lg:px-20 pt-10 pb-28 sm:pt-16 sm:pb-36">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-start">
          {/* Sticky left heading + inverted light TicketButton */}
          <div className="lg:col-span-4 lg:sticky lg:top-28 space-y-6">
            <h2 className="font-sans text-[clamp(2.25rem,3.6vw,3.15rem)] font-medium leading-[1.08] tracking-[-0.028em] text-white">
              Before you install
            </h2>

            <TicketButton
              left="INSTALL"
              right="ON GITHUB"
              variant="light"
              notchBg="#232323"
              href={installTarget.href}
              external={installTarget.external}
            />
          </div>

          {/* Right Q.001 / accordion */}
          <div className="faq-list lg:col-span-8 border-t border-white/[0.14]">
            {FAQ_ITEMS.map((item, idx) => {
              const open = openIndex === idx;
              return (
                <div key={item.code} className="faq-row border-b border-white/[0.14]">
                  <button
                    type="button"
                    aria-expanded={open}
                    onClick={() => setOpenIndex(open ? null : idx)}
                    className="ca-focus w-full py-6 text-left flex items-center justify-between gap-6 cursor-pointer group"
                  >
                    <span className="font-mono text-[12px] sm:text-[13px] uppercase tracking-[0.04em] leading-[1.45]">
                      <span className="text-[#8E8C84] mr-2">{item.code} /</span>
                      <span className="text-white group-hover:text-[#F1EEE7] transition-colors">
                        {item.q}
                      </span>
                    </span>

                    <span className="shrink-0 size-7 rounded-[3px] bg-white/[0.08] group-hover:bg-white/[0.16] text-white inline-flex items-center justify-center transition-colors">
                      {open ? <Minus className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                    </span>
                  </button>

                  <AnimatePresence initial={false}>
                    {open && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.25, ease: EASE_OUT_EXPO }}
                        className="overflow-hidden"
                      >
                        <p className="pb-7 pr-10 text-[15.5px] leading-[1.58] text-[#DEDEDE]/88 max-w-[66ch]">
                          {item.a}
                        </p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
