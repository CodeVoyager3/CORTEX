/**
 * Cortex design tokens: the only place brand colours and fonts are defined.
 * Stylesheets use them as `var(--cx-ink)`; canvases and SVGs import `COLOR`.
 */
export const COLOR = {
  /** Page background. */
  ink: '#141513',
  /** Sidebar and inputs, one step below the page. */
  deep: '#0e0f0d',
  panel: '#1b1d19',
  raise: '#262823',
  /** Main text. */
  bone: '#e9eade',
  /** Secondary text. */
  dim: '#b1b5a8',
  sage: '#8f9786',
  /** The accent: the change, and anything you can act on. */
  lilac: '#cdb4f5',
  line: 'rgba(233, 234, 222, .16)',
  /** Risk levels. */
  high: '#ff8a70',
  moderate: '#f2c46d',
  low: '#8fe0ab',
} as const;

export const FONT = {
  display: '"Inter Tight Variable", "Inter Tight", Helvetica, Arial, sans-serif',
  mono: '"JetBrains Mono Variable", ui-monospace, monospace',
  serif: '"Newsreader Variable", Georgia, serif',
} as const;

/** Every token as a `--cx-*` CSS variable, set once on <html>. */
export const cssTokens = Object.fromEntries(
  Object.entries({ ...COLOR, ...FONT }).map(([name, value]) => [`--cx-${name}`, value]),
) as React.CSSProperties;
