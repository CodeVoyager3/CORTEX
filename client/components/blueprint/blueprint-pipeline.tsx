'use client';

import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ArchitecturalSeam } from './primitives';
import { CASCADE_FEATURES } from './data';

gsap.registerPlugin(ScrollTrigger);

export function BlueprintPipeline() {
  const sectionRef = useRef<HTMLElement | null>(null);
  const [selectedNum, setSelectedNum] = useState<string>('001');

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;

    const mm = gsap.matchMedia();
    mm.add('(prefers-reduced-motion: no-preference)', () => {
      const intro = el.querySelector('.features-intro');
      if (intro) {
        gsap.fromTo(
          intro,
          { opacity: 0, y: 28 },
          {
            opacity: 1,
            y: 0,
            duration: 0.75,
            ease: 'power3.out',
            scrollTrigger: {
              trigger: intro,
              start: 'top 82%',
              once: true,
            },
          },
        );
      }

      const items = el.querySelectorAll<HTMLElement>('[data-cascade-num]');
      items.forEach((item) => {
        const num = item.dataset.cascadeNum ?? '001';
        gsap.fromTo(
          item,
          { opacity: 0.45, y: 22 },
          {
            opacity: 1,
            y: 0,
            duration: 0.65,
            ease: 'power3.out',
            scrollTrigger: {
              trigger: item,
              start: 'top 84%',
              once: true,
            },
          },
        );

        ScrollTrigger.create({
          trigger: item,
          start: 'top 62%',
          end: 'bottom 38%',
          onEnter: () => setSelectedNum(num),
          onEnterBack: () => setSelectedNum(num),
        });
      });
    });

    return () => mm.revert();
  }, []);

  return (
    <section ref={sectionRef} id="features" className="relative bg-[#191919] text-white scroll-mt-0">
      <ArchitecturalSeam direction="light-to-dark" darkBg="#191919" seed={17} />

      <div className="max-w-[1440px] mx-auto px-6 sm:px-12 lg:px-20 pt-10 pb-28 sm:pt-16 sm:pb-40">
        {/* Two-tone editorial intro matching reference */}
        <div className="features-intro max-w-[660px] space-y-6">
          <h2 className="font-sans text-[clamp(2.25rem,3.6vw,3.15rem)] font-medium leading-[1.08] tracking-[-0.028em]">
            <span className="text-white block">Every caller already traced.</span>
            <span className="text-[#9E9C95] block">So you review what actually breaks.</span>
          </h2>

          <p className="text-[16px] sm:text-[18px] leading-[1.45] text-[#DEDEDE]/80 max-w-[54ch]">
            A production PR guard for teams that outgrew noisy name-matching graphs. Exact
            AST edges, base-branch policy checks, and deterministic fallbacks—wired once
            and running inside a single PostgreSQL-backed process.
          </p>
        </div>

        {/* Signature staggered diagonal cascade (001 → 006) */}
        <div className="mt-24 sm:mt-32 space-y-16 sm:space-y-24">
          {CASCADE_FEATURES.map((item) => {
            const active = selectedNum === item.num;
            return (
              <div key={item.num} data-cascade-num={item.num} className={`${item.indentClass} max-w-[410px]`}>
                <button
                  type="button"
                  onClick={() => setSelectedNum(item.num)}
                  className="ca-focus w-full text-left group cursor-pointer"
                >
                  <div className="flex items-center gap-2 font-mono text-[12px] uppercase tracking-[0.06em]">
                    <span className={active ? 'text-[#FF9100]' : 'text-[#8E8C84] group-hover:text-[#FF9100] transition-colors'}>
                      {item.num} /
                    </span>
                    <span className="text-white">{item.tag}</span>
                  </div>

                  <p
                    className={`mt-3 text-[15.5px] leading-[1.48] transition-all duration-300 ${
                      active
                        ? 'text-[#DEDEDE]'
                        : 'text-[#B5B3AC] ca-mask-fade-soft group-hover:text-[#DEDEDE] group-hover:[mask-image:none] group-hover:[-webkit-mask-image:none]'
                    }`}
                  >
                    {item.body}
                  </p>

                  {active && (
                    <div className="mt-3 pt-2.5 border-t border-white/10 font-mono text-[11px] text-[#9E9C95]">
                      <span className="text-[#FF9100]">&gt; </span>
                      {item.trace}
                    </div>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
