/** Turns recorded minutes into what the uptime page shows. No clock and no database in here. */

export const PARTS = ['server', 'database', 'jobs', 'github'] as const;
export type Part = (typeof PARTS)[number];

export interface Slot {
  start: Date;
  checks: number;
  database: number;
  jobs: number;
  github: number;
}

export const MINUTE = 60_000;
export const SLOT = 10 * MINUTE;
export const KEEP_DAYS = 30;

export const RANGES = {
  day: { bars: 36, step: 40 * MINUTE },
  month: { bars: KEEP_DAYS, step: 24 * 60 * MINUTE },
} as const;
export type RangeName = keyof typeof RANGES;

/** Share of the time something worked, from 0 to 1. Null where nothing is known. */
type Share = number | null;

export interface Range {
  /** When the first bar begins. Each one covers `step` milliseconds. */
  from: string;
  step: number;
  bars: Record<Part | 'overall', Share[]>;
  total: Record<Part | 'overall', Share>;
}

export interface Incident {
  part: Part;
  from: string;
  /** About how long, in minutes. */
  minutes: number;
}

export interface History {
  /** When recording began. Null before the first check. */
  since: string | null;
  ranges: Record<RangeName, Range>;
  incidents: Incident[];
}

interface Minutes {
  /** Minutes something is known about, and those in which it worked. */
  known: number;
  good: number;
}

const MAX_INCIDENTS = 12;
export const slotStart = (time: number): number => Math.floor(time / SLOT) * SLOT;
const share = ({ known, good }: Minutes): Share => (known > 0 ? Math.round((good / known) * 10_000) / 10_000 : null);

/** What one slot says about each part. */
function read(slot: Slot | undefined, expected: number): Record<Part | 'overall', Minutes> {
  const checks = slot?.checks ?? 0;
  // A check that is a few seconds late can fall into the next slot, so one missing is no downtime.
  const up = checks === 0 ? 0 : Math.min(expected, checks + 1);
  const of = (good: number): Minutes => ({ known: up, good: checks === 0 ? 0 : up * Math.min(1, good / checks) });
  return {
    server: { known: expected, good: up },
    // Nobody could look at the other parts while the server was down.
    database: of(slot?.database ?? 0),
    jobs: of(slot?.jobs ?? 0),
    github: of(slot?.github ?? 0),
    // GitHub's own trouble isn't Cortex being down.
    overall: { known: expected, good: of(Math.min(slot?.database ?? 0, slot?.jobs ?? 0)).good },
  };
}

export function summarize(slots: readonly Slot[], now: number): History {
  const byStart = new Map(slots.map((slot) => [slot.start.getTime(), slot]));
  const first = slots.length > 0 ? Math.min(...byStart.keys()) : null;
  const end = slotStart(now) + SLOT;

  const readings: Array<{ at: number; parts: ReturnType<typeof read> }> = [];
  if (first !== null) {
    for (let at = first; at < end; at += SLOT) {
      const slot = byStart.get(at);
      // Recording began, or the present is, somewhere inside a slot.
      const expected = at === first ? slot!.checks : Math.min(10, Math.floor((now - at) / MINUTE));
      if (expected > 0) readings.push({ at, parts: read(slot, expected) });
    }
  }

  const names = [...PARTS, 'overall'] as const;
  const range = ({ bars, step }: (typeof RANGES)[RangeName]): Range => {
    const from = end - bars * step;
    const sums = Object.fromEntries(names.map((name) => [name, Array.from({ length: bars }, (): Minutes => ({ known: 0, good: 0 }))])) as Record<Part | 'overall', Minutes[]>;
    for (const { at, parts } of readings) {
      if (at < from) continue;
      const bar = Math.floor((at - from) / step);
      for (const name of names) {
        sums[name][bar]!.known += parts[name].known;
        sums[name][bar]!.good += parts[name].good;
      }
    }
    const all = (list: Minutes[]) => share(list.reduce((a, b) => ({ known: a.known + b.known, good: a.good + b.good }), { known: 0, good: 0 }));
    return {
      from: new Date(from).toISOString(),
      step,
      bars: Object.fromEntries(names.map((name) => [name, sums[name].map(share)])) as Range['bars'],
      total: Object.fromEntries(names.map((name) => [name, all(sums[name])])) as Range['total'],
    };
  };

  const incidents: Incident[] = [];
  for (const part of PARTS) {
    let current: (Incident & { last: number }) | null = null;
    for (const { at, parts } of readings) {
      const { known, good } = parts[part];
      // Jobs can't run without the database, so its outages aren't listed twice.
      const bad = (part === 'jobs' ? parts.database.good : known) - good;
      if (bad < 0.5) continue;
      if (current && current.last + SLOT === at) {
        current.minutes += bad;
        current.last = at;
      } else {
        current = { part, from: new Date(at).toISOString(), minutes: bad, last: at };
        incidents.push(current);
      }
    }
  }

  return {
    since: first === null ? null : new Date(first).toISOString(),
    ranges: { day: range(RANGES.day), month: range(RANGES.month) },
    incidents: incidents
      .sort((a, b) => b.from.localeCompare(a.from))
      .slice(0, MAX_INCIDENTS)
      .map(({ part, from, minutes }) => ({ part, from, minutes: Math.max(1, Math.round(minutes)) })),
  };
}
