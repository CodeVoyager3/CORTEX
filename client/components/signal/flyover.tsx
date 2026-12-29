'use client';

import { useEffect, useRef } from 'react';
import { BLADE, BLADE_ANGLES, CHANGE_OFFSET } from '@/components/brand/cortex-logo';
import { COLOR } from '@/components/brand/tokens';
import { prefersReducedMotion } from './fx';
import s from './signal.module.css';

/** The camera flies through the middle of the Cortex mark. Driven by scroll, drawn as vectors so it stays sharp. */
export function Flyover() {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    const track = canvas?.closest<HTMLElement>('[data-fly]');
    const words = track?.querySelector<HTMLElement>('[data-fly-words]');
    const ctx = canvas?.getContext('2d');
    if (!canvas || !track || !words || !ctx || prefersReducedMotion()) return;
    const blade = new Path2D(BLADE);
    let raf = 0;

    const paint = () => {
      raf = 0;
      const box = track.getBoundingClientRect();
      const room = box.height - window.innerHeight;
      // Starts while the section is still arriving, so the mark is already moving when it lands.
      const p = Math.min(1, Math.max(0, (window.innerHeight * 0.35 - box.top) / (room + window.innerHeight * 0.35)));
      const w = canvas.clientWidth, h = canvas.clientHeight;
      const flight = Math.min(1, p / 0.72);
      const size = Math.min(w, h) * 0.0044;
      const scale = size * Math.exp(Math.pow(flight, 1.6) * 4.6);
      ctx.clearRect(0, 0, w, h);
      if (flight < 1) {
        ctx.save();
        ctx.translate(w / 2, h / 2);
        ctx.rotate(flight * 0.9);
        ctx.scale(scale, scale);
        ctx.lineWidth = 7;
        ctx.lineJoin = 'round';
        for (const [angle, colour] of [...BLADE_ANGLES.map((a) => [a, COLOR.bone] as const), [0, COLOR.lilac] as const]) {
          ctx.save();
          ctx.rotate((angle * Math.PI) / 180);
          if (angle === 0) ctx.translate(CHANGE_OFFSET, 0);
          ctx.fillStyle = colour;
          ctx.strokeStyle = colour;
          ctx.fill(blade);
          ctx.stroke(blade);
          ctx.restore();
        }
        ctx.restore();
      }
      const show = Math.min(1, Math.max(0, (flight - 0.55) / 0.35));
      words.style.opacity = String(show);
      words.style.transform = `scale(${0.86 + show * 0.14})`;
    };
    const ask = () => {
      raf ||= requestAnimationFrame(paint);
    };
    const size = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(canvas.clientWidth * dpr);
      canvas.height = Math.round(canvas.clientHeight * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      paint();
    };
    // Keyboard users who tab to the buttons early should see them.
    const focus = () => {
      const top = window.scrollY + track.getBoundingClientRect().top;
      if (Number(words.style.opacity) < 1) window.scrollTo({ top: top + track.offsetHeight - window.innerHeight });
    };
    const ro = new ResizeObserver(size);
    ro.observe(canvas);
    window.addEventListener('scroll', ask, { passive: true });
    words.addEventListener('focusin', focus);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener('scroll', ask);
      words.removeEventListener('focusin', focus);
      words.removeAttribute('style');
    };
  }, []);

  return <canvas ref={ref} className={s.flyCanvas} aria-hidden />;
}
