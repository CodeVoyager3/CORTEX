"use client";
// AsciiUI · ASCII video · https://asciiui.site/animations/ascii-video
// MIT licence. Free for personal and commercial use. No credit needed.

import { useEffect, useMemo, useRef, useState } from "react";
import { AsciiStage, pieceStage, type Callout, type FieldContext, type PieceProps } from "../runtime/ascii-stage";
import { mediaField, type MediaField, type MediaOptions } from "../runtime/media-field";

export const meta = {
  slug: "ascii-video",
  name: "ASCII video",
  job: "Brand and content",
  use: "Your own video, drawn in glyphs",
  description: "Your own video or image, drawn live in glyphs in any preset, with optional labels and a timer. Your product clip becomes an ASCII hero. Read in the visitor's browser, never uploaded.",
  tags: ["video", "image", "media", "hero", "labels"],
  aspect: "16 / 9",
  defaultPreset: "trueColour",
  posterT: 1.5,
  layers: ["Media", "Background (when removed)"],
} as const;

/** A label pinned to a point of the media: x and y from 0 (left, top) to 1 (right, bottom). "\n" starts the dimmer second line. */
export type VideoLabel = { x: number; y: number; text: string; side?: "left" | "right" };

export type AsciiVideoProps = PieceProps & MediaOptions & {
  /** A video or image: a URL on your own site (or one that allows CORS), or a File or Blob the visitor chose. */
  src?: string | Blob;
  /** What the media shows, for screen readers. */
  alt?: string;
  labels?: VideoLabel[];
  /** A running clock in the lower left, with the caption under it. */
  timer?: boolean;
  caption?: string;
};

export const defaults = {
  src: "/media/ascii-video-demo.mp4", alt: "A twisted ivory ring turning under studio light, drawn in text characters", contrast: 1, gamma: 0.78, invert: false, crop: "cover", removeBackground: 0,
  labels: [
    { x: 0.71, y: 0.44, text: "Rim light\nWarm, from behind", side: "right" },
    { x: 0.27, y: 0.62, text: "Twisted ring\nThree quarter turns", side: "left" },
  ] as VideoLabel[], timer: true, caption: "Demo clip / rendered for AsciiUI",
} as const;

export default function AsciiVideo(props: AsciiVideoProps) {
  const p = { ...defaults, ...props };
  const [error, setError] = useState<string | null>(null);
  const media = useRef<MediaField | null>(null);

  // One reader per source; the media's own controls follow the props without reloading it.
  const { src, contrast, gamma, invert, crop, removeBackground } = p;
  useEffect(() => {
    if (!src) return;
    const m = mediaField(src, { contrast, gamma, invert, crop, removeBackground, onError: setError });
    media.current = m;
    return () => { m.dispose(); if (media.current === m) media.current = null; setError(null); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- options are applied by set() below without reloading
  }, [src]);
  useEffect(() => { media.current?.set({ contrast, gamma, invert, crop, removeBackground }); }, [contrast, gamma, invert, crop, removeBackground]);

  const field = useMemo(() => (c: FieldContext) => {
    const m = media.current;
    if (m && !m.error) { m.field(c); return; }
    // Before the media is ready: a faint, slow shimmer, and the stage tries again soon.
    c.pending = !m?.error;
    for (let i = 0; i < c.lum.length; i++) { const x = i % c.cols, y = (i - x) / c.cols; c.lum[i] = 0.05 * (0.5 + 0.5 * c.noise3(x * 0.06, y * 0.12, c.t * 0.3)); c.layer[i] = 1; }
  }, []);

  const callouts = useMemo<Callout[]>(() => (p.labels ?? []).map((l) => ({
    anchor: (c: FieldContext) => ({ x: l.x * c.cols, y: l.y * c.rows }), label: () => l.text, side: l.side,
  })), [p.labels]);

  const stage = pieceStage(p, meta.defaultPreset);
  return (
    <div className={p.className} style={{ position: "relative", width: "100%", aspectRatio: p.className ? undefined : meta.aspect, background: stage.background ?? "#000" }}>
      <AsciiStage {...stage} readCallouts field={field} callouts={callouts} annotate={callouts.length > 0} timer={p.timer} caption={p.caption} posterT={meta.posterT} ariaLabel={p.alt} />
      {error && (
        <p role="alert" style={{ position: "absolute", left: 16, right: 16, top: 16, margin: 0, padding: "8px 12px", font: "13px/1.4 ui-sans-serif, system-ui, sans-serif", color: "#E8E5DE", background: "rgba(20,20,22,0.92)", border: "1px solid #26262A" }}>
          {error}
        </p>
      )}
    </div>
  );
}