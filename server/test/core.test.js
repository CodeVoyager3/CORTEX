const test = require('node:test');
const assert = require('node:assert/strict');

const { resolveImportSpecifier, buildTargetKeys, resolveImportsForFile } = require('../dist/package/ast/imports');
const { parseDiffBaseAndHeadHunks, parseDiffHunks, pruneDiffText, getIndexSkipReason } = require('../dist/package/ast/diff');
const {
  cacheGetJson,
  cacheSetJson,
  cacheAcquireLock,
  cacheReleaseLock,
  resetMemoryCache,
} = require('../dist/package/cache/redis');
const { evaluateArchitectureRules, parseCortexRc } = require('../dist/package/ast/rules');
const { loadCortexRc, postPrComment, canPostPrComment } = require('../dist/app/worker-service/workers/review.worker');
const {
  computeBlastRiskScore,
  isTsOrJsFile,
  isBasicLangFile,
  partitionModifiedFiles,
  planBlastRadius,
  dedupeBasicBlastResults,
} = require('../dist/app/worker-service/services/blastRadius.service');
const {
  buildBlastMermaid,
  findModifiedSymbolsFromSnapshots,
  REUSABLE_REVIEW,
  formatCommentBody,
} = require('../dist/app/worker-service/services/review.service');
const { normalizePush } = require('../dist/app/webhook-service/normalizers');
const { ASTParser } = require('../dist/package/ast/parser');
const {
  extractTsSymbolEdges,
  extractTsSymbolEdgesAsync,
} = require('../dist/package/ast/tsEdges');

test('resolveImportSpecifier resolves relative and @/ aliased imports (root & monorepo)', () => {
  assert.equal(resolveImportSpecifier('./auth', 'src/utils/index.ts'), 'src/utils/auth');
  assert.equal(resolveImportSpecifier('../lib/db', 'src/app/page.tsx'), 'src/lib/db');
  assert.equal(resolveImportSpecifier('@/lib/api', 'app/dashboard/page.tsx'), 'lib/api');
  assert.equal(resolveImportSpecifier('@/lib/api', 'client/app/dashboard/page.tsx'), 'client/lib/api');
  assert.equal(
    resolveImportSpecifier('@/components/ui/button', 'client/app/page.tsx'),
    'client/components/ui/button',
  );
  const knownFiles = new Set(['packages/web/src/utils/auth', 'client/lib/api']);
  assert.equal(
    resolveImportSpecifier('@/utils/auth', 'packages/web/src/pages/home.tsx', knownFiles),
    'packages/web/src/utils/auth',
  );
  assert.equal(resolveImportSpecifier('react', 'app/page.tsx'), null);
});

test('buildTargetKeys includes directory key for index files', () => {
  const keys = buildTargetKeys(['src/utils/index.ts', 'src/lib/db.ts']);
  assert.equal(keys.has('src/utils/index'), true);
  assert.equal(keys.has('src/utils'), true);
  assert.equal(keys.has('src/lib/db'), true);
});

test('normalizePush ignores non-default branches and accepts default branch', () => {
  const featurePush = normalizePush({
    ref: 'refs/heads/feature/test',
    after: 'abc1234',
    repository: { full_name: 'CodeVoyager3/CORTEX', default_branch: 'main' },
    commits: [{ modified: ['src/a.ts'] }],
  });
  assert.equal(featurePush, null);

  const mainPush = normalizePush({
    ref: 'refs/heads/main',
    after: 'abc1234',
    repository: { full_name: 'CodeVoyager3/CORTEX', default_branch: 'main' },
    commits: [{ modified: ['src/a.ts'] }],
  });
  assert.ok(mainPush);
  assert.equal(mainPush.kind, 'push');
  assert.equal(mainPush.owner, 'CodeVoyager3');
  assert.equal(mainPush.repo, 'CORTEX');
});

test('ASTParser indexes both function declarations and arrow functions', () => {
  const parser = new ASTParser();
  const code = `
    import { helper } from '@/lib/helper';
    export function namedFn() { return helper(); }
    export const ArrowComp = () => { return namedFn(); };
  `;
  const chunks = parser.parseFile('app/page.tsx', code, '.tsx');
  const names = chunks.map((c) => c.name);
  assert.equal(names.includes('namedFn'), true);
  assert.equal(names.includes('ArrowComp'), true);
});

test('parseDiffHunks extracts line spans for internal function edits', () => {
  const diff = [
    'diff --git a/src/auth.ts b/src/auth.ts',
    '--- a/src/auth.ts',
    '+++ b/src/auth.ts',
    '@@ -40,6 +42,8 @@ export function verifyToken() {',
    '+  const ok = checkExpiry();',
    '@@ -90,0 +93,2 @@ export function helper() {',
  ].join('\n');

  const files = parseDiffHunks(diff);
  assert.equal(files.length, 1);
  assert.equal(files[0].filePath, 'src/auth.ts');
  assert.deepEqual(files[0].hunks, [
    { startLine: 42, endLine: 49 },
    { startLine: 93, endLine: 94 },
  ]);
});

test('resolveImportsForFile & computeBlastRiskScore behave deterministically', () => {
  const resolved = resolveImportsForFile(['./db', '@/lib/api', 'express'], 'src/routes/user.ts');
  assert.deepEqual(resolved, ['src/routes/db', 'lib/api']);

  const score = computeBlastRiskScore(
    [
      { id: '1', filePath: 'a.ts', symbolName: 'fnA', nodeType: 'function', hopDepth: 1, reason: 'direct_call' },
      { id: '2', filePath: 'b.ts', symbolName: 'fnB', nodeType: 'function', hopDepth: 2, reason: 'transitive' },
    ],
    1,
  );
  // raw = 12 + 6 + 8 + 10 = 36 -> round(100 * 36 / (36 + 80)) = 31
  assert.equal(score, 31);
});

test('evaluateArchitectureRules flags disallowed cross-layer imports from .cortexrc.json', () => {
  const cfg = parseCortexRc(JSON.stringify({
    rules: [
      {
        name: 'no-controller-worker',
        from: 'app/api-service/controllers',
        disallowImport: 'worker-service',
        severity: 'high',
      },
    ],
  }));

  const violations = evaluateArchitectureRules(cfg, [
    {
      filePath: 'app/api-service/controllers/repos.controller.ts',
      startLine: 5,
      imports: ['../../worker-service/services/index.service'],
    },
  ]);

  assert.equal(violations.length, 1);
  assert.equal(violations[0].severity, 'high');
});

test('loadCortexRc decodes .cortexrc.json from GitHub and returns undefined on 404', async () => {
  const raw = JSON.stringify({
    rules: [{ name: 'no-db-in-ui', from: 'client/', disallowImport: 'prisma', severity: 'high' }],
  });
  const okOctokit = {
    rest: {
      repos: {
        getContent: async () => ({
          data: { content: Buffer.from(raw, 'utf-8').toString('base64') },
        }),
      },
    },
  };
  const cfg = await loadCortexRc(okOctokit, 'owner', 'repo', 'main');
  assert.ok(cfg);
  assert.equal(cfg.rules.length, 1);
  assert.equal(cfg.rules[0].name, 'no-db-in-ui');

  const notFoundOctokit = {
    rest: {
      repos: {
        getContent: async () => {
          const err = new Error('Not Found');
          err.status = 404;
          throw err;
        },
      },
    },
  };
  const missing = await loadCortexRc(notFoundOctokit, 'owner', 'repo', 'main');
  assert.equal(missing, undefined);
});

test('parseDiffBaseAndHeadHunks parses base/head spans and file status', () => {
  const diff = [
    'diff --git a/src/service.ts b/src/service.ts',
    '--- a/src/service.ts',
    '+++ b/src/service.ts',
    '@@ -2,2 +8,3 @@',
    '+  return true;',
    'diff --git a/src/old.ts b/src/old.ts',
    '--- a/src/old.ts',
    '+++ /dev/null',
    '@@ -1,3 +0,0 @@',
    '-export function removedFn() {}',
  ].join('\n');

  const entries = parseDiffBaseAndHeadHunks(diff);
  assert.equal(entries.length, 2);
  assert.equal(entries[0].status, 'modified');
  assert.deepEqual(entries[0].baseHunks, [{ startLine: 2, endLine: 3 }]);
  assert.deepEqual(entries[0].headHunks, [{ startLine: 8, endLine: 10 }]);
  assert.equal(entries[1].status, 'deleted');
  assert.deepEqual(entries[1].baseHunks, [{ startLine: 1, endLine: 3 }]);
  assert.deepEqual(entries[1].headHunks, []);
});

test('findModifiedSymbolsFromSnapshots uses actual PR head/base code, not stale line numbers', () => {
  const baseCode = [
    'export function unchangedFn() {',
    '  return 1;',
    '}',
    'export function removedHelper() {',
    '  return 2;',
    '}',
  ].join('\n');

  // Added 5 lines at top, pushing changedFn to lines 6-8 in head
  const headCode = [
    '// line 1',
    '// line 2',
    '// line 3',
    '// line 4',
    '// line 5',
    'export function changedFn() {',
    '  return 42;',
    '}',
  ].join('\n');

  const diff = [
    'diff --git a/src/example.ts b/src/example.ts',
    '--- a/src/example.ts',
    '+++ b/src/example.ts',
    '@@ -4,3 +6,3 @@',
    '-export function removedHelper() { return 2; }',
    '+export function changedFn() { return 42; }',
  ].join('\n');

  const { modifiedSymbols } = findModifiedSymbolsFromSnapshots(diff, {
    headFiles: new Map([['src/example.ts', headCode]]),
    baseFiles: new Map([['src/example.ts', baseCode]]),
  });

  assert.equal(modifiedSymbols.includes('changedFn'), true);
  assert.equal(modifiedSymbols.includes('removedHelper'), true);
  assert.equal(modifiedSymbols.includes('unchangedFn'), false);
});

