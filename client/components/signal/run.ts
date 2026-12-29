/**
 * The hero film: real footage from "Cheetahs on the Edge (Director's Cut)" by Gregory Wilson,
 * CC BY 3.0, https://commons.wikimedia.org/wiki/File:Cheetahs_on_the_Edge_(Director%27s_Cut).ogv
 * Changes: one stride cut out and looped, background streaked, graded and extended.
 * The atlas holds that stride's brightness on a character grid, one tile per frame.
 */
export const RUN = {
  atlas: '/hero/run.png',
  width: 1920, height: 1440,
  /** Character grid across the whole frame; the atlas keeps only the rows the cheetah uses. */
  cols: 160, rows: 43, top: 50,
  perRow: 8, frames: 92, fps: 60,
  /** Film length in seconds: three strides. */
  duration: 4.6,
  /** Seconds between prints: two per stride. */
  stamp: 92 / 60 / 2,
  /** How fast prints slide back, in cells per second. */
  speed: 104,
  shoulder: 53, belly: 65, nose: 147, marker: 92,
} as const;
