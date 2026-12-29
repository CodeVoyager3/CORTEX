import type { Frame } from './fx';

export const INK = '#141513', BONE = '#e9eade', SAGE = '#8f9786', LILAC = '#cdb4f5';
export const MONO = '"JetBrains Mono Variable", ui-monospace, monospace';

export type Kind = 'hatch' | 'dither' | 'halftone' | 'circuit' | 'field' | 'bars' | 'waves' | 'plus' | 'hex';

const hash = (x: number, y: number) => {
  const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return v - Math.floor(v);
};
function noise(x: number, y: number) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

export function tile(kind: Kind) {
  return ({ ctx, w, h, t, mouse }: Frame) => {
    const k = t * (mouse.on ? 3 : 1);
    const bg = { hatch: LILAC, dither: SAGE, halftone: BONE, circuit: '#2b2e28', field: '#0c0d0b', bars: '#262823', waves: SAGE, plus: LILAC, hex: '#0c0d0b' }[kind];
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.lineWidth = 1;
    const line = (pts: Array<[number, number]>) => {
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.stroke();
    };
    const dot = (x: number, y: number, r: number) => {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    };
    if (kind === 'hatch') {
      ctx.strokeStyle = 'rgba(70,52,110,.55)';
      for (let x = -h + ((k * 6) % 7); x < w; x += 7) line([[x, h], [x + h, 0]]);
    } else if (kind === 'dither') {
      const c = Math.max(4, Math.round(Math.min(w, 420) / 70) + 3);
      ctx.fillStyle = '#171916';
      for (let j = 0; j * c < h; j++) for (let i = 0; i * c < w; i++) {
        const v = noise(i * 0.11 + k * 0.13, j * 0.11 - k * 0.05) * 0.7 + noise(i * 0.31 - k * 0.1, j * 0.31) * 0.3;
        if (v + (BAYER[(j % 4) * 4 + (i % 4)] / 16 - 0.5) * 0.24 < 0.45) ctx.fillRect(i * c, j * c, c, c);
      }
    } else if (kind === 'halftone') {
      ctx.fillStyle = INK;
      for (let y = 6; y < h; y += 9) for (let x = 6; x < w; x += 9) {
        const d = Math.hypot(x - w * (0.5 + 0.5 * Math.cos(k * 0.7)), y - h * (0.5 + 0.5 * Math.sin(k * 0.9)));
        dot(x, y, Math.max(0.7, 3.6 * (1 - d / (Math.max(w, h) * 0.85))));
      }
    } else if (kind === 'circuit') {
      ctx.strokeStyle = 'rgba(233,234,222,.18)';
      for (let x = -h; x < w; x += 9) line([[x, 0], [x + h, h]]);
      for (let i = 0; i < 5; i++) {
        const y = h * (0.3 + i * 0.14), b = w * (0.3 + i * 0.09), rise = h * 0.22;
        const lit = (Math.floor(k * 2) + i) % 5 < 2;
        ctx.strokeStyle = lit ? LILAC : '#77776f';
        line([[0, y], [b, y], [b + rise, y - rise], [w, y - rise]]);
        ctx.fillStyle = '#2b2e28';
        const n = b + rise + 6 + ((i * 17) % 24);
        dot(n, y - rise, 3.5);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(n, y - rise, 3.5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = BONE;
        const p = (k * 40 + i * 53) % (w + 20);
        if (p < b) ctx.fillRect(p, y - 1.5, 9, 3);
      }
    } else if (kind === 'field') {
      ctx.strokeStyle = BONE;
      ctx.fillStyle = BONE;
      for (let y = 6; y < h; y += 10) for (let x = 6; x < w; x += 10) {
        const a = noise(x * 0.035 + k * 0.25, y * 0.035) * Math.PI * 4;
        const dx = Math.cos(a) * 4, dy = Math.sin(a) * 4;
        line([[x - dx, y - dy], [x + dx, y + dy]]);
        dot(x + dx, y + dy, 1.1);
      }
    } else if (kind === 'bars') {
      ctx.fillStyle = LILAC;
      const n = Math.max(10, Math.floor(w / 9));
      for (let i = 0; i < n; i++) {
        const v = 0.08 + 0.82 * Math.pow(noise(i * 2.3, Math.floor(k * 3) * 0.7), 1.6);
        ctx.fillRect(4 + (i * (w - 8)) / n, h - v * (h - 8), 2.5, v * (h - 8));
      }
    } else if (kind === 'waves') {
      ctx.strokeStyle = 'rgba(20,21,19,.5)';
      for (let y = 3; y < h + 6; y += 6) {
        ctx.beginPath();
        for (let x = 0; x <= w; x += 3) ctx.lineTo(x, y + Math.sin(x * 0.085 + y * 0.05 + k * 1.5) * 2.6);
        ctx.stroke();
      }
    } else if (kind === 'plus') {
      ctx.strokeStyle = '#3d3158';
      for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
        const r = 1 + 4 * Math.max(0, Math.sin(k * 1.4 - (i + j) * 0.7));
        const x = (i + 0.5) * (w / 4), y = (j + 0.5) * (h / 4);
        line([[x - r, y], [x + r, y]]);
        line([[x, y - r], [x, y + r]]);
      }
    } else {
      hexDump(ctx, w, h, k);
    }
  };
}