test('extractTsSymbolEdges resolves per-tsconfig @/ aliases and disambiguates same-name symbols', () => {
  const files = [
    {
      path: 'client/tsconfig.json',
      content: JSON.stringify({
        compilerOptions: {
          paths: { '@/*': ['./*'] },
        },
      }),
    },
    {
      path: 'client/lib/alpha.ts',
      content: 'export function parse(input: string) { return input.trim(); }\n',
    },
    {
      path: 'client/lib/beta.ts',
      content: 'export function parse(input: string) { return input.toUpperCase(); }\n',
    },
    {
      path: 'client/app/page.tsx',
      content: [
        "import { parse } from '@/lib/alpha';",
        'export function renderPage() {',
        '  return parse("hello");',
        '}',
      ].join('\n'),
    },
  ];

  const edges = extractTsSymbolEdges(files);
  const parseEdges = edges.filter((e) => e.fromSymbol === 'renderPage' && e.toSymbol === 'parse');
  assert.equal(parseEdges.length, 1);
  assert.equal(parseEdges[0].toFile, 'client/lib/alpha.ts');
  assert.equal(parseEdges[0].toLine, 1);
  assert.equal(parseEdges[0].fromFile, 'client/app/page.tsx');
  assert.equal(parseEdges[0].fromLine, 3);

  assert.equal(engineFor('client/app/page.tsx').name, 'ts-morph');
  assert.equal(engineFor('scripts/tool.py').name, 'pyright');
  assert.equal(engineFor('native/calc.cpp').name, 'clangd');
  assert.equal(engineFor('README.md'), undefined);
});

test('extractTsSymbolEdgesAsync matches sync extractTsSymbolEdges output', async () => {
  const files = [
    {
      path: 'client/tsconfig.json',
      content: JSON.stringify({
        compilerOptions: {
          paths: { '@/*': ['./*'] },
        },
      }),
    },
    {
      path: 'client/lib/alpha.ts',
      content: 'export function parse(input: string) { return input.trim(); }\n',
    },
    {
      path: 'client/lib/beta.ts',
      content: 'export function parse(input: string) { return input.toUpperCase(); }\n',
    },
    {
      path: 'client/app/page.tsx',
      content: [
        "import { parse } from '@/lib/alpha';",
        'export function renderPage() {',
        '  return parse("hello");',
        '}',
      ].join('\n'),
    },
  ];

  const syncEdges = extractTsSymbolEdges(files);
  const asyncEdges = await extractTsSymbolEdgesAsync(files);
  assert.deepEqual(asyncEdges, syncEdges);
});

test('buildBlastMermaid emits color-coded mermaid flowchart for impacted nodes', () => {
  const mermaid = buildBlastMermaid(
    ['verifyToken'],
    ['src/auth.ts'],
    [
      { id: '1', filePath: 'src/routes/login.ts', symbolName: 'loginHandler', nodeType: 'function', hopDepth: 1, reason: 'direct_call' },
      { id: '2', filePath: 'src/auth.test.ts', symbolName: 'authTests', nodeType: 'function', hopDepth: 2, reason: 'transitive' },
    ],
  );
  assert.ok(mermaid && mermaid.includes('```mermaid'));
  assert.ok(mermaid.includes('flowchart LR'));
  assert.ok(mermaid.includes('loginHandler'));
  assert.ok(mermaid.includes(':::test'));
});

test('pruneDiffText drops lockfiles and assets', () => {
  const rawDiff = [
    'diff --git a/package-lock.json b/package-lock.json',
    '--- a/package-lock.json',
    '+++ b/package-lock.json',
    '@@ -1,2 +1,2 @@',
    '-"a": 1',
    '+"a": 2',
    'diff --git a/src/auth.ts b/src/auth.ts',
    '--- a/src/auth.ts',
    '+++ b/src/auth.ts',
    '@@ -10,2 +10,2 @@',
    '-return false;',
    '+return true;',
  ].join('\n');

  const { prunedDiff, keptFiles, skippedFiles } = pruneDiffText(rawDiff);
  assert.deepEqual(skippedFiles, ['package-lock.json']);
  assert.deepEqual(keptFiles, ['src/auth.ts']);
  assert.equal(prunedDiff.includes('package-lock.json'), false);
  assert.equal(prunedDiff.includes('src/auth.ts'), true);
});

test('partitionModifiedFiles splits TS/JS, Python/C++, and ignored non-code files', () => {
  assert.equal(isTsOrJsFile('src/index.ts'), true);
  assert.equal(isTsOrJsFile('client/app/page.tsx'), true);
  assert.equal(isTsOrJsFile('lib/helper.mjs'), true);
  assert.equal(isTsOrJsFile('scripts/job.py'), false);
  assert.equal(isTsOrJsFile('engine/core.cpp'), false);
  assert.equal(isTsOrJsFile('README.md'), false);

  assert.equal(isBasicLangFile('scripts/job.py'), true);
  assert.equal(isBasicLangFile('engine/core.hpp'), true);
  assert.equal(isBasicLangFile('README.md'), false);
  assert.equal(isBasicLangFile('package.json'), false);

  const { tsJsFiles, nonTsJsFiles, ignoredFiles } = partitionModifiedFiles([
    'src/index.ts',
    'scripts/job.py',
    'client/app/page.tsx',
    'engine/core.cpp',
    'README.md',
    'package.json',
  ]);
  assert.deepEqual(tsJsFiles, ['src/index.ts', 'client/app/page.tsx']);
  assert.deepEqual(nonTsJsFiles, ['scripts/job.py', 'engine/core.cpp']);
  assert.deepEqual(ignoredFiles, ['README.md', 'package.json']);
});

test('planBlastRadius picks a method per language and never matches files that are not code', () => {
  const jsOnly = (file) => /\.ts$/.test(file);
  assert.deepEqual(planBlastRadius(['src/a.ts', 'README.md'], jsOnly), { preciseFiles: ['src/a.ts'], nativeFiles: [], jsFiles: [] });
  assert.deepEqual(planBlastRadius(['README.md', 'docs/guide.md'], () => false), { preciseFiles: [], nativeFiles: [], jsFiles: [] });
  assert.deepEqual(planBlastRadius(['src/a.ts', 'scripts/job.py', 'x.cc'], jsOnly), {
    preciseFiles: ['src/a.ts'], nativeFiles: ['scripts/job.py', 'x.cc'], jsFiles: [],
  });
  // Precise Python must not make JavaScript without edges look precise too.
  assert.deepEqual(planBlastRadius(['src/a.ts', 'scripts/job.py'], (file) => file.endsWith('.py')), {
    preciseFiles: ['scripts/job.py'], nativeFiles: [], jsFiles: ['src/a.ts'],
  });
});

test('parseCortexRc accepts array rules schema and ignores invalid layers object', () => {
  const valid = parseCortexRc(JSON.stringify({
    rules: [{ from: 'app/api-service', disallowImport: 'worker-service', severity: 'high' }],
  }));
  assert.equal(valid.rules.length, 1);
  assert.equal(valid.rules[0].from, 'app/api-service');
  assert.equal(valid.rules[0].disallowImport, 'worker-service');
  assert.equal(valid.rules[0].severity, 'high');

  const invalid = parseCortexRc(JSON.stringify({
    rules: {
      layers: {
        controllers: { cannotImport: ['prisma'] },
      },
    },
  }));
  assert.equal(invalid.rules.length, 0);
});

test('cache helpers handle JSON round-trip and singleflight locks', async () => {
  resetMemoryCache();

  await cacheSetJson('test:json', { ok: true, count: 3 }, 60);
  assert.deepEqual(await cacheGetJson('test:json'), { ok: true, count: 3 });
  assert.equal(await cacheGetJson('test:missing'), null);

  assert.equal(await cacheAcquireLock('test:lock', 60), true);
  assert.equal(await cacheAcquireLock('test:lock', 60), false);
  await cacheReleaseLock('test:lock');
  assert.equal(await cacheAcquireLock('test:lock', 60), true);
  await cacheReleaseLock('test:lock');

  resetMemoryCache();
});

