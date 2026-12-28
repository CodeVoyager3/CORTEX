import type { FieldContext } from "./core";
// asciiui-media v1.2.0
// AsciiUI · AsciiUI media field · https://asciiui.site/animations
// MIT licence. Free for personal and commercial use. No credit needed.

/**
 * mediaField: turns the user's own image or video into a field for AsciiStage.
 * Everything happens in this browser tab. Nothing is uploaded anywhere.
 *
 *   const media = mediaField(file, { crop: "cover" });
 *   <AsciiStage field={media.field} style="tiles" />
 *   media.dispose(); // when done
 *
 * Each frame it draws the media into a canvas the size of the stage's grid
 * and reads those pixels back: lum from their brightness, r/g/b from their colour.
 * On a light page (ctx.paper) lum is flipped, so the ink goes where the picture is dark, as on paper.
 */
export type MediaOptions = {
  /** 1 leaves it as it is; above 1 adds contrast. */
  contrast?: number;
  /** 1 leaves it as it is; above 1 brightens the mid-tones. */
  gamma?: number;
  invert?: boolean;
  /** cover fills the stage and crops the overflow; contain fits all of it and leaves the rest empty. */
  crop?: "cover" | "contain";
  /** Cells darker than this (0-1, after contrast and gamma) are left empty. 0 is off. */
  removeBackground?: number;
};

export type MediaField = {
  field: (ctx: FieldContext) => void;
  element: HTMLVideoElement | HTMLImageElement;
  /** Set when the pixels can't be read, with a message that says why. */
  error: string | null;
  set: (options: MediaOptions) => void;
  dispose: () => void;
};

