'use client';

import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';

export const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const BOOTED = 'cortex:booted';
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
/** True once the loading sequence has left the screen. */
export function useBooted() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const on = () => setReady(true);
    if (booted) on();
    window.addEventListener(BOOTED, on);
    return () => window.removeEventListener(BOOTED, on);
  }, []);
  return ready;
}

export function useInView<T extends HTMLElement>(threshold = 0.25) {
  const ref = useRef<T | null>(null);
  const [seen, setSeen] = useState(false);
  const ready = useBooted();
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setSeen(true), { threshold });
    io.observe(el);
    return () => io.disconnect();
  }, [threshold]);
  return [ref, seen && ready] as const;
}

/** A polygon made of horizontal strips, each uncovered to its own width. */
function strips(widths: number[]) {
  const n = widths.length;
  const pts = widths.flatMap((v, i) => {
    const y0 = (i / n) * 100, y1 = ((i + 1) / n) * 100;
    return [`0% ${y0}%`, `${v}% ${y0}%`, `${v}% ${y1}%`, `0% ${y1}%`];
  });
  return `polygon(${pts.join(',')})`;
}

/** The glitch wipe: an element arrives (or leaves) as torn horizontal slices. */
export function slice(el: Element, { delay = 0, duration = 620, out = false, rows = 12 } = {}) {
  const frames = [0, 0.2, 0.4, 0.6, 0.8, 1].map((p) => ({
    clipPath: strips(Array.from({ length: rows }, () => {
      const v = p === 0 ? 0 : p === 1 ? 100 : Math.max(0, Math.min(100, p * 100 + (Math.random() - 0.5) * 120));
      return out ? 100 - v : v;
    })),
    easing: 'steps(2)',
  }));
  return el.animate(frames, { delay, duration, fill: 'both' });
}

export function useSliceIn(ref: RefObject<HTMLElement | null>, seen: boolean, delay = 0) {
  useEffect(() => {
    const el = ref.current;
    if (!el || prefersReducedMotion()) return;
    if (!seen) return;
    const a = slice(el, { delay });
    a.onfinish = () => a.cancel();
    el.removeAttribute('data-wait');
    return () => a.cancel();
  }, [ref, seen, delay]);
}

export function Slice({ children, className, style, delay = 0 }: { children: ReactNode; className?: string; style?: React.CSSProperties; delay?: number }) {
  const [hold, seen] = useInView<HTMLDivElement>(0.15);
  const inner = useRef<HTMLDivElement | null>(null);
  useSliceIn(inner, seen, delay);
  // the outer box is what gets observed: a fully clipped element never counts as visible
  return (
    <div ref={hold} className={className} style={style}>
      <div ref={inner} data-wait>{children}</div>
    </div>
  );
}

const GLYPHS = 'ABCDEFGHJKLMNPQRSTUVWXYZ0123456789#$%&*+=<>/:;.\'';
const rnd = (c: string) => (c === ' ' ? ' ' : GLYPHS[Math.floor(Math.random() * GLYPHS.length)]);

/** Text that decodes left to right behind a tail of grey noise. Replays on hover. */
export function Scramble({ text, className, block = false, delay = 0 }: { text: string; className?: string; block?: boolean; delay?: number }) {
  const [ref, seen] = useInView<HTMLSpanElement>(0.1);
  const [at, setAt] = useState(0);
  const [noise, setNoise] = useState('');
  const [run, setRun] = useState(0);

  useEffect(() => {
    if (!seen) return;
    if (prefersReducedMotion()) {
      const id = window.setTimeout(() => setAt(text.length), 0);
      return () => window.clearTimeout(id);
    }
    let i = 0, id = 0;
    const wait = window.setTimeout(() => {
      id = window.setInterval(() => {
        i += 1;
        setAt(Math.min(i, text.length));
        setNoise(Array.from(text.slice(i, i + (block ? 0 : 9)), rnd).join(''));
        if (i >= text.length) window.clearInterval(id);
      }, block ? 55 : 34);
    }, delay);
    return () => {
      window.clearTimeout(wait);
      window.clearInterval(id);
    };
  }, [seen, text, run, delay, block]);

  const busy = at < text.length;
  return (
    <span ref={ref} className={className} onPointerEnter={() => !busy && setRun((r) => r + 1)}>
      <span className="sr-only">{text}</span>
      {/* the invisible copy reserves the final size so nothing reflows */}
      <span aria-hidden style={{ display: 'grid' }}>
        <span style={{ gridArea: '1/1', visibility: 'hidden' }}>{text}</span>
        <span style={{ gridArea: '1/1' }}>
          {text.slice(0, at)}
          <span style={{ opacity: 0.55 }}>{busy ? noise : ''}</span>
          {busy && block && at > 0 && <span style={{ display: 'inline-block', width: '.52em', height: '.8em', background: '#cdb4f5', marginLeft: '.06em' }} />}
        </span>
      </span>
    </span>
  );
}

export type Frame = { ctx: CanvasRenderingContext2D; w: number; h: number; t: number; dt: number; mouse: { x: number; y: number; on: boolean } };

/** Canvas that sizes itself, pauses when off screen and draws a single still for reduced motion. */
export function Canvas({ draw, className, label, fps = 30 }: { draw: (f: Frame) => void; className?: string; label?: string; fps?: number }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const drawRef = useRef(draw);
  useEffect(() => {
    drawRef.current = draw;
  }, [draw]);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const mouse = { x: -999, y: -999, on: false };
    let raf = 0, last = 0, t = 0, w = 0, h = 0, visible = true;
    const still = prefersReducedMotion();

    const paint = (dt: number) => {
      if (!w || !h) return;
      t += dt;
      ctx.clearRect(0, 0, w, h);
      drawRef.current({ ctx, w, h, t: still ? 2.1 : t, dt, mouse });
    };
    const loop = (now: number) => {
      raf = visible && !still ? requestAnimationFrame(loop) : 0;
      if (last && now - last < 1000 / fps - 2) return;
      const dt = Math.min(0.1, last ? (now - last) / 1000 : 0.016);
      last = now;
      paint(dt);
    };
    const size = () => {
      const r = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      // layout size, so a clip or transform in flight does not shrink the bitmap
      w = canvas.clientWidth || r.width;
      h = canvas.clientHeight || r.height;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      paint(0);
    };
    const move = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      mouse.x = e.clientX - r.left;
      mouse.y = e.clientY - r.top;
      mouse.on = mouse.x >= 0 && mouse.y >= 0 && mouse.x <= r.width && mouse.y <= r.height;
    };
    const ro = new ResizeObserver(size);
    ro.observe(canvas);
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible && !raf) {
        last = 0;
        raf = requestAnimationFrame(loop);
      }
    });
    io.observe(canvas);
    window.addEventListener('pointermove', move, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      window.removeEventListener('pointermove', move);
    };
  }, [fps]);

  return <canvas ref={ref} className={className} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true} />;
}