test('dedupeBasicBlastResults collapses duplicate file-level direct_import rows', () => {
  const input = [
    { id: 'vm1', filePath: 'engine/src/vm.cpp', symbolName: 'fn1', nodeType: 'function', hopDepth: 1, reason: 'direct_import', referenceLine: 10 },
    { id: 'vm2', filePath: 'engine/src/vm.cpp', symbolName: 'fn2', nodeType: 'function', hopDepth: 1, reason: 'direct_import', referenceLine: 40 },
    { id: 'vm3', filePath: 'engine/src/vm.cpp', symbolName: 'fn3', nodeType: 'function', hopDepth: 1, reason: 'direct_import', referenceLine: 90 },
    { id: 'p1', filePath: 'engine/src/parser.cpp', symbolName: 'parse', nodeType: 'function', hopDepth: 1, reason: 'direct_call', referenceLine: 12 },
    { id: 'p2', filePath: 'engine/src/parser.cpp', symbolName: 'other', nodeType: 'function', hopDepth: 1, reason: 'direct_import', referenceLine: 55 },
    { id: 'p3', filePath: 'engine/src/parser.cpp', symbolName: 'helper', nodeType: 'function', hopDepth: 2, reason: 'transitive', referenceLine: 80 },
  ];

  const deduped = dedupeBasicBlastResults(input);
  assert.equal(deduped.length, 3);

  const vmEntry = deduped.find((d) => d.filePath === 'engine/src/vm.cpp');
  assert.ok(vmEntry);
  assert.equal(vmEntry.reason, 'direct_import');
  assert.equal(vmEntry.symbolName, '(file import)');
  assert.equal(vmEntry.referenceLine, null);

  const parserEntries = deduped.filter((d) => d.filePath === 'engine/src/parser.cpp');
  assert.deepEqual(
    parserEntries.map((e) => e.symbolName).sort(),
    ['helper', 'parse'],
  );
});

test('postPrComment skips gracefully on 401/403/404 and updates existing marker comment', async () => {
  const forbiddenOctokit = {
    rest: {
      issues: {
        listComments: async () => ({ data: [] }),
        createComment: async () => {
          const err = new Error('Resource not accessible by personal access token');
          err.status = 403;
          throw err;
        },
        updateComment: async () => ({}),
      },
    },
  };
  const skipped = await postPrComment(forbiddenOctokit, 'fursonek', 'smooth', 1273, 'body');
  assert.equal(skipped.posted, false);
  assert.ok(skipped.skippedReason.includes('403'));

  const unauthOctokit = {
    rest: {
      issues: {
        listComments: async () => {
          const err = new Error('Requires authentication');
          err.status = 401;
          throw err;
        },
        createComment: async () => ({}),
        updateComment: async () => ({}),
      },
    },
  };
  const skipped401 = await postPrComment(unauthOctokit, 'owner', 'repo', 5, 'body');
  assert.equal(skipped401.posted, false);
  assert.ok(skipped401.skippedReason.includes('401'));

  let updatedId = null;
  const updateOctokit = {
    rest: {
      issues: {
        listComments: async () => ({
          data: [{ id: 99, body: '<!-- cortex-review:pr-7 --> old' }],
        }),
        createComment: async () => ({}),
        updateComment: async ({ comment_id }) => {
          updatedId = comment_id;
          return {};
        },
      },
    },
  };
  const updated = await postPrComment(updateOctokit, 'owner', 'repo', 7, 'new body');
  assert.deepEqual(updated, { posted: true, action: 'updated', commentId: 99 });
  assert.equal(updatedId, 99);

  const serverErrorOctokit = {
    rest: {
      issues: {
        listComments: async () => ({ data: [] }),
        createComment: async () => {
          const err = new Error('Internal Server Error');
          err.status = 500;
          throw err;
        },
        updateComment: async () => ({}),
      },
    },
  };
  await assert.rejects(() => postPrComment(serverErrorOctokit, 'owner', 'repo', 9, 'body'), /Internal Server Error/);
});

test('canPostPrComment requires both an installationId and configured GitHub App', () => {
  assert.equal(canPostPrComment(undefined, true), false);
  assert.equal(canPostPrComment(12345, false), false);
  assert.equal(canPostPrComment(undefined, false), false);
  assert.equal(canPostPrComment(12345, true), true);
});

test('linkImpact links what is listed by its real edges, and falls back to what it was reached through', () => {
  const { linkImpact, ROOT } = require('../dist/app/worker-service/services/blastRadius.service');
  const node = (file, symbol, hopDepth, extra = {}) => ({ id: `${file}::${symbol}::L5`, filePath: file, symbolName: symbol, hopDepth, resolution: 'ts-morph', ...extra });
  const edge = (from, to, kind = 'call') => ({ fromFile: from[0], fromSymbol: from[1], toFile: to[0], toSymbol: to[1], kind });
  const a = node('a.ts', 'a', 1), b = node('b.ts', 'B.b', 2), c = node('c.ts', 'c', 2, { viaSymbol: 'a', resolution: 'basic' });
  const links = linkImpact(new Map([['x.ts::x', ROOT]]), [a, b, c], [
    edge(['a.ts', 'a'], ['x.ts', 'x']),
    edge(['b.ts', 'B.b'], ['a.ts', 'a'], 'maybe'),
    edge(['b.ts', 'B.b'], ['a.ts', 'a']),
    edge(['a.ts', 'a'], ['a.ts', 'a']),
    edge(['gone.ts', 'z'], ['a.ts', 'a']),
  ]);
  assert.deepEqual(links, [
    { from: a.id, to: ROOT, certain: true },
    { from: b.id, to: a.id, certain: true },
    { from: c.id, to: a.id, certain: false },
  ]);
  // Two that depend on each other still need a way to the middle.
  const d = node('d.ts', 'd', 1), e = node('e.ts', 'e', 1);
  const loop = linkImpact(new Map([['x.ts::x', ROOT]]), [d, e], [edge(['d.ts', 'd'], ['e.ts', 'e']), edge(['e.ts', 'e'], ['d.ts', 'd'])]);
  assert.equal(loop.filter((l) => l.to === ROOT).length, 2);
});

test('a review graph keeps each changed function apart and remembers steps inside the changed files', () => {
  const { changeId, foldNodes } = require('../dist/app/worker-service/services/blastRadius.service');
  const { graphOfReview } = require('../dist/app/api-service/graph');
  const link = (from, to, certain = true) => ({ from, to, certain });
  const folded = foldNodes(
    [link('far', 'in2'), link('in2', 'in1', false), link('in1', 'change:a.ts::a'), link('near', 'change:a.ts::a'), link('near', 'in1'), link('in1', 'in2')],
    new Map([['in1', 'one'], ['in2', 'two']]),
  );
  assert.deepEqual(folded, [
    { from: 'far', to: 'change:a.ts::a', certain: false, through: ['one', 'two'] },
    { from: 'near', to: 'change:a.ts::a', certain: true },
  ]);

  const node = (id, hopDepth, viaSymbol, links) => ({ id, filePath: 'f.ts', symbolName: id, hopDepth, viaSymbol, resolution: 'ts-morph', ...(links ? { links } : {}) });
  const saved = graphOfReview([node('x', 1, 'a', [{ to: changeId('a.ts', 'a'), certain: true }]), node('y', 1, null, [{ to: changeId('b.ts', '<module>'), certain: true }])], ['a']);
  assert.deepEqual(saved.changed.map((c) => [c.name, c.file]), [['a', 'a.ts'], ['(top-level code)', 'b.ts']]);

  // Saved before links were: only the names are known.
  const old = graphOfReview([node('x', 1, 'a'), node('y', 1, 'b'), node('z', 2, 'x'), node('q', 1, null)], ['a', 'b']);
  assert.deepEqual(old.links.map((l) => [l.from, l.to]), [['x', changeId('', 'a')], ['y', changeId('', 'b')], ['z', 'x'], ['q', 'root']]);
  assert.deepEqual(old.changed.map((c) => c.name), ['a', 'b', 'This pull request']);
  assert.deepEqual(graphOfReview([], ['a']), { changed: [], links: [] });
});

test('uptime: missing minutes are downtime, and only what was seen counts', () => {
  const { summarize, SLOT, MINUTE } = require('../dist/app/uptime-service/history');
  const t0 = Date.UTC(2027, 0, 1, 12, 0);
  const slot = (i, checks = 10, extra = {}) => ({ start: new Date(t0 + i * SLOT), checks, database: checks, jobs: checks, github: checks, ...extra });

  const empty = summarize([], t0);
  assert.equal(empty.since, null);
  assert.ok(empty.ranges.day.bars.server.every((s) => s === null));

  // Started late in the first slot, one check late once, and a slot still going on: all fine.
  const fine = summarize([slot(0, 3), slot(1, 9), slot(2), slot(3, 4)], t0 + 3 * SLOT + 5 * MINUTE);
  assert.equal(fine.ranges.day.total.overall, 1);
  assert.deepEqual(fine.incidents, []);
  assert.equal(fine.ranges.day.bars.server.at(-1), 1);
  assert.equal(fine.ranges.day.bars.server[0], null);

  // Off for two whole slots: 20 of 50 minutes.
  const off = summarize([slot(0), slot(3), slot(4)], t0 + 5 * SLOT - 1);
  assert.deepEqual(off.incidents, [{ part: 'server', from: new Date(t0 + SLOT).toISOString(), minutes: 20 }]);
  assert.ok(Math.abs(off.ranges.day.total.server - 29 / 49) < 0.02);
  assert.equal(off.ranges.day.total.database, 1, 'nobody saw the database while the server was off');
  assert.equal(off.ranges.day.total.overall, off.ranges.day.total.server);

  // The database failed half of one slot. GitHub failing isn't Cortex failing.
  const part = summarize([slot(0), slot(1, 10, { database: 5, jobs: 5 }), slot(2, 10, { github: 0 })], t0 + 3 * SLOT - 1);
  assert.equal(part.ranges.day.total.server, 1);
  assert.ok(Math.abs(part.ranges.day.total.overall - 24 / 29) < 0.01);
  assert.deepEqual(part.incidents.map((i) => [i.part, i.minutes]), [['github', 9], ['database', 5]]);
  // Two servers side by side during a deployment don't count as more than up.
  assert.equal(summarize([slot(0), slot(1, 19)], t0 + 2 * SLOT - 1).ranges.day.total.server, 1);
});

