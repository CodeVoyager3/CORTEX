'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { BLADE, BLADE_ANGLES, CHANGE_OFFSET } from '@/components/brand/cortex-logo';
import { finishBoot, isBooted, prefersReducedMotion } from './fx';
import s from './signal.module.css';

const SPRING =
  'linear(0,.009,.035 2.1%,.141 4.4%,.723 12.9%,.938 16.7%,1.017,1.077 21.5%,1.094,1.1 26.3%,1.087 29.2%,1.017 38.9%,.993 45%,.989 51%,1.001 68%,1)';
const OUT = 'cubic-bezier(.16,1,.3,1)';
const IRIS = 'cubic-bezier(.7,0,.2,1)';
/** The intro has finished by now; the exit starts as soon as the page is also ready. */
const INTRO_MS = 1450;
const MAX_MS = 3500;

/** Loading sequence: blades form a C, the change lands in the gap, then the ring opens onto the page. */
export function Boot() {
  const root = useRef<HTMLDivElement | null>(null);
  const [gone, setGone] = useState(isBooted);

  // layout.tsx marks repeat visits before first paint; CSS already hides the loader for those
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    if (document.documentElement.dataset.booted !== undefined || prefersReducedMotion()) {
      el.style.display = 'none';
    }
  }, []);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    if (el.style.display === 'none') {
      const id = window.setTimeout(() => { setGone(true); finishBoot(); }, 0);
      return () => window.clearTimeout(id);
    }

    const slot = el.querySelector<HTMLElement>('[data-slot]')!;
    const word = el.querySelector<HTMLElement>('[data-word]')!;
    const ring = slot.querySelector('svg')!;
    const blades = [...ring.querySelectorAll('[data-blade]')];
    const change = ring.querySelector('[data-change]')!;
    const letters = [...word.children];
    const running: Animation[] = [];
    const go = (target: Element, frames: Keyframe[], options: KeyframeAnimationOptions) => {
      const a = target.animate(frames, { fill: 'both', ...options });
      running.push(a);
      return a;
    };

    // lay out mark + word as one centred lockup that always fits the screen
    const width = el.clientWidth, mark = slot.offsetWidth, text = word.offsetWidth;
    const total = mark * 1.22 + text;
    const fit = Math.min(1, (width - 40) / total);
    const slotX = ((mark - total) / 2) * fit;
    word.style.transform = `translateX(${((total - text) / 2) * fit}px) scale(${fit})`;
    const parked = `translateX(${slotX}px) scale(${fit})`;

    go(ring, [{ transform: 'rotate(-150deg)' }, { transform: 'none' }], { duration: 1100, easing: OUT });
    blades.forEach((b, i) =>
      go(b, [{ transform: 'translateX(-28px) rotate(-140deg) scale(0)' }, { transform: 'none' }], { delay: i * 45, duration: 800, easing: SPRING }));
    go(change, [
      { transform: 'translateX(60px) rotate(90deg) scale(.2)', opacity: 0 },
      { transform: `translateX(${CHANGE_OFFSET}px)`, opacity: 1 },
    ], { delay: 430, duration: 700, easing: SPRING });
    go(slot, [{ transform: 'none' }, { transform: parked }], { delay: 720, duration: 560, easing: IRIS });
    letters.forEach((l, i) =>
      go(l, [{ transform: 'translateY(110%)' }, { transform: 'none' }], { delay: 860 + i * 32, duration: 520, easing: OUT }));

    let left = false;
    const leave = () => {
      if (left) return;
      left = true;
      letters.forEach((l, i) =>
        go(l, [{ transform: 'none' }, { transform: 'translateY(-110%)' }], { delay: i * 12, duration: 220, easing: 'ease-in' }));
      const centre = go(slot, [{ transform: parked }, { transform: 'none' }], { delay: 60, duration: 260, easing: IRIS });
      centre.onfinish = () => {
        const radius = Math.hypot(width, el.clientHeight) / 2 + 4;
        const zoom = { duration: 640, easing: IRIS };
        go(slot, [{ transform: 'none' }, { transform: `rotate(100deg) scale(${radius / (mark * 0.12)})` }], zoom);
        const iris = go(el, [{ '--iris': '0px' }, { '--iris': `${radius}px` }] as Keyframe[], zoom);
        finishBoot();
        iris.onfinish = () => setGone(true);
      };
    };

    const start = performance.now();
    const id = window.setInterval(() => {
      const video = document.querySelector<HTMLVideoElement>('[data-hero-film]');
      const ready = document.fonts.status === 'loaded' && (!video || video.readyState >= 3);
      const time = performance.now() - start;
      if ((ready && time > INTRO_MS) || time > MAX_MS) {
        window.clearInterval(id);
        leave();
      }
    }, 40);
    el.addEventListener('pointerdown', leave);
    return () => {
      window.clearInterval(id);
      el.removeEventListener('pointerdown', leave);
      running.forEach((a) => a.cancel());
    };
  }, []);

  if (gone) return null;
  return (
    <div ref={root} className={s.boot} aria-hidden>
      <div data-slot className={s.bootMark}>
        <svg viewBox="-50 -50 100 100" strokeWidth={7} strokeLinejoin="round">
          {BLADE_ANGLES.map((a) => (
            <g key={a} transform={`rotate(${a})`}><path data-blade d={BLADE} /></g>
          ))}
          <path data-change d={BLADE} />
        </svg>
      </div>
      <div data-word className={s.bootWord}>
        {[...'CORTEX'].map((c, i) => <span key={i}>{c}</span>)}
      </div>
    </div>
  );
}
