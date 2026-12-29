'use client';

import { useEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { COLOR, FONT } from '@/components/brand/tokens';
import { BOOTED, isBooted, prefersReducedMotion } from './fx';
import { RUN } from './run';
import s from './signal.module.css';

/** Brightness picks the character, from the dark spots to the pale belly. */
const RAMP = '-=+0&8@';
/** Film seconds a print stays on the ground before the last of it is gone. */
const LIFE = RUN.stamp * 2.9;
/** A touch brighter than the text colour, to hold up over the film. */
const PRINT = '#f4f2e8';

const hash = (x: number, y: number) => {
  const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return v - Math.floor(v);
};
const mod = (a: number, n: number) => ((a % n) + n) % n;

interface Atlas {
  /** Brightness per cell, 0 where there is no cheetah. */
  light: Uint8ClampedArray;
  width: number;
  /** The same frames as an alpha mask, used to keep the cheetah in front of its prints. */
  mask: HTMLCanvasElement;
}

async function loadAtlas(): Promise<Atlas> {
  const image = new Image();
  image.src = RUN.atlas;
  await image.decode();
  const mask = document.createElement('canvas');
  mask.width = image.naturalWidth;
  mask.height = image.naturalHeight;
  const ctx = mask.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(image, 0, 0);
  const data = ctx.getImageData(0, 0, mask.width, mask.height);
  const light = new Uint8ClampedArray(mask.width * mask.height);
  for (let i = 0; i < light.length; i++) {
    light[i] = data.data[i * 4]!;
    data.data[i * 4 + 3] = light[i]! > 12 ? 255 : 0;
  }
  ctx.putImageData(data, 0, 0);
  return { light, width: mask.width, mask };
}

/** Everything drawn over the film depends only on the film's time, so it can never drift from it. */
function createOverlay(canvas: HTMLCanvasElement, atlas: Atlas) {
  const ctx = canvas.getContext('2d')!;
  const layer = document.createElement('canvas');
  const lctx = layer.getContext('2d')!;
  const prints = new Map<number, { canvas: HTMLCanvasElement; stage: number }>();
  const spare: HTMLCanvasElement[] = [];
  let w = 0, h = 0, dpr = 1, cell = 10, ox = 0, oy = 0;

  const resize = () => {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    for (const c of [canvas, layer]) {
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
    }
    // the same "cover" crop the browser gives the video
    const scale = Math.max(w / RUN.width, h / RUN.height);
    const focus = parseFloat(getComputedStyle(canvas).getPropertyValue('--focus')) / 100 || 0.5;
    cell = (RUN.width / RUN.cols) * scale;
    ox = (w - RUN.width * scale) * focus;
    oy = (h - RUN.height * scale) * 0.5;
    prints.clear();
  };

  const origin = (frame: number) => [(frame % RUN.perRow) * RUN.cols, Math.floor(frame / RUN.perRow) * RUN.rows] as const;
  const frameAt = (time: number) => Math.min(RUN.frames - 1, Math.floor(mod(time, RUN.frames / RUN.fps) * RUN.fps));

  /** One print, redrawn only when it reaches its next stage of decay. */
  const print = (index: number, age: number) => {
    const stage = Math.floor((age / LIFE) * 14);
    let entry = prints.get(index);
    if (entry?.stage === stage) return entry.canvas;
    if (!entry) {
      entry = { canvas: spare.pop() ?? document.createElement('canvas'), stage: -1 };
      prints.set(index, entry);
    }
    entry.stage = stage;
    const c = entry.canvas;
    c.width = Math.ceil(RUN.cols * cell * dpr);
    c.height = Math.ceil(RUN.rows * cell * dpr);
    const p = c.getContext('2d')!;
    p.scale(dpr, dpr);
    p.fillStyle = PRINT;
    p.strokeStyle = PRINT;
    p.font = `700 ${cell * 1.16}px ${FONT.mono}`;
    p.textAlign = 'center';
    p.textBaseline = 'middle';
    p.shadowColor = 'rgba(244, 242, 232, .55)';
    p.shadowBlur = cell * 0.7 * dpr;
    const decay = stage / 14;
    const [fx, fy] = origin(frameAt(index * RUN.stamp));
    for (let y = 0; y < RUN.rows; y++) {
      for (let x = 0; x < RUN.cols; x++) {
        const v = atlas.light[(fy + y) * atlas.width + fx + x]!;
        if (v <= 12) continue;
        const wear = decay * 1.25 - hash(x + index * 7, y) * 0.62;
        if (wear > 0.42) continue;
        const cx = (x + 0.5) * cell, cy = (y + 0.5) * cell;
        if (wear > 0.1) {
          // characters wear down to rings, then dots
          p.beginPath();
          p.arc(cx, cy, cell * (wear > 0.3 ? 0.09 : 0.26), 0, Math.PI * 2);
          if (wear > 0.2 && wear <= 0.3) {
            p.lineWidth = Math.max(0.6, cell * 0.09);
            p.stroke();
          } else p.fill();
        } else {
          p.fillText(RAMP[Math.min(RAMP.length - 1, Math.floor(((v - 13) / 243) * RAMP.length))]!, cx, cy);
        }
      }
    }
    return c;
  };

  const draw = (time: number) => {
    if (!w || !h) return;
    const drift = (age: number) => -age * RUN.speed * cell;
    const top = oy + RUN.top * cell;
    const latest = Math.floor(time / RUN.stamp);
    const live: Array<{ image: HTMLCanvasElement; x: number; age: number }> = [];
    for (let i = latest; i >= 0 && time - i * RUN.stamp < LIFE; i--) {
      const age = time - i * RUN.stamp;
      const x = ox + drift(age);
      if (x + RUN.cols * cell > 0) live.unshift({ image: print(i, age), x, age });
    }
    for (const [key, entry] of prints) {
      if (key > latest || time - key * RUN.stamp >= LIFE) {
        prints.delete(key);
        spare.push(entry.canvas);
      }
    }
    const paintPrint = (c: CanvasRenderingContext2D, item: (typeof live)[number]) =>
      c.drawImage(item.image, item.x, top, RUN.cols * cell, RUN.rows * cell);

    // behind the cheetah: arrows, the shoulder line and the older prints
    lctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    lctx.clearRect(0, 0, w, h);
    lctx.lineWidth = 1;
    lctx.strokeStyle = 'rgba(244, 242, 232, .3)';
    lctx.beginPath();
    lctx.moveTo(0, oy + RUN.shoulder * cell);
    lctx.lineTo(w, oy + RUN.shoulder * cell);
    lctx.stroke();
    const gap = 34 * cell, size = cell * 1.5, ay = oy + RUN.belly * cell;
    lctx.strokeStyle = 'rgba(244, 242, 232, .9)';
    lctx.lineWidth = Math.max(1, cell * 0.12);
    for (let x = mod(drift(time), gap) - gap; x < w + gap; x += gap) {
      if (x < ox + RUN.nose * cell) continue;
      lctx.beginPath();
      for (const [px, py] of [[0, -0.35], [1.4, -0.35], [1.4, -0.85], [2.6, 0], [1.4, 0.85], [1.4, 0.35], [0, 0.35]]) lctx.lineTo(x + px! * size * 0.6, ay + py! * size * 0.6);
      lctx.closePath();
      lctx.stroke();
    }
    for (const item of live) paintPrint(lctx, item);
    const [fx, fy] = origin(frameAt(time));
    lctx.globalCompositeOperation = 'destination-out';
    lctx.drawImage(atlas.mask, fx, fy, RUN.cols, RUN.rows, ox, top, RUN.cols * cell, RUN.rows * cell);
    lctx.globalCompositeOperation = 'source-over';

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(layer, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // the moment a print is taken it flashes over the body itself
    const newest = live[live.length - 1];
    if (newest && newest.age < RUN.stamp * 0.6) {
      ctx.globalAlpha = Math.pow(1 - newest.age / (RUN.stamp * 0.6), 1.5) * 0.92;
      paintPrint(ctx, newest);
      ctx.globalAlpha = 1;
    }

    // the stride, traced as a wave that stays on the ground behind the marker
    const mx = ox + RUN.marker * cell;
    const wave = (t: number) => oy + (RUN.shoulder + 4 - Math.sin((t / (RUN.stamp * 2)) * Math.PI * 2) * 15) * cell;
    ctx.lineWidth = Math.max(1.2, cell * 0.14);
    const span = RUN.stamp * 3.4, bits = 90;
    for (let i = 0; i < bits; i++) {
      const a = (i / bits) * span, b = ((i + 1) / bits) * span;
      if (time - b < 0) break;
      ctx.strokeStyle = `rgba(244, 242, 232, ${0.95 * (1 - i / bits)})`;
      ctx.beginPath();
      ctx.moveTo(mx + drift(a), wave(time - a));
      ctx.lineTo(mx + drift(b) - 0.5, wave(time - b));
      ctx.stroke();
    }
    const my = wave(time);
    ctx.strokeStyle = COLOR.lilac;
    ctx.beginPath();
    ctx.moveTo(mx - cell * 1.6, my);
    ctx.lineTo(mx + cell * 1.6, my);
    ctx.moveTo(mx, my - cell * 1.6);
    ctx.lineTo(mx, my + cell * 1.6);
    ctx.stroke();
  };

  return { draw, resize };
}

/** The running cheetah. Real footage; everything on top of it is drawn live. */
export function Film() {
  const video = useRef<HTMLVideoElement | null>(null);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const [paused, setPaused] = useState(false);
  const wanted = useRef(true);

  useEffect(() => {
    const v = video.current, c = canvas.current;
    if (!v || !c) return;
    let raf = 0, stopped = false, visible = true, laps = 0, last = 0;
    let overlay: ReturnType<typeof createOverlay> | null = null;
    const still = prefersReducedMotion();
    if (still) {
      wanted.current = false;
      queueMicrotask(() => setPaused(true));
    }

    const frame = () => {
      if (v.currentTime < last - 0.5) laps += 1;
      last = v.currentTime;
      // starts two laps in, so the first thing seen is already a trail
      overlay?.draw((laps + 2) * RUN.duration + v.currentTime);
    };
    const loop = () => {
      frame();
      raf = requestAnimationFrame(loop);
    };
    const update = () => {
      cancelAnimationFrame(raf);
      const run = visible && wanted.current && isBooted() && document.visibilityState === 'visible';
      if (run) {
        v.play().catch(() => {});
        raf = requestAnimationFrame(loop);
      } else {
        v.pause();
        frame();
      }
    };

    Promise.all([loadAtlas(), document.fonts.load(`700 12px ${FONT.mono}`)])
      .then(([atlas]) => {
        if (stopped) return;
        overlay = createOverlay(c, atlas);
        overlay.resize();
        frame();
      })
      .catch(() => {
        // The film still plays without its overlay.
      });
    const ro = new ResizeObserver(() => {
      overlay?.resize();
      frame();
    });
    ro.observe(c);
    const io = new IntersectionObserver(([e]) => {
      visible = e!.isIntersecting;
      update();
    });
    io.observe(c);
    window.addEventListener(BOOTED, update);
    document.addEventListener('visibilitychange', update);
    v.addEventListener('seeked', frame);
    c.addEventListener('film:toggle', update);
    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      window.removeEventListener(BOOTED, update);
      document.removeEventListener('visibilitychange', update);
      v.removeEventListener('seeked', frame);
      c.removeEventListener('film:toggle', update);
    };
  }, []);

  const toggle = () => {
    wanted.current = paused;
    setPaused(!paused);
    canvas.current?.dispatchEvent(new Event('film:toggle'));
  };

  return (
    <div className={s.scene}>
      <div className={s.film} data-hero-film>
        <video ref={video} data-film poster="/hero/run.jpg" muted loop playsInline preload="auto" aria-label="A cheetah sprinting across a field. Its outline is stamped behind it in characters.">
          <source src="/hero/run-900.mp4" type="video/mp4" media="(max-width: 900px)" />
          <source src="/hero/run.mp4" type="video/mp4" />
        </video>
        <canvas ref={canvas} aria-hidden />
      </div>
      <button type="button" className={s.pause} onClick={toggle} aria-label={paused ? 'Play film' : 'Pause film'} title={paused ? 'Play film' : 'Pause film'}>
        {paused ? <Play size={17} aria-hidden /> : <Pause size={17} aria-hidden />}
      </button>
    </div>
  );
}