test('computeBlastRiskScore weights findings by severity and enforces floors', () => {
  assert.equal(computeBlastRiskScore([], [{ severity: 'low' }]), 6);
  assert.equal(computeBlastRiskScore([], [{ severity: 'medium' }]), 13);
  assert.equal(computeBlastRiskScore([], [{ severity: 'high' }]), 40);
  assert.equal(computeBlastRiskScore([], [{ severity: 'critical' }]), 65);
  assert.equal(
    computeBlastRiskScore(
      [{ id: '1', filePath: 'a.ts', symbolName: 'fn', nodeType: 'function', hopDepth: 1, reason: 'direct_call' }],
      [{ severity: 'high' }],
    ),
    40,
  );
});

test('extractTsSymbolEdges bridges cast aliases, typed arrow wrappers, and local closures', () => {
  const files = [
    {
      path: 'tsconfig.json',
      content: JSON.stringify({ compilerOptions: { target: 'esnext' } }),
    },
    {
      path: 'src/persist.ts',
      content: [
        'const persistImpl = (fn: () => void) => fn();',
        'export const persist = persistImpl as unknown as (fn: () => void) => void;',
      ].join('\n'),
    },
    {
      path: 'src/react.ts',
      content: [
        'export function useStore() { return 1; }',
        'const createImpl = () => {',
        '  const useBoundStore = () => useStore();',
        '  return useBoundStore;',
        '};',
        'export const create = (() => createImpl()) as () => () => number;',
      ].join('\n'),
    },
    {
      path: 'tests/app.test.ts',
      content: [
        "import { persist } from '../src/persist';",
        "import { create } from '../src/react';",
        'export function runTest() {',
        '  persist(() => {});',
        '  return create();',
        '}',
      ].join('\n'),
    },
  ];

  const edges = extractTsSymbolEdges(files);
  assert.ok(
    edges.some((e) => e.fromFile === 'src/persist.ts' && e.fromSymbol === 'persist' && e.toSymbol === 'persistImpl'),
    'expected alias edge persist -> persistImpl',
  );
  assert.ok(
    edges.some((e) => e.fromFile === 'src/react.ts' && e.fromSymbol === 'createImpl' && e.toSymbol === 'useStore'),
    'expected local closure edge createImpl -> useStore',
  );
  assert.ok(
    edges.some((e) => e.fromFile === 'src/react.ts' && e.fromSymbol === 'create' && e.toSymbol === 'createImpl'),
    'expected typed arrow wrapper edge create -> createImpl',
  );
});

test('extractTsSymbolEdges resolves HOF bindings, extended tsconfigs, and package exports', () => {
  const files = [
    {
      path: 'package.json',
      content: JSON.stringify({
        name: 'my-lib',
        exports: {
          '.': { import: './dist/index.mjs' },
          './extra': { import: './dist/extra/index.mjs' },
        },
      }),
    },
    {
      path: 'tsconfig.json',
      content: JSON.stringify({ compilerOptions: { target: 'esnext' } }),
    },
    {
      path: 'test/tsconfig.json',
      content: JSON.stringify({ extends: '../tsconfig.json' }),
    },
    {
      path: 'src/index.ts',
      content: [
        'const wrap = <T>(fn: T): T => fn;',
        'export const coreHandler = () => 42;',
        'export const useLib = wrap(coreHandler);',
      ].join('\n'),
    },
    {
      path: 'src/extra/index.ts',
      content: 'export const runExtra = () => 1;\n',
    },
    {
      path: 'test/lib.test.ts',
      content: [
        "import { useLib } from 'my-lib';",
        "import { runExtra } from 'my-lib/extra';",
        'export function testAll() {',
        '  return useLib() + runExtra();',
        '}',
      ].join('\n'),
    },
  ];

  const edges = extractTsSymbolEdges(files);
  assert.ok(
    edges.some((e) => e.fromFile === 'src/index.ts' && e.fromSymbol === 'useLib' && e.toSymbol === 'coreHandler'),
    'expected HOF binding edge useLib -> coreHandler',
  );
  assert.ok(
    edges.some((e) => e.fromFile === 'test/lib.test.ts' && e.toFile === 'src/index.ts' && e.toSymbol === 'useLib'),
    'expected extended tsconfig + package export edge test -> src/index.ts::useLib',
  );
  assert.ok(
    edges.some((e) => e.fromFile === 'test/lib.test.ts' && e.toFile === 'src/extra/index.ts' && e.toSymbol === 'runExtra'),
    'expected subpath package export edge test -> src/extra/index.ts::runExtra',
  );
});

test('symbol edges include new, JSX, values passed around and CommonJS, but not same-named members', () => {
  const edges = extractTsSymbolEdges([
    { path: 'src/lib.ts', content: 'export class View {}\nexport function mount() {}\nexport const isServer = true;\nexport const manager = { isServer: () => false };\n' },
    { path: 'src/uses-new.ts', content: "import { View } from './lib';\nexport function a() { return new View(); }\n" },
    { path: 'src/uses-value.ts', content: "import { mount } from './lib';\nexport function b(run: (f: () => void) => void) { run(mount); }\n" },
    { path: 'src/uses-member.ts', content: "import { manager } from './lib';\nexport function c() { return manager.isServer(); }\n" },
    { path: 'src/dep.js', content: 'function helper() {}\nmodule.exports = { helper };\n' },
    { path: 'src/main.cjs', content: "const { helper } = require('./dep');\nfunction d() { helper(); }\n" },
  ]);
  const has = (from, to) => edges.some((e) => e.fromFile === from && e.toSymbol === to);
  assert.ok(has('src/uses-new.ts', 'View'));
  assert.ok(has('src/uses-value.ts', 'mount'));
  assert.ok(has('src/main.cjs', 'helper'));
  assert.ok(!has('src/uses-member.ts', 'isServer'));
});

test('only edited lines count as changed, not the diff context around them', () => {
  const base = 'export function first() {\n  return 1;\n}\nexport function second() {\n  return 2;\n}\n';
  const head = base.replace('return 2', 'return 3');
  const diff = [
    'diff --git a/src/a.ts b/src/a.ts',
    '--- a/src/a.ts',
    '+++ b/src/a.ts',
    '@@ -2,5 +2,5 @@',
    '   return 1;',
    ' }',
    ' export function second() {',
    '-  return 2;',
    '+  return 3;',
    ' }',
  ].join('\n');
  const result = findModifiedSymbolsFromSnapshots(diff, {
    baseFiles: new Map([['src/a.ts', base]]),
    headFiles: new Map([['src/a.ts', head]]),
  });
  assert.deepEqual(result.modifiedSymbols, ['second']);
});

test('computeBlastRiskScore flattens instead of saturating at 100 for 7 files', () => {
  const makeItems = (n) =>
    Array.from({ length: n }, (_, i) => ({
      id: String(i),
      filePath: `src/f${i}.ts`,
      symbolName: `fn${i}`,
      nodeType: 'function',
      hopDepth: 1,
      reason: 'direct_call',
    }));
  const s7 = computeBlastRiskScore(makeItems(7), []);
  const s10 = computeBlastRiskScore(makeItems(10), []);
  const s20 = computeBlastRiskScore(makeItems(20), []);
  const s50 = computeBlastRiskScore(makeItems(50), []);
  assert.ok(s7 < 70, `expected 7 files < 70, got ${s7}`);
  assert.ok(s7 < s10 && s10 < s20 && s20 < s50 && s50 < 100, `expected strictly increasing below 100: ${s7},${s10},${s20},${s50}`);
});

test('type-only edits are extracted by ASTParser and traced by extractTsSymbolEdges', () => {
  const parser = new ASTParser();
  const typeFile = 'export interface User {\n  id: string;\n}\nexport type UserId = string;\n';
  const chunks = parser.parseFile('src/types.ts', typeFile, '.ts');
  const names = chunks.map((c) => c.name);
  assert.ok(names.includes('User'), `expected interface User in ${JSON.stringify(names)}`);
  assert.ok(names.includes('UserId'), `expected type UserId in ${JSON.stringify(names)}`);

  const edges = extractTsSymbolEdges([
    { path: 'src/types.ts', content: typeFile },
    { path: 'src/service.ts', content: "import type { User, UserId } from './types';\nexport function getUser(id: UserId): User { return { id }; }\n" },
    { path: 'src/admin.ts', content: "import type { User } from './types';\nexport interface Admin extends User { role: string; }\n" },
  ]);
  const has = (from, fromSym, toSym) =>
    edges.some((e) => e.fromFile === from && e.fromSymbol === fromSym && e.toSymbol === toSym);
  assert.ok(has('src/service.ts', 'getUser', 'User'), 'expected edge getUser -> User');
  assert.ok(has('src/service.ts', 'getUser', 'UserId'), 'expected edge getUser -> UserId');
  assert.ok(has('src/admin.ts', 'Admin', 'User'), 'expected edge Admin -> User');
});

