/**
 * A recorded result, not live data.
 * Repository: sindresorhus/ky (MIT, public/third-party/ky-license.txt) at commit 1feef4d.
 * Change analysed: cancelBody() in source/utils/body.ts.
 * Callers, steps and score: Cortex engine at a1c22b4, run on 29 Dec 2026.
 * Compiler check: cancelBody renamed, then type-checked; the two files listed in
 * `compilerBroke` gained errors.
 */
const BLOB = 'https://github.com/sindresorhus/ky/blob/1feef4d0774c3704a5bf1e36f3c9f4e10367b72a/';

export type Excerpt = { name: string; path: string; note: string; from: number; lines: string[] };

export const EXCERPTS: Excerpt[] = [
  { name: 'body.ts', path: 'source/utils/body.ts', note: 'Changed', from: 16, lines: [
    'export const cancelBody = (value: Request | Response | undefined, keep?: Request | Response): void => {',
    '  const body = value?.body;',
    '  if (body && body !== keep?.body) {',
    '    void body.cancel().catch(() => undefined);',
    '  }',
    '};',
  ] },
  { name: 'timeout.ts', path: 'source/utils/timeout.ts', note: 'Direct caller', from: 35, lines: [
    'if (timedOut) {',
    '  cancelBody(response);',
    '  return;',
    '}',
  ] },
  { name: 'Ky.ts', path: 'source/core/Ky.ts', note: 'Direct caller', from: 113, lines: [
    'const cancelReturnedBody = (value: unknown): void => {',
    '  if (isResponse(value) || isRequest(value)) {',
    '    cancelBody(value);',
    '  }',
    '};',
  ] },
  { name: 'Ky.ts', path: 'source/core/Ky.ts', note: 'Two steps', from: 121, lines: [
    'const releaseWhenSettled = (operationPromise: Promise<unknown>): void => {',
    '  void operationPromise.then(cancelReturnedBody).catch(() => undefined);',
    '};',
  ] },
];

export const excerptUrl = (e: Excerpt) => `${BLOB}${e.path}#L${e.from}-L${e.from + e.lines.length - 1}`;

export const RESULT = {
  repo: 'sindresorhus/ky',
  commit: '1feef4d',
  symbol: 'cancelBody()',
  score: 48,
  direct: 4,
  twoStep: 2,
  threeStep: 1,
  files: 3,
  ruleFindings: 0,
  compilerBroke: ['source/core/Ky.ts', 'source/utils/timeout.ts'],
} as const;