const VIDEO = /\.(mp4|webm|mov|m4v|ogv)(\?|#|$)/i;
const CORS_ERROR =
  "This media can't be read: it comes from another site that doesn't allow it (CORS). Use a file from your own site, a file you choose here, or a server that sends Access-Control-Allow-Origin.";
const LOAD_ERROR =
  "This media didn't load. Check the address; if it's on another site, that site has to allow it (CORS: Access-Control-Allow-Origin).";

export function mediaField(src: string | Blob | HTMLVideoElement | HTMLImageElement, options: MediaOptions & { onError?: (message: string) => void } = {}): MediaField {
  let opts = { contrast: 1, gamma: 1, invert: false, crop: "cover" as const, removeBackground: 0, ...options };
  const url = typeof src === "string" ? src : src instanceof Blob ? URL.createObjectURL(src) : null;
  const isVideo = src instanceof HTMLVideoElement || (src instanceof Blob ? src.type.startsWith("video/") || (src instanceof File && !src.type.startsWith("image/") && VIDEO.test(src.name)) : typeof src === "string" && VIDEO.test(src));
  const element = typeof src === "object" && !(src instanceof Blob) ? src : document.createElement(isVideo ? "video" : "img");
  if (url) {
    if (typeof src === "string") element.crossOrigin = "anonymous"; // asks for CORS, so the pixels stay readable
    element.src = url;
  }
  let disposed = false;
  // Once disposed, the element's late events (a load cut short, a revoked blob URL) are not this field's errors.
  const fail = (message: string) => { if (!api.error && !disposed) { api.error = message; options.onError?.(message); } };
  // A refused CORS request fails the load itself (the canvas is never tainted), so listen for that too.
  element.addEventListener("error", () => fail(LOAD_ERROR), { once: true });
  if (element instanceof HTMLVideoElement) {
    Object.assign(element, { muted: true, loop: true, playsInline: true, autoplay: true });
    element.play().catch(() => undefined);
  }

  // Brightness after contrast, gamma and invert, worked out once for all 256 levels.
  let curve = new Float32Array(256);
  const build = () => {
    curve = Float32Array.from({ length: 256 }, (_, i) => {
      const l = Math.min(1, Math.max(0, (i / 255 - 0.5) * opts.contrast + 0.5)) ** (1 / Math.max(0.05, opts.gamma));
      return opts.invert ? 1 - l : l;
    });
  };
  build();

  // One small canvas per grid size, so two stages (or a row of thumbnails) can share one media source.
  const canvases = new Map<string, OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D>();
  let lastCall = 0, watching = 0;
  const api: MediaField = {
    element, error: null,
    set: (o) => { opts = { ...opts, ...o }; build(); },
    dispose: () => {
      disposed = true;
      clearInterval(watching);
      if (element instanceof HTMLVideoElement) element.pause();
      if (url && src instanceof Blob) URL.revokeObjectURL(url);
      canvases.clear();
    },
    field: (ctx) => {
      lastCall = performance.now();
      const v = element instanceof HTMLVideoElement ? element : null;
      if (v) watch();
      if (v?.paused && !api.error) v.play().catch(() => undefined);
      const w0 = v ? v.videoWidth : (element as HTMLImageElement).naturalWidth, h0 = v ? v.videoHeight : (element as HTMLImageElement).naturalHeight;
      const ready = v ? v.readyState >= 2 : (element as HTMLImageElement).complete;
      if (!ready || !w0 || !h0 || api.error) { ctx.alpha.fill(0); ctx.pending = !api.error; return; }
      const { cols, rows } = ctx;
      let c2d = canvases.get(`${cols}x${rows}`);
      if (!c2d) {
        if (canvases.size > 4) canvases.clear();
        const canvas = typeof OffscreenCanvas === "undefined" ? Object.assign(document.createElement("canvas"), { width: cols, height: rows }) : new OffscreenCanvas(cols, rows);
        c2d = canvas.getContext("2d", { willReadFrequently: true }) as OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;
        canvases.set(`${cols}x${rows}`, c2d);
      }
      // The stage's shape in source pixels: cols × aspect wide for every row.
      const want = (cols * ctx.aspect) / rows, have = w0 / h0;
      c2d.clearRect(0, 0, cols, rows);
      if (opts.crop === "contain") {
        const dw = have > want ? cols : cols * (have / want), dh = have > want ? rows * (want / have) : rows;
        c2d.drawImage(element, (cols - dw) / 2, (rows - dh) / 2, dw, dh);
      } else {
        const sw = have > want ? h0 * want : w0, sh = have > want ? h0 : w0 / want;
        c2d.drawImage(element, (w0 - sw) / 2, (h0 - sh) / 2, sw, sh, 0, 0, cols, rows);
      }
      let px: Uint8ClampedArray;
      try {
        px = c2d.getImageData(0, 0, cols, rows).data;
      } catch {
        fail(CORS_ERROR);
        ctx.alpha.fill(0);
        return;
      }
      // On a light page the darks of the picture are where the ink goes: lum flips, and its colours stay its own.
      const { lum, r, g, b, alpha } = ctx, cut = opts.removeBackground, paper = ctx.paper;
      ctx.trueColour = true;
      for (let i = 0, o = 0; i < lum.length; i++, o += 4) {
        const R = px[o], G = px[o + 1], B = px[o + 2], l = curve[(0.2126 * R + 0.7152 * G + 0.0722 * B) | 0];
        lum[i] = paper ? 1 - l : l;
        if (opts.invert) { r[i] = 255 - R; g[i] = 255 - G; b[i] = 255 - B; } else { r[i] = R; g[i] = G; b[i] = B; }
        alpha[i] = px[o + 3] / 255;
        if (cut && l < cut) alpha[i] = 0;
      }
    },
  };
  // When the stage stops asking for frames (paused, scrolled away, hidden tab), stop decoding the video too.
  // While the stage draws, a slow timer watches for it to stop, then pauses the video and stops itself.
  const watch = () => {
    if (watching || !(element instanceof HTMLVideoElement)) return;
    watching = window.setInterval(() => { if (performance.now() - lastCall > 400) { element.pause(); clearInterval(watching); watching = 0; } }, 250);
  };
  return api;
}