test('getIndexSkipReason and formatCommentBody surface skipped files and file count', () => {
  assert.match(getIndexSkipReason('vendor/lib.js'), /vendor/);
  assert.match(getIndexSkipReason('public/app.js'), /public/);
  assert.match(getIndexSkipReason('assets/chart.ts'), /assets/);
  assert.match(getIndexSkipReason('src/huge.ts', 'x'.repeat(500_001)), /500 KB/);
  assert.equal(getIndexSkipReason('src/ok.ts', 'export const a = 1;'), null);

  const body = formatCommentBody(
    [],
    [{ id: '1', filePath: 'a.ts', symbolName: 'fn', nodeType: 'function', hopDepth: 1, reason: 'direct_call' }],
    42,
    ['User'],
    ['src/types.ts', 'vendor/lib.js'],
    58,
    [{ path: 'vendor/lib.js', reason: 'excluded folder `vendor/`' }],
  );
  assert.match(body, /Blast Risk Score: \*\*58\/100\*\* \(Moderate\) · \*\*1\*\* affected file\(s\)/);
  assert.match(body, /vendor\/lib\.js/);
  assert.match(body, /Indexing skips/);
});

const { resolveGithubAccess } = require('../dist/package/github/user-access');
const { buildTeamRepoWhere, teamAllows } = require('../dist/app/api-service/middleware/auth');

function accessClients({ installations, repos = {}, userError, personal, appError }) {
  const list = 'listInstallations';
  const listRepos = 'listRepos';
  return {
    appId: '42',
    user: () => ({
      rest: {
        apps: {
          listInstallationsForAuthenticatedUser: list,
          listInstallationReposForAuthenticatedUser: listRepos,
        },
      },
      paginate: async (route, params) => {
        if (userError) throw Object.assign(new Error('denied'), { status: userError });
        return route === list ? installations : (repos[params.installation_id] ?? []);
      },
    }),
    app: () => ({
      rest: {
        apps: {
          getUserInstallation: async () => {
            if (appError) throw Object.assign(new Error('nope'), { status: appError });
            return { data: personal };
          },
        },
      },
    }),
  };
}
const me = { githubUserId: '7', username: 'me', userToken: 'token' };
const orgInstall = { id: 1, app_id: 42, account: { id: 99, login: 'acme' }, created_at: '2026-01-01T00:00:00Z' };

test('resolveGithubAccess finds a teammate\'s org installation and ignores other apps', async () => {
  const access = await resolveGithubAccess(
    me,
    accessClients({
      installations: [orgInstall, { ...orgInstall, id: 2, app_id: 1000 }],
      repos: { 1: [{ owner: { login: 'acme' }, name: 'web', permissions: { push: true, admin: false } }] },
    }),
  );
  assert.equal(access.status, 'installed');
  assert.deepEqual(access.installations.map((i) => i.id), [1]);
  assert.deepEqual(access.installations[0].repos, [
    { owner: 'acme', name: 'web', canPush: true, canAdmin: false },
  ]);
});

test('resolveGithubAccess only reports not_installed when GitHub says so', async () => {
  const status = async (opts, identity = me) =>
    (await resolveGithubAccess(identity, accessClients(opts))).status;
  assert.equal(await status({ installations: [] }), 'not_installed');
  // The sign-in couldn't tell us, so "not on their own account" isn't proof: it may be on an organisation.
  assert.equal(await status({ userError: 403, appError: 404 }), 'unknown');
  assert.equal(await status({ userError: 403, appError: 500 }), 'unknown');
  assert.equal(await status({}, { ...me, userToken: null, username: null }), 'unknown');
  const personal = { id: 5, account: { id: 7 }, created_at: '2026-01-01T00:00:00Z' };
  assert.equal(await status({ userError: 403, personal }), 'installed');
  // A renamed username now owned by someone else must not match.
  assert.equal(await status({ userError: 403, personal: { ...personal, account: { id: 8 } } }), 'unknown');
});

test('resolveGithubAccess says why GitHub could not answer', async () => {
  const problem = async (opts) => (await resolveGithubAccess(me, accessClients(opts))).problem;
  assert.equal(await problem({ installations: [orgInstall] }), undefined);
  assert.equal(await problem({ installations: [{ ...orgInstall, app_id: 1000 }], appError: 404 }), 'app_mismatch');
  assert.equal(await problem({ userError: 401, appError: 404 }), 'signin');
  assert.equal(await problem({ userError: 500, appError: 401 }), 'app_credentials');
  // The sign-in's own answer is the more useful one.
  assert.equal(await problem({ userError: 403, appError: 401 }), 'app_mismatch');
});

test('grantedRepos takes repos the caller can push to, and only asks as the App for their own account', async () => {
  const { grantedRepos } = require('../dist/app/api-service/services/install-sync');
  const inst = { id: 1, account: 'acme', accountId: '99', createdAt: '', repos: [] };
  const all = async () => [{ owner: 'me', name: 'private' }];
  assert.deepEqual(
    await grantedRepos({ ...inst, repos: [{ owner: 'acme', name: 'web', canPush: true, canAdmin: false }, { owner: 'acme', name: 'ro', canPush: false, canAdmin: false }] }, '7', all),
    [{ owner: 'acme', name: 'web' }],
  );
  assert.deepEqual(await grantedRepos(inst, '7', all), []);
  assert.deepEqual(await grantedRepos({ ...inst, accountId: '7' }, '7', all), [{ owner: 'me', name: 'private' }]);
});

test('teammates only reach the repos and actions GitHub grants them', () => {
  const access = {
    status: 'installed',
    installations: [
      {
        id: 1,
        account: 'acme',
        accountId: '99',
        createdAt: '',
        repos: [
          { owner: 'acme', name: 'web', canPush: true, canAdmin: false },
          { owner: 'acme', name: 'docs', canPush: false, canAdmin: false },
        ],
      },
    ],
  };
  assert.deepEqual(buildTeamRepoWhere(access), [
    { installation: { githubInstallationId: 1n }, owner: 'acme', name: { in: ['web', 'docs'] } },
  ]);
  assert.deepEqual(buildTeamRepoWhere(undefined), []);

  const repo = (name, id = 1n) => ({
    owner: 'acme',
    name,
    ownerId: 'someone',
    installation: { githubUserId: '99', githubInstallationId: id },
  });
  assert.equal(teamAllows(access, repo('web'), 'run'), true);
  assert.equal(teamAllows(access, repo('web'), 'delete'), false);
  assert.equal(teamAllows(access, repo('docs'), 'run'), false);
  assert.equal(teamAllows(access, repo('secret'), 'run'), false);
  assert.equal(teamAllows(access, repo('web', 2n), 'run'), false);
  assert.equal(teamAllows(access, { ...repo('web'), installation: null }, 'run'), false);
});

const { groupByAccount, monthsAround } = require('../dist/package/usage/usage');

test('usage is counted per calendar month, also around New Year', () => {
  const iso = (now) => Object.values(monthsAround(new Date(now))).map((d) => d.toISOString().slice(0, 10));
  assert.deepEqual(iso('2026-12-30T23:59:00Z'), ['2026-11-01', '2026-12-01', '2027-01-01']);
  assert.deepEqual(iso('2027-01-01T00:00:00Z'), ['2026-12-01', '2027-01-01', '2027-02-01']);
});

test('usage adds up per GitHub account and never names repositories the viewer cannot open', () => {
  const repo = (id, owner, installedBy) => ({ id, owner, name: `repo-${id}`, installedBy });
  const used = (storageBytes, pullRequests) => ({ storageBytes, pullRequests, pullRequestsLastMonth: 1 });
  const accounts = groupByAccount(
    [repo('1', 'Acme', 'Acme'), repo('2', 'acme', 'acme'), repo('3', 'acme', 'acme'), repo('4', 'asha', 'asha'), repo('5', 'facebook', null)],
    new Map([['1', used(10, 2)], ['2', used(30, 1)], ['3', used(5, 4)], ['4', used(7, 0)]]),
    new Set(['1', '2', '4', '5']),
    'Asha',
    ['acme', 'empty-org'],
  );
  // The viewer comes first, and what they added by address counts for them, not for its owner.
  assert.deepEqual(accounts.map((a) => [a.account, a.repositories, a.storageBytes, a.pullRequests]), [
    ['asha', 2, 7, 0],
    ['acme', 3, 45, 7],
    ['empty-org', 0, 0, 0],
  ]);
  const acme = accounts[1];
  assert.deepEqual(acme.repos.map((r) => r.id), ['2', '1']);
  assert.deepEqual(acme.hidden, { repositories: 1, storageBytes: 5, pullRequests: 4 });
  assert.equal(JSON.stringify(accounts).includes('repo-3'), false);
  assert.equal(acme.pullRequestsLastMonth, 3);
});

test('limit messages say what is used, what helps and when it starts again', () => {
  const { checkProblem, repositoryProblem, estimateBytes } = require('../dist/package/usage/enforce');
  const { FREE, PRO, formatBytes, isExempt } = require('../dist/package/usage/limits');
  const { formatUncheckedComment } = require('../dist/app/worker-service/workers/review.worker');
  const { current, next } = monthsAround(new Date('2026-12-30T10:00:00Z'));
  const reason = checkProblem('acme', FREE, current, next);
  assert.equal(reason, 'acme has used its 50 free checks for December. They start again on 1 January.');
  const comment = formatUncheckedComment(7, reason);
  assert.equal(comment.startsWith('<!-- cortex-limit:pr-7 -->'), true);
  // A review's own comment must never be mistaken for this note.
  assert.equal(comment.includes('cortex-review'), false);
  assert.equal(repositoryProblem('acme', 3, 0, FREE), 'acme already has 3 repositories, and the Free plan includes 3. Remove one to add another.');
  assert.match(repositoryProblem('acme', 1, 2, FREE), /can add 2 more/);
  assert.equal(formatBytes(1_240_000), '1.2 MB');
  assert.equal(formatBytes(2_500_000_000), '2.5 GB');
  assert.equal(estimateBytes([], []), 0);
  // Off unless FREE_LIMITS=on, so nobody running their own server is limited by surprise.
  assert.equal(isExempt('acme'), true);
  assert.match(checkProblem('acme', PRO, current, next), /^acme has used its 500 checks for December/);
});

