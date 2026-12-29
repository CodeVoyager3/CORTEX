'use client';

import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import Lenis from 'lenis';
import { useEffect, useRef, type ReactNode } from 'react';
import { BOOTED, isBooted, prefersReducedMotion } from './fx';
import s from './signal.module.css';

const DESKTOP = '(min-width: 901px) and (min-height: 560px)';

/** Calls back with 0..1 while `trigger` travels between two scroll positions. */
function onScroll(trigger: Element, start: string, end: string, update: (progress: number) => void) {
  return ScrollTrigger.create({ trigger, start, end, onUpdate: (st) => update(st.progress), onRefresh: (st) => update(st.progress) });
}

/**
 * Smooth scrolling plus every scroll-linked animation on the page. The markup is complete and
 * readable without it: starting states are only set here, so no script or reduced motion means
 * a normal, still page.
 */
export function Stage({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = root.current;
    if (!el || prefersReducedMotion()) return;
    gsap.registerPlugin(ScrollTrigger, SplitText);
    ScrollTrigger.config({ ignoreMobileResize: true });

    // Touch screens keep their own native scrolling; wheels and trackpads are eased.
    const lenis = new Lenis({ lerp: 0.12, anchors: { offset: 0 }, autoRaf: false });
    lenis.on('scroll', ScrollTrigger.update);
    const tick = (time: number) => lenis.raf(time * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);
    const begin = () => lenis.start();
    if (!isBooted()) {
      lenis.stop();
      window.addEventListener(BOOTED, begin, { once: true });
    }

    const find = <T extends Element = HTMLElement>(q: string) => el.querySelector<T>(q);
    const all = (q: string) => gsap.utils.toArray<HTMLElement>(q, el);
    const media = gsap.matchMedia(el);

    media.add({ wide: DESKTOP, small: `not all and ${DESKTOP}` }, (context) => {
      const wide = Boolean(context.conditions?.wide);

      // Headings rise into place line by line, once.
      const splits = all('[data-rise]').map((heading) =>
        SplitText.create(heading, {
          type: 'lines',
          mask: 'lines',
          linesClass: s.line,
          autoSplit: true,
          onSplit: (self) =>
            gsap.from(self.lines, {
              yPercent: 110,
              duration: 0.9,
              ease: 'power3.out',
              stagger: 0.09,
              scrollTrigger: { trigger: heading, start: 'top 88%', once: true },
            }),
        }),
      );
      all('[data-fade]').forEach((item) => {
        gsap.from(item, { y: 26, autoAlpha: 0, duration: 0.8, ease: 'power2.out', scrollTrigger: { trigger: item, start: 'top 90%', once: true } });
      });

      // 1. Parallax hero: the film falls behind while the text leaves early.
      const hero = find('[data-hero]')!;
      const scrub = { trigger: hero, start: 'top top', end: 'bottom top', scrub: true };
      gsap.to('[data-hero-film]', { yPercent: wide ? 16 : 10, scale: 1.08, ease: 'none', scrollTrigger: scrub });
      if (wide) gsap.to('[data-hero-copy]', { yPercent: -22, ease: 'none', scrollTrigger: scrub });

      // 2. Staircase: each step of the reach climbs into place.
      const reach = find('[data-reach]')!;
      const stairs = all('[data-stair]');
      const steps = all('[data-step]');
      const climb = gsap.timeline({
        defaults: { ease: 'power2.out', duration: 1 },
        scrollTrigger: {
          trigger: reach,
          start: wide ? 'top top' : 'top 45%',
          end: wide ? '+=130%' : 'bottom 75%',
          scrub: 0.4,
          pin: wide,
          anticipatePin: 1,
          onUpdate: ({ progress }) => {
            const reached = Math.min(steps.length - 1, Math.floor(progress * steps.length * 1.05));
            steps.forEach((step, i) => step.toggleAttribute('data-on', i <= reached));
          },
        },
      });
      stairs.forEach((stair, i) => {
        climb.fromTo(stair, { clipPath: 'inset(100% 0% 0% 0%)', yPercent: 30 }, { clipPath: 'inset(0% 0% 0% 0%)', yPercent: 0 }, i * 0.5);
      });

      // 3. Pinned carousel: walk from the changed function out to what depends on it.
      const trace = find('[data-trace]')!;
      const rail = find('[data-rail]')!;
      const cards = all('[data-card]');
      const fill = find('[data-rail-fill]')!;
      if (wide) {
        const distance = () => Math.max(0, rail.scrollWidth - trace.clientWidth);
        const walk = gsap.timeline({
          defaults: { ease: 'none' },
          scrollTrigger: { trigger: trace, start: 'top top', end: () => `+=${distance() + window.innerHeight * 0.35}`, scrub: 0.4, pin: true, anticipatePin: 1, invalidateOnRefresh: true },
        });
        walk.to(rail, { x: () => -distance(), duration: 1 }, 0).fromTo(fill, { scaleX: 0 }, { scaleX: 1, duration: 1 }, 0).to({}, { duration: 0.12 });
        // Tabbing to a card that is off screen scrolls the page to it.
        const reveal = (e: FocusEvent) => {
          const index = cards.findIndex((card) => card.contains(e.target as Node));
          const st = walk.scrollTrigger;
          trace.scrollLeft = 0;
          if (index < 0 || !st) return;
          const at = Math.min(1, Math.max(0, cards[index]!.offsetLeft - trace.clientWidth * 0.3) / Math.max(1, distance()));
          lenis.scrollTo(st.start + (st.end - st.start) * at * 0.89);
        };
        rail.addEventListener('focusin', reveal);
        context.add('stopReveal', () => rail.removeEventListener('focusin', reveal));
      } else {
        gsap.fromTo(fill, { scaleY: 0 }, { scaleY: 1, ease: 'none', scrollTrigger: { trigger: rail, start: 'top 70%', end: 'bottom 70%', scrub: true } });
      }

      // 4. Expanding card: the score grows until it fills the screen, counting as it goes.
      const score = find('[data-score]')!;
      const card = find('[data-score-card]')!;
      const number = find('[data-score-number]')!;
      const bars = all('[data-score-bar]');
      const target = Number(number.dataset.scoreNumber);
      const count = (p: number) => {
        const value = Math.round(target * Math.min(1, p * 1.25));
        if (number.textContent !== String(value)) number.textContent = String(value);
        bars.forEach((bar, i) => bar.toggleAttribute('data-on', i < Math.round(value / 4)));
      };
      const from = { clipPath: wide ? 'inset(16% 24% 16% 24%)' : 'inset(6% 6% 6% 6%)' };
      const to = { clipPath: 'inset(0% 0% 0% 0%)', ease: 'none' };
      if (wide) {
        gsap.timeline({ scrollTrigger: { trigger: score, start: 'top top', end: '+=110%', scrub: 0.4, pin: true, anticipatePin: 1 } })
          .fromTo(card, from, { ...to, duration: 0.7 }, 0)
          .fromTo('[data-score-side]', { autoAlpha: 0, y: 40 }, { autoAlpha: 1, y: 0, duration: 0.25, stagger: 0.06, ease: 'power2.out' }, 0.62)
          .to({}, { duration: 0.2 });
        onScroll(score, 'top 60%', 'top top-=70%', count);
      } else {
        gsap.fromTo(card, from, { ...to, scrollTrigger: { trigger: score, start: 'top 85%', end: 'top 15%', scrub: true } });
        onScroll(score, 'top 80%', 'top 10%', count);
      }

      // 5. Accuracy: every square is one file, filled as you scroll.
      gsap.utils.toArray<HTMLElement>('[data-files]').forEach((grid) => {
        const files = [...grid.children];
        const listed = Number(grid.dataset.files);
        // Full by the time the row can be read, so it never looks like a worse result.
        onScroll(grid, 'top 100%', 'top 82%', (p) => {
          const n = Math.round(p * listed);
          files.forEach((file, i) => file.toggleAttribute('data-on', i < n));
        });
      });

      // 6. The repository frame widens to the edges of the page.
      gsap.fromTo('[data-frame]', { clipPath: wide ? 'inset(0% 14% 0% 14%)' : 'inset(0% 5% 0% 5%)' }, { clipPath: 'inset(0% 0% 0% 0%)', ease: 'none', scrollTrigger: { trigger: '[data-frame]', start: 'top 92%', end: 'top 25%', scrub: true } });

      return () => splits.forEach((split) => split.revert());
    });

    // Fonts and the loader both change layout; measure again once they settle.
    const refresh = () => ScrollTrigger.refresh();
    document.fonts.ready.then(refresh);
    window.addEventListener(BOOTED, refresh, { once: true });

    return () => {
      window.removeEventListener(BOOTED, begin);
      window.removeEventListener(BOOTED, refresh);
      media.revert();
      gsap.ticker.remove(tick);
      lenis.destroy();
    };
  }, []);

  return <div ref={root} className={s.root}>{children}</div>;
}
