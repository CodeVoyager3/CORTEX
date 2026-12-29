'use client';

import { useEffect, useRef } from 'react';

export const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export const BOOTED = 'cortex:booted';
let booted = false;
export const isBooted = () => booted;
export function finishBoot() {
  booted = true;
  try {
    sessionStorage.setItem(BOOTED, '1');
  } catch {
    // Storage blocked: the loader simply plays again next time.
  }
  window.dispatchEvent(new Event(BOOTED));
}

export type Frame = { ctx: CanvasRenderingContext2D; w: number; h: number; t: number };

/** Canvas that sizes itself, pauses when off screen and draws a single still for reduced motion. */
export function Canvas({ draw, className, fps = 24 }: { draw: (f: Frame) => void; className?: string; fps?: number }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const drawRef = useRef(draw);
  useEffect(() => {
    drawRef.current = draw;
  }, [draw]);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    let raf = 0, last = 0, t = 0, w = 0, h = 0, visible = false;
    const still = prefersReducedMotion();

    const paint = () => {
      if (!w || !h) return;
      ctx.clearRect(0, 0, w, h);
      drawRef.current({ ctx, w, h, t: still ? 2.1 : t });
    };
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (last && now - last < 1000 / fps - 2) return;
      t += Math.min(0.1, last ? (now - last) / 1000 : 0);
      last = now;
      paint();
    };
    const size = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      paint();
    };
    const ro = new ResizeObserver(size);
    ro.observe(canvas);
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      cancelAnimationFrame(raf);
      last = 0;
      if (visible && !still) raf = requestAnimationFrame(loop);
    });
    io.observe(canvas);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
    };
  }, [fps]);

  return <canvas ref={ref} className={className} aria-hidden />;
}