test('only genuine payments and paid time count as Pro', () => {
  const { createHmac } = require('node:crypto');
  const { isGenuinePayment, isGenuineWebhook } = require('../dist/package/billing/razorpay');
  const { isEntitled, isConfirming } = require('../dist/package/billing/subscriptions');
  // Without a secret set, nothing may pass, not even something signed with an empty one.
  const empty = createHmac('sha256', '').update('pay_1|sub_1').digest('hex');
  assert.equal(isGenuinePayment('pay_1', 'sub_1', empty), false);
  assert.equal(isGenuineWebhook(Buffer.from('{}'), createHmac('sha256', '').update('{}').digest('hex')), false);

  const now = Date.parse('2027-02-10T00:00:00Z');
  const sub = (status, paidUntil, confirmedAt = null, cancelling = false) => ({
    status, cancelling, paidUntil: paidUntil && new Date(paidUntil), confirmedAt: confirmedAt && new Date(confirmedAt),
  });
  assert.equal(isEntitled(sub('active', '2027-03-01'), now), true);
  assert.equal(isEntitled(sub('active', null), now), false);
  // A failed payment gets a week, whatever Razorpay calls it meanwhile.
  assert.equal(isEntitled(sub('pending', '2027-02-08'), now), true);
  assert.equal(isEntitled(sub('halted', '2027-02-04'), now), true);
  assert.equal(isEntitled(sub('halted', '2027-02-02'), now), false);
  for (const status of ['created', 'authenticated', 'cancelled', 'completed', 'expired', 'paused']) {
    assert.equal(isEntitled(sub(status, '2027-03-01'), now), false, status);
  }
  // Cancelled by the payer: Pro until the paid period ends, and not a day longer.
  assert.equal(isEntitled(sub('cancelled', '2027-03-01', null, true), now), true);
  assert.equal(isEntitled(sub('cancelled', '2027-02-09', null, true), now), false);
  assert.equal(isConfirming(sub('created', null, '2027-02-09T12:00:00Z'), now), true);
  assert.equal(isConfirming(sub('created', null, '2027-02-08T12:00:00Z'), now), false);
  assert.equal(isConfirming(sub('created', null), now), false);
});

const { seal, unseal, safeNextPath, readCookie } = require('../dist/package/auth/session');
const { hasRetiredOwner } = require('../dist/app/api-service/middleware/auth');

test('session cookies reject tampering, expiry, other secrets and the wrong kind', () => {
  const value = seal('session', 'secret', { githubUserId: '7' }, 60_000);
  assert.deepEqual(unseal('session', 'secret', value), { githubUserId: '7' });
  assert.equal(unseal('session', 'other', value), null);
  assert.equal(unseal('login', 'secret', value), null);
  assert.equal(unseal('session', 'secret', seal('session', 'secret', {}, -1)), null);
  const bytes = Buffer.from(value, 'base64url');
  bytes[bytes.length - 1] ^= 1;
  assert.equal(unseal('session', 'secret', bytes.toString('base64url')), null);
  for (const junk of [undefined, '', 'abc', '%%%']) assert.equal(unseal('session', 'secret', junk), null);
  assert.equal(readCookie('a=1; cortex_session=x=y; b=2', 'cortex_session'), 'x=y');
});

test('safeNextPath never leaves the site', () => {
  const at = (raw) => safeNextPath(raw, 'https://cortex.test');
  assert.equal(at('/setup?installation_id=5'), '/setup?installation_id=5');
  for (const bad of [undefined, '', 'https://evil.test/x', '//evil.test', '/\\evil.test', '/\t/evil.test', '/login?x', '/api/auth/login', 'javascript:alert(1)']) {
    assert.equal(at(bad), '/setup', String(bad));
  }
});

test('only installation-free repos from the old sign-in provider can be claimed', () => {
  assert.equal(hasRetiredOwner({ ownerId: 'user_abc', installationId: null }), true);
  assert.equal(hasRetiredOwner({ ownerId: 'user_abc', installationId: 'i' }), false);
  assert.equal(hasRetiredOwner({ ownerId: 'github:7', installationId: null }), false);
  assert.equal(hasRetiredOwner({ ownerId: null, installationId: null }), false);
});

test('reviews saved before AI was removed are never reused', () => {
  assert.deepEqual(REUSABLE_REVIEW, { status: 'completed', aiFree: true });
});

test('toPullSummary reads the state GitHub splits across three fields', () => {
  const { toPullSummary } = require('../dist/app/api-service/controllers/pulls.controller');
  const pull = { number: 3, title: 'Fix', state: 'open', draft: false, merged_at: null, updated_at: 'now', user: null, head: { sha: 'abc' } };
  const stateOf = (extra) => toPullSummary('r', { ...pull, ...extra }).state;
  assert.equal(stateOf({}), 'open');
  assert.equal(stateOf({ draft: true }), 'draft');
  assert.equal(stateOf({ state: 'closed' }), 'closed');
  assert.equal(stateOf({ state: 'closed', merged_at: 'then' }), 'merged');
  assert.equal(toPullSummary('r', pull).author, null);
});

test('installReturnPath only handles returns from an installation, and keeps nothing else', () => {
  const { installReturnPath } = require('../dist/app/api-service/controllers/auth.controller');
  assert.equal(installReturnPath({ code: 'c', installation_id: '9', setup_action: 'install' }), '/setup?installation_id=9&setup_action=install');
  assert.equal(installReturnPath({ code: 'c', setup_action: 'request' }), '/setup?setup_action=request');
  assert.equal(installReturnPath({ code: 'c', state: 's', installation_id: '9' }), null);
  assert.equal(installReturnPath({ code: 'c' }), null);
  assert.equal(installReturnPath({ installation_id: '//evil.test', setup_action: 'x' }), null);
});

test('normalizePem repairs keys mangled by hosting dashboards and leaves the rest unreadable', () => {
  const crypto = require('node:crypto');
  const { normalizePem, isReadablePrivateKey } = require('../dist/package/config/pem');
  const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  for (const type of ['pkcs1', 'pkcs8']) {
    const key = privateKey.export({ type, format: 'pem' }).trim();
    const same = (raw, label) => assert.equal(normalizePem(raw), key, `${type} ${label}`);
    same(key, 'as is');
    same(key.replace(/\n/g, '\\n'), 'escaped');
    same(`"${key.replace(/\n/g, '\\n')}"`, 'quoted');
    same(key.replace(/\n/g, '\r\n'), 'crlf');
    same(key.replace(/\n/g, ' '), 'spaces');
    same(key.replace(/\n/g, ''), 'one line');
    same(key.replace(/\n/g, '\n    '), 'indented');
    same(Buffer.from(key).toString('base64'), 'base64');
    assert.equal(isReadablePrivateKey(normalizePem(key)), true);
    assert.equal(isReadablePrivateKey(normalizePem(key.slice(0, 300))), false);
  }
  for (const raw of ['SHA256:abc=', 'Iv1.abc', '']) assert.equal(isReadablePrivateKey(normalizePem(raw)), false);
});

const { astParser: nativeParser } = require('../dist/package/ast/parser');
const { createImportResolver } = require('../dist/package/ast/importResolver');
const { isTestFile } = require('../dist/package/ast/languages');
const { normalizePath: moduleKey } = require('../dist/package/ast/imports');
const { findChangedNativeSymbols, traceNativeImpact } = require('../dist/package/ast/nativeImpact');

/** Reads files the way indexing does and returns the rows matching works from. */
function buildNativeGraph(files) {
  const parsed = Object.entries(files).map(([filePath, content]) => ({
    filePath,
    chunks: nativeParser.parseFile(filePath, content, filePath.slice(filePath.lastIndexOf('.'))),
  }));
  const resolver = createImportResolver(
    Object.keys(files),
    new Map(
      parsed.filter((f) => f.filePath.endsWith('__init__.py')).map((f) => [moduleKey(f.filePath), f.chunks[0].imports]),
    ),
  );
  let id = 0;
  return parsed.flatMap(({ filePath, chunks }) => {
    const resolvedImports = resolver.resolve(chunks[0].imports, filePath);
    return chunks.map((c) => ({ ...c, id: String(id++), filePath, symbolName: c.name, nodeType: c.type, resolvedImports }));
  });
}
const impactOf = (graph, file, names) =>
  traceNativeImpact(graph, [file], () => names)
    .map((i) => `${i.hop}:${i.chunk.filePath}:${i.kind === 'import' ? '(import)' : i.chunk.symbolName}`)
    .sort();

