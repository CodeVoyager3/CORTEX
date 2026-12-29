'use client';

import { useEffect, useRef, useState } from 'react';
import { Canvas, finishBoot, prefersReducedMotion, slice } from './fx';
import { backdrop, tile, type Kind } from './tiles';
import s from './signal.module.css';

const PARTS: Array<[Kind, number, number]> = [['hatch', 0, 2], ['dither', 1, 1], ['halftone', 2, 0]];

/** Loading sequence: cells, then tiles tearing in, then a slice wipe off the screen. */
export function Boot() {
  const root = useRef<HTMLDivElement | null>(null);
  const [gone, setGone] = useState(false);
  const [n, setN] = useState(0);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    if (prefersReducedMotion()) {
      const id = window.setTimeout(() => { setGone(true); finishBoot(); }, 0);
      return () => window.clearTimeout(id);
    }
    el.querySelectorAll('[data-part]').forEach((p, i) => slice(p, { delay: 250 + i * 180, duration: 520 }));
    let left = false;
    const leave = () => {
      if (left) return;
      left = true;
      const a = slice(el, { out: true, duration: 560, rows: 18 });
      finishBoot();
      a.onfinish = () => setGone(true);
    };
    const start = performance.now();
    // hold until fonts and the hero film are ready, but never longer than four seconds
    const id = window.setInterval(() => {
      const video = document.querySelector<HTMLVideoElement>('[data-hero-film]');
      const ready = document.fonts.status === 'loaded' && (!video || video.readyState >= 3);
      const time = performance.now() - start;
      setN(Math.min(ready ? 100 : 92, Math.round(time / 17)));
      if ((ready && time > 1750) || time > 4000) {
        window.clearInterval(id);
        leave();
      }
    }, 50);
    el.addEventListener('pointerdown', leave);
    return () => {
      window.clearInterval(id);
      el.removeEventListener('pointerdown', leave);
    };
  }, []);

  if (gone) return null;
  return (
    <div ref={root} className={s.boot} aria-hidden>
      <Canvas draw={backdrop} className={s.fill} />
      <div className={s.bootTiles}>
        {PARTS.map(([kind, c, r]) => (
          <div key={kind} data-part style={{ gridColumn: c + 1, gridRow: r + 1 }}>
            <Canvas draw={tile(kind)} className={s.fill} />
          </div>
        ))}
      </div>
      <p>Cortex</p>
      <span>{String(n).padStart(3, '0')}</span>
    </div>
  );
}