/** A lens of hex characters that drifts and churns. */
function hexDump(ctx: CanvasRenderingContext2D, w: number, h: number, t: number) {
  ctx.font = `10px ${MONO}`;
  ctx.textBaseline = 'top';
  for (let j = 0; j * 13 < h; j++) for (let i = 0; i * 11 < w; i++) {
    const d = Math.hypot((i * 11) / w - 0.55 - Math.sin(t * 0.5) * 0.2, (j * 13) / h - 0.4);
    const a = Math.max(0, 1 - d * 1.7);
    if (a < 0.08) continue;
    ctx.fillStyle = `rgba(233,234,222,${a})`;
    ctx.fillText('0123456789ABCDEF'[Math.floor(hash(i + Math.floor(t * 2 + j), j) * 16)], i * 11 + 2, j * 13 + 2);
  }
}

/** The ring: tick marks, broken arcs, and bundles of chords hanging from the top. */
export function ring(labels: string[]) {
  return ({ ctx, w, h, t }: Frame) => {
    const r = Math.max(w * 0.4, h * 0.52), cx = w * 0.67, cy = h * 0.18 + r * 0.92;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.lineWidth = 1;
    const spin = t * 0.025;
    for (let i = 0; i < 260; i++) {
      const a = (i / 260) * Math.PI * 2 + spin;
      ctx.strokeStyle = 'rgba(233,234,222,.34)';
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      ctx.lineTo(Math.cos(a) * (r + (i % 10 ? 7 : 16)), Math.sin(a) * (r + (i % 10 ? 7 : 16)));
      ctx.stroke();
    }
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 - t * 0.06;
      for (const [k, c] of [[0.955, i % 2 ? '#8d86ab' : 'rgba(233,234,222,.5)'], [0.935, 'rgba(233,234,222,.3)']] as const) {
        ctx.strokeStyle = c;
        ctx.lineWidth = k > 0.94 ? 2.5 : 1;
        ctx.beginPath();
        ctx.arc(0, 0, r * k, a, a + 0.55);
        ctx.stroke();
      }
    }
    ctx.lineWidth = 0.7;
    ctx.strokeStyle = 'rgba(233,234,222,.2)';
    const at = (a: number) => [Math.cos(a) * r * 0.92, Math.sin(a) * r * 0.92] as const;
    for (let i = 0; i < 90; i++) {
      const a = -Math.PI / 2 + Math.sin(i * 12.9) * 0.55 + Math.sin(t * 0.2 + i) * 0.02;
      const b = Math.PI * (i % 2 ? 0.92 : 0.12) + Math.sin(i * 4.7) * 0.7 + spin;
      const [x1, y1] = at(a), [x2, y2] = at(b);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.bezierCurveTo(x1 * 0.3, y1 * 0.1, x2 * 0.3, y2 * 0.1, x2, y2);
      ctx.stroke();
      if (i % 9 === 0) {
        const u = (t * 0.25 + i * 0.13) % 1, v = 1 - u;
        ctx.fillStyle = BONE;
        ctx.fillRect(v * v * v * x1 + 3 * v * v * u * x1 * 0.3 + 3 * v * u * u * x2 * 0.3 + u * u * u * x2 - 2, v * v * v * y1 + 3 * v * v * u * y1 * 0.1 + 3 * v * u * u * y2 * 0.1 + u * u * u * y2 - 2, 4, 4);
      }
    }
    ctx.font = `11px ${MONO}`;
    ctx.fillStyle = 'rgba(233,234,222,.75)';
    labels.forEach((label, i) => {
      ctx.save();
      ctx.rotate(-Math.PI * 0.52 + i * 0.19 + Math.sin(t * 0.15) * 0.05);
      ctx.translate(r + 28, 0);
      ctx.rotate(Math.PI / 2);
      ctx.textAlign = 'center';
      ctx.fillText(label, 0, 0);
      ctx.restore();
    });
    ctx.restore();
  };
}