test('Python imports link to files: relative, absolute, src layout, re-exports and the standard library', () => {
  const resolver = createImportResolver(
    ['src/shop/__init__.py', 'src/shop/cart.py', 'src/shop/tax/__init__.py', 'src/shop/tax/rates.py', 'src/shop/json.py', 'tests/test_cart.py'],
    new Map([['src/shop/__init__', ['.cart', '.cart.Cart']]]),
  );
  assert.deepEqual(resolver.resolve(['.tax.rates'], 'src/shop/cart.py'), ['src/shop/tax/rates']);
  assert.deepEqual(resolver.resolve(['..cart.Cart'], 'src/shop/tax/rates.py'), ['src/shop/cart']);
  assert.deepEqual(resolver.resolve(['shop.cart'], 'tests/test_cart.py'), ['src/shop/cart']);
  assert.deepEqual(resolver.resolve(['shop.Cart'], 'tests/test_cart.py'), ['src/shop/__init__', 'src/shop/cart']);
  assert.deepEqual(resolver.resolve(['json', 'os.path', 'requests'], 'src/shop/cart.py'), []);
});

test('C++ includes link to headers, and a header shares its source file key', () => {
  const resolver = createImportResolver(['src/db/store.cc', 'src/db/store.h', 'include/kv/api.h', 'a/util.h', 'b/util.h', 'b/x/main.cc']);
  assert.deepEqual(resolver.resolve(['"store.h"', '<vector>'], 'src/db/main.cc'), ['src/db/store']);
  assert.deepEqual(resolver.resolve(['"kv/api.h"', '<kv/api.h>'], 'src/db/store.cc'), ['include/kv/api']);
  assert.deepEqual(resolver.resolve(['"../db/store.h"'], 'src/app/main.cc'), ['src/db/store']);
  assert.deepEqual(resolver.resolve(['"util.h"'], 'b/x/main.cc'), ['b/util']);
});

test('the parser reads C++ methods, headers, prototypes and classes behind export macros', () => {
  const kinds = (file, code) =>
    nativeParser.parseFile(file, code, file.slice(file.lastIndexOf('.'))).filter((c) => c.type !== 'module').map((c) => `${c.type} ${c.name}`).sort();
  assert.deepEqual(
    kinds('db.h', 'class KV_EXPORT DB : public Base {\n public:\n  DB();\n  virtual int Get(int k) = 0;\n  int size() const { return n_; }\n  int n_;\n};\nKV_API int Open(int a);\n'),
    ['class DB', 'declaration DB', 'declaration Get', 'declaration Open', 'field n_', 'method size'],
  );
  assert.deepEqual(
    kinds('db.cc', 'namespace kv {\nStatus DB::Get(int k) { return 1; }\nDB::~DB() {}\nconst char* Name() { return ""; }\ntemplate <class T> T Max(T a) { return a; }\nstruct P { int x; };\n}\nTEST(DBTest, Reads) { Open(1); }\n'),
    ['class P', 'field x', 'function DBTest.Reads', 'function Max', 'function Name', 'method Get', 'method ~DB'],
  );
});

test('Python impact follows imports, not just names, and ignores other languages', () => {
  const graph = buildNativeGraph({
    'app/__init__.py': '',
    'app/billing.py': 'RATE = 2\n\ndef charge(x):\n    return x * RATE\n',
    'app/other.py': 'def charge(x):\n    return x\n\ndef local():\n    return charge(1)\n',
    'app/orders.py': 'from .billing import charge\n\ndef place():\n    return charge(3)\n',
    'app/views.py': 'from app import orders\n\n@orders.place\ndef view(charge):\n    return charge\n',
    'app/table.py': 'from app.billing import charge\nHANDLERS = [charge]\n',
    'native/charge.cpp': 'int run() { return charge(1); }\n',
  });
  assert.deepEqual(impactOf(graph, 'app/billing.py', ['charge']), [
    '1:app/orders.py:place',
    '1:app/table.py:(import)',
    '2:app/views.py:view',
  ]);
  assert.deepEqual(impactOf(graph, 'app/billing.py', ['RATE']), ['1:app/orders.py:(import)', '1:app/table.py:(import)']);
  // Changed top-level code reaches everything that imports the file.
  assert.deepEqual(impactOf(graph, 'app/billing.py', ['<module>']), ['1:app/orders.py:(import)', '1:app/table.py:(import)']);
});

test('C++ impact finds callers that only see the interface header', () => {
  const graph = buildNativeGraph({
    'include/kv/db.h': 'class KV_EXPORT DB {\n public:\n  virtual int Get(int k) = 0;\n};\n',
    'db/impl.h': '#include "kv/db.h"\nclass Impl : public DB {\n  int Get(int k) override;\n};\n',
    'db/impl.cc': '#include "db/impl.h"\nint Impl::Get(int k) {\n  return k;\n}\n',
    'tools/dump.cc': '#include "kv/db.h"\nvoid Dump(DB* db) {\n  db->Get(1);\n}\n',
    'misc/cache.cc': 'void Warm(Cache* c) {\n  c->Get(1);\n}\n',
  });
  assert.deepEqual(impactOf(graph, 'db/impl.cc', ['Get']), ['1:tools/dump.cc:Dump']);
});

test('graphs stored before imports were linked still match by name', () => {
  const row = (id, filePath, symbolName, calls) => ({ id, filePath, symbolName, nodeType: 'function', startLine: 1, imports: [], resolvedImports: [], calls });
  assert.deepEqual(impactOf([row('1', 'a.py', 'run', []), row('2', 'b.py', 'go', ['run']), row('3', 'c.cc', 'x', ['run'])], 'a.py', ['run']), ['1:b.py:go']);
});

test('changed Python and C++ lines map to the right names', () => {
  const changedAt = (file, code, ...lines) =>
    findChangedNativeSymbols(file, code, nativeParser.parseFile(file, code, file.slice(file.lastIndexOf('.'))), lines.map((l) => ({ startLine: l, endLine: l }))).sort();
  const py = ['"""Docs', 'more', '"""', 'import os', 'LIMIT = 3', '', 'class A(B):', '    kind = 1', '    def __init__(self):', '        self.x = 1', '    def go(self):', '        return 2'].join('\n');
  assert.deepEqual(changedAt('a.py', py, 1, 2, 4, 6), []);
  assert.deepEqual(changedAt('a.py', py, 5), ['LIMIT']);
  assert.deepEqual(changedAt('a.py', py, 12), ['A.go']);
  assert.deepEqual(changedAt('a.py', py, 10), ['A', 'A.__init__']);
  assert.deepEqual(changedAt('a.py', py, 8), ['A', 'A.kind']);
  assert.deepEqual(changedAt('pkg/__init__.py', 'from .a import A\n', 1), ['<module>']);
  const h = ['#include <x>', '/* note', ' about */', '#define MAX 4', 'int Open(int a);', 'class A {', '  int Get();', '};'].join('\n');
  assert.deepEqual(changedAt('a.h', h, 1, 2, 3), []);
  assert.deepEqual(changedAt('a.h', h, 4), ['MAX']);
  assert.deepEqual(changedAt('a.h', h, 5), ['Open']);
  assert.deepEqual(changedAt('a.h', h, 7), ['A::Get']);
  assert.deepEqual(changedAt('a.cc', 'int DB::Impl::Get() {\n  return 1;\n}\n', 2), ['DB::Impl::Get']);
  assert.deepEqual(changedAt('b.h', '#ifndef B_H\n#define B_H\nenum Color {\n  kRed,\n};\n#endif\n', 2), ['<module>']);
  assert.deepEqual(changedAt('b.h', 'enum Color {\n  kRed,\n};\n', 2), ['Color', 'Color::kRed']);
});

test('architecture rules apply to Python and C++ imports', () => {
  const rules = { rules: [{ from: 'src/web', disallowImport: 'src/billing' }] };
  const check = (filePath, content) =>
    evaluateArchitectureRules(
      rules,
      findModifiedSymbolsFromSnapshots(`diff --git a/${filePath} b/${filePath}\n--- a/${filePath}\n+++ b/${filePath}\n@@ -0,0 +1 @@\n+x\n`, {
        headFiles: new Map([[filePath, content]]),
      }).headRuleChunks,
    ).length;
  assert.equal(check('src/web/a.py', 'from src.billing import api\n'), 1);
  assert.equal(check('src/web/a.py', 'from ..billing import api\n'), 1);
  assert.equal(check('src/web/a.py', 'from src.orders import api\n'), 0);
  assert.equal(check('src/web/a.cc', '#include "src/billing/api.h"\nint x;\n'), 1);
});

test('test files are recognised in every language', () => {
  for (const f of ['tests/a.py', 'pkg/test_cart.py', 'pkg/cart_test.py', 'conftest.py', 'db/store_test.cc', 'db/store_unittest.cc', 'src/a.test.ts', 'src/__tests__/a.ts']) assert.equal(isTestFile(f), true, f);
  for (const f of ['src/latest.py', 'src/contest.cc', 'src/testing_tools.ts', 'app/attest.cpp']) assert.equal(isTestFile(f), false, f);
});

const { engineFor } = require('../dist/package/ast/edgeEngines');
const { extractPythonEdges } = require('../dist/package/ast/pyEdges');
const { STUB_SEARCH } = require('../dist/package/ast/pyright');

async function edgesOf(extract, files) {
  const sources = Object.entries(files).map(([path, content]) => ({ path, content }));
  const resolver = createImportResolver(Object.keys(files));
  const parsed = sources.map(({ path, content }) => {
    const chunks = nativeParser.parseFile(path, content, path.slice(path.lastIndexOf('.')));
    return { path, chunks, resolvedImports: resolver.resolve(chunks[0].imports, path) };
  });
  const edges = await extract(sources, parsed);
  return (toFile, toSymbol) =>
    edges.filter((e) => e.toFile === toFile && e.toSymbol === toSymbol).map((e) => `${e.kind} ${e.fromFile}:${e.fromSymbol}`).sort();
}