/** Columns of characters rolling around an invisible drum, with lilac blocks. */
export function ascii({ ctx, w, h, t, mouse }: Frame) {
  const RAMP = ' .:-=+*o#%&8@';
  ctx.font = `13px ${MONO}`;
  ctx.textBaseline = 'top';
  for (let x = 0, i = 0; x < w; x += 11, i++) {
    const u = x / w - 0.5;
    const col = Math.sin(u * 22 + Math.sin(u * 7 + t * 0.4) * 3 - t * 0.9);
    for (let y = 0, j = 0; y < h; y += 14, j++) {
      let v = col * 0.55 + noise(i * 0.12, j * 0.09 - t * 0.7) * 1.25 - 0.62;
      const d = mouse.on ? Math.hypot(x - mouse.x, y - mouse.y) : 999;
      if (d < 120) v += 1 - d / 120;
      if (v <= 0.04) continue;
      const n = Math.min(RAMP.length - 1, 1 + Math.floor(v * 11));
      const flip = hash(i, j + Math.floor(t * 5)) > 0.94;
      if (v > 0.82 && hash(i, j) > 0.72) {
        ctx.fillStyle = hash(j, i) > 0.6 ? 'rgba(205,180,245,.5)' : 'rgba(233,234,222,.28)';
        ctx.fillRect(x, y + 1, 9, 12);
      } else {
        ctx.fillStyle = `rgba(233,234,222,${Math.min(0.4, 0.05 + v * 0.34)})`;
        ctx.fillText(flip ? 'DEF012345689'[n % 12] : RAMP[n], x, y);
      }
    }
  }
}

/** The page backdrop: square cells, a few lit, a few hatched. */
export function backdrop({ ctx, w, h, t }: Frame) {
  const c = 80, step = Math.floor(t / 1.4);
  for (let j = 0; j * c < h; j++) for (let i = 0; i * c < w; i++) {
    const r = hash(i, j), flick = hash(i + step, j - step) > 0.965;
    if (r > 0.86 || flick) {
      ctx.fillStyle = `rgba(233,234,222,${flick ? 0.055 : 0.032})`;
      ctx.fillRect(i * c, j * c, c, c);
    } else if (r < 0.09) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(i * c, j * c, c, c);
      ctx.clip();
      ctx.strokeStyle = 'rgba(233,234,222,.04)';
      for (let x = -c; x < c; x += 6) {
        ctx.beginPath();
        ctx.moveTo(i * c + x, j * c + c);
        ctx.lineTo(i * c + x + c, j * c);
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.strokeStyle = 'rgba(233,234,222,.04)';
    ctx.strokeRect(i * c + 0.5, j * c + 0.5, c, c);
  }
}