const pythonEdges = (files) => edgesOf(extractPythonEdges, files);

test('Pyright tells apart methods that share a name, and follows types, re-exports and constants', async () => {
  const users = await pythonEdges({
    'shop/__init__.py': 'from .cart import Cart as Cart\n',
    'shop/cart.py': 'LIMIT = 3\n\nclass Cart:\n    size: int = 0\n\n    @property\n    def total(self) -> int:\n        return LIMIT\n\n    def save(self) -> None: ...\n',
    'shop/log.py': 'class Log:\n    def save(self) -> None: ...\n',
    'shop/api.py': [
      'import shop',
      'from shop import cart as c',
      'from shop.log import Log',
      '# caf\u00e9 \ud83d\ude80',
      'def checkout():',
      '    basket = shop.Cart()',
      '    print("\ud83d\ude80", basket.total); basket.save()',
      '    return c.LIMIT + basket.size',
      'def audit(log: Log):',
      '    log.save()',
      'def outer(total):',
      '    def inner():',
      '        return Log().save()',
      '    return inner, total',
    ].join('\n'),
  });
  assert.deepEqual(users('shop/cart.py', 'Cart.save'), ['call shop/api.py:checkout']);
  assert.deepEqual(users('shop/log.py', 'Log.save'), ['call shop/api.py:audit', 'call shop/api.py:outer']);
  assert.deepEqual(users('shop/cart.py', 'Cart.total'), ['call shop/api.py:checkout']);
  assert.deepEqual(users('shop/cart.py', 'Cart.size'), ['call shop/api.py:checkout']);
  assert.deepEqual(users('shop/cart.py', 'LIMIT'), ['call shop/api.py:checkout', 'call shop/cart.py:Cart.total']);
  assert.deepEqual(users('shop/cart.py', 'Cart'), ['call shop/api.py:checkout', 'import shop/__init__.py:<module>']);
});

test('what Python decides while running is marked as possible: overrides and unknown types', async () => {
  const users = await pythonEdges({
    'zoo/animal.py': 'class Animal:\n    def speak(self): ...\n',
    'zoo/dog.py': 'from zoo.animal import Animal\n\nclass Dog(Animal):\n    def speak(self): ...\n    def fetch_ball(self): ...\n',
    'zoo/show.py': 'from zoo.animal import Animal\nfrom zoo import dog\n\ndef perform(a: Animal):\n    a.speak()\n\ndef play(pet):\n    pet.fetch_ball()\n',
    'other/tool.py': 'def go(thing):\n    thing.fetch_ball()\n',
    'zoo/shape.py': 'from abc import ABC, abstractmethod\n\nclass Shape(ABC):\n    @abstractmethod\n    def area(self): ...\n',
    'zoo/square.py': 'from zoo.shape import Shape\n\nclass Square(Shape):\n    def area(self):\n        return 1\n',
  });
  assert.deepEqual(users('zoo/shape.py', 'Shape.area'), ['implements zoo/square.py:Square.area']);
  assert.deepEqual(users('zoo/animal.py', 'Animal.speak'), ['call zoo/show.py:perform']);
  assert.deepEqual(users('zoo/dog.py', 'Dog.speak'), ['maybe zoo/show.py:perform']);
  assert.deepEqual(users('zoo/dog.py', 'Dog.fetch_ball'), ['maybe zoo/show.py:play']);
});

test('pytest fixtures link tests to the nearest conftest.py', async () => {
  const fixture = 'import pytest\n\n@pytest.fixture\ndef client():\n    return 1\n';
  const users = await pythonEdges({
    'tests/conftest.py': fixture,
    'tests/api/conftest.py': fixture,
    'tests/test_a.py': 'def test_a(client):\n    assert client\n',
    'tests/api/test_b.py': 'def test_b(client):\n    assert client\n',
    'app/main.py': 'def run(client):\n    return client\n',
  });
  assert.deepEqual(users('tests/conftest.py', 'client'), ['call tests/test_a.py:test_a']);
  assert.deepEqual(users('tests/api/conftest.py', 'client'), ['call tests/api/test_b.py:test_b']);
});

test('Pyright never writes outside its folder and still contains the check that is switched off', async () => {
  await assert.rejects(pythonEdges({ '../../evil.py': 'def f(): ...\n' }), /Unsafe path/);
  const internal = require('node:fs').readFileSync(require.resolve('pyright/dist/pyright-internal.js'), 'utf8');
  assert.equal(internal.split(STUB_SEARCH).length, 2);
});

const { extractCppEdges } = require('../dist/package/ast/cppEdges');
const { ensureClangd } = require('../dist/package/ast/clangd');

/** clangd is downloaded on first use. Offline that is no reason to fail, except in CI. */
const cppTest = (name, run) =>
  test(name, async (t) => {
    try {
      await ensureClangd();
    } catch (error) {
      if (process.env.CI) throw error;
      return t.skip(`clangd isn't available: ${error.message}`);
    }
    await run((files) => edgesOf(extractCppEdges, files));
  });

cppTest('clangd follows types through the standard library, headers and test macros', async (cppEdges) => {
  const users = await cppEdges({
    'include/shop/item.h': [
      '#pragma once', '#include <string>', '#define SHOP_LIMIT 3', 'namespace shop {', 'enum class Kind { kSmall, kLarge };',
      'class Item {', ' public:', '  explicit Item(std::string name);', '  void Save();', '  Kind kind = Kind::kSmall;', '};', 'int Count();', '}',
    ].join('\n'),
    'src/item.cc': '#include "shop/item.h"\nnamespace shop {\nItem::Item(std::string name) {}\nvoid Item::Save() {}\nint Count() { return SHOP_LIMIT; }\n}\n',
    'src/log.h': 'struct Log {\n  void Save() {}\n};\n',
    'src/cart.cc': [
      '#include <map>', '#include <memory>', '#include <vector>', '#include "shop/item.h"', '#include "log.h"',
      'void SaveAll(std::vector<std::unique_ptr<shop::Item>>& items) {', '  for (auto& item : items) item->Save();', '}',
      'void SaveOne(std::map<int, shop::Item>& m, Log log) {', '  auto it = m.find(1);', '  if (it != m.end()) it->second.Save();', '}',
      'void Write(Log& log) {', '  log.Save();', '}',
      'shop::Item Make() {', '  shop::Item item("a");', '  return item;', '}',
      'const char* Peek(const shop::Item* item) {', '  return "";', '}',
    ].join('\n'),
    'src/cart_test.cc': '#include "gtest/gtest.h"\n#include "shop/item.h"\nTEST(CartTest, Counts) {\n  EXPECT_EQ(shop::Count(), SHOP_LIMIT) << "no";\n}\n',
  });
  // Edges point at the definition; reviews treat a header and its source file as one.
  assert.deepEqual(users('src/item.cc', 'Item::Save'), ['call src/cart.cc:SaveAll', 'call src/cart.cc:SaveOne']);
  assert.deepEqual(users('src/log.h', 'Log::Save'), ['call src/cart.cc:Write']);
  assert.deepEqual(users('src/item.cc', 'Count'), ['call src/cart_test.cc:CartTest.Counts']);
  assert.deepEqual(users('include/shop/item.h', 'SHOP_LIMIT'), ['call src/cart_test.cc:CartTest.Counts', 'call src/item.cc:Count']);
  // Only what creates an Item depends on its constructor.
  assert.deepEqual(users('src/item.cc', 'Item::Item'), ['call src/cart.cc:Make']);
});

cppTest('overriding methods and code clangd cannot see are marked as possible', async (cppEdges) => {
  const users = await cppEdges({
    'db.h': '#pragma once\nclass DB {\n public:\n  virtual int Get(int k) = 0;\n};\n',
    'impl.h': '#pragma once\n#include "db.h"\nclass Impl : public DB {\n public:\n  int Get(int k) override;\n};\n',
    'impl.cc': '#include "impl.h"\nint Impl::Get(int k) { return k; }\n',
    'dump.cc': '#include "db.h"\nint Dump(DB* db) { return db->Get(1); }\n',
    'win.cc': '#include "impl.h"\n#ifdef _WIN32\nint Win(Impl* impl) { return impl->Get(1); }\n#endif\nint Lost(Unknown* u) { return u->Get(1); }\n',
    'other.cc': 'int Other(Unknown* u) { return u->Get(1); }\n',
  });
  assert.deepEqual(users('db.h', 'DB::Get'), ['call dump.cc:Dump', 'implements impl.h:Impl::Get', 'maybe win.cc:Lost', 'maybe win.cc:Win']);
  assert.deepEqual(users('impl.cc', 'Impl::Get'), ['maybe dump.cc:Dump', 'maybe win.cc:Lost', 'maybe win.cc:Win']);
});

cppTest('plain C is read as C', async (cppEdges) => {
  const users = await cppEdges({
    'list.h': 'typedef struct list { int class; } list;\nlist *list_new(void);\n',
    'list.c': '#include <stdlib.h>\n#include "list.h"\nlist *list_new(void) {\n  list *new = malloc(sizeof(*new));\n  return new;\n}\n',
    'main.c': '#include "list.h"\nint main(void) {\n  list *l = list_new();\n  return l->class;\n}\n',
  });
  assert.deepEqual(users('list.c', 'list_new'), ['call main.c:main']);
});
