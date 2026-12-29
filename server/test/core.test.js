const test = require('node:test');
const assert = require('node:assert/strict');

const { resolveImportSpecifier, buildTargetKeys, resolveImportsForFile } = require('../dist/package/ast/imports');
const { parseDiffBaseAndHeadHunks, parseDiffHunks, pruneDiffText, isNonLogicFile, getIndexSkipReason } = require('../dist/package/ast/diff');
const { buildChatPrompt } = require('../dist/package/ai/chat');
const { buildReviewPrompt, capDiffForReview, selectReviewTier, parseReviewIssuesJson } = require('../dist/package/ai/review');
const {
  parseRetryAfterMs,
  isProviderOnCooldown,
  tripProviderCooldown,
  resetProviderCooldowns,
  estimatePromptTokens,
} = require('../dist/package/ai/router');
const {
  cacheGetJson,
  cacheSetJson,
  cacheIncrByWithTtl,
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
  BASIC_LANG_FILE_REGEX,
  partitionModifiedFiles,
  buildBlastFallbackPlan,
  dedupeBasicBlastResults,
} = require('../dist/app/worker-service/services/blastRadius.service');
const {
  buildBlastMermaid,
  findModifiedSymbolsFromSnapshots,
  isReusableCachedReview,
  formatCommentBody,
} = require('../dist/app/worker-service/services/review.service');
const { buildDynamicPrompts } = require('../dist/app/api-service/controllers/suggestions.controller');
const { normalizePush } = require('../dist/app/webhook-service/normalizers');
const { ASTParser } = require('../dist/package/ast/parser');
const {
  extractTsSymbolEdges,
  extractTsSymbolEdgesAsync,
  getEdgeResolutionTier,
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
      filePath: 'app/api-service/controllers/chat.controller.ts',
      startLine: 5,
      imports: ['../../worker-service/services/rag.service'],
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

  assert.equal(getEdgeResolutionTier('client/app/page.tsx'), 'ts-morph');
  assert.equal(getEdgeResolutionTier('scripts/tool.py'), 'basic');
  assert.equal(getEdgeResolutionTier('native/calc.cpp'), 'basic');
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

test('buildDynamicPrompts synthesizes repo-specific prompts without LLM', () => {
  const { prompts, topSymbols } = buildDynamicPrompts([
    {
      symbolName: 'handleWebhook',
      nodeType: 'function',
      filePath: 'src/routes/webhook.ts',
      calls: ['verifySig', 'enqueueJob', 'logEvent'],
      imports: ['./queue'],
    },
    {
      symbolName: 'AuthGuard',
      nodeType: 'class',
      filePath: 'src/middleware/auth.ts',
      calls: ['verifyJwt'],
      imports: [],
    },
  ]);

  assert.equal(topSymbols[0].name, 'handleWebhook');
  assert.equal(topSymbols[0].depCount, 4);
  assert.ok(prompts.some((p) => p.text.includes('handleWebhook')));
  assert.ok(prompts.some((p) => p.text.includes('src/routes/webhook.ts')));
  assert.ok(prompts.some((p) => p.text.includes('AuthGuard')));
});

test('pruneDiffText drops lockfiles/assets and isNonLogicFile classifies docs/configs', () => {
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
  assert.equal(isNonLogicFile('README.md'), true);
  assert.equal(isNonLogicFile('src/auth.ts'), false);
});

test('buildChatPrompt separates static system prefix from dynamic user question', () => {
  const payload = buildChatPrompt('Where is auth?', 'File: src/auth.ts');
  assert.equal(typeof payload.system, 'string');
  assert.ok(payload.system.includes('File: src/auth.ts'));
  assert.equal(payload.user, 'Where is auth?');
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

test('buildBlastFallbackPlan prevents non-code files from triggering bare-name fallback', () => {
  const tsAndDocs = buildBlastFallbackPlan(['src/a.ts', 'README.md'], true);
  assert.equal(tsAndDocs.shouldRunTsMorph, true);
  assert.equal(tsAndDocs.shouldRunBasicFallback, false);
  assert.deepEqual(tsAndDocs.fallbackFiles, []);

  const docsOnly = buildBlastFallbackPlan(['README.md', 'docs/guide.md'], false);
  assert.equal(docsOnly.shouldRunTsMorph, false);
  assert.equal(docsOnly.shouldRunBasicFallback, false);

  const mixed = buildBlastFallbackPlan(['src/a.ts', 'scripts/job.py', 'README.md'], true);
  assert.equal(mixed.shouldRunTsMorph, true);
  assert.equal(mixed.shouldRunBasicFallback, true);
  assert.deepEqual(mixed.fallbackFiles, ['scripts/job.py']);
  assert.equal(mixed.restrictFallbackToBasicLangs, true);

  const basicRe = new RegExp(BASIC_LANG_FILE_REGEX, 'i');
  assert.equal(basicRe.test('a.py'), true);
  assert.equal(basicRe.test('b.cpp'), true);
  assert.equal(basicRe.test('c.hpp'), true);
  assert.equal(basicRe.test('a.ts'), false);
  assert.equal(basicRe.test('b.tsx'), false);
  assert.equal(basicRe.test('README.md'), false);
});

test('isReusableCachedReview excludes llmSkipped reviews and formatCommentBody notes retry', () => {
  assert.equal(isReusableCachedReview({ status: 'completed', llmSkipped: false }), true);
  assert.equal(isReusableCachedReview({ status: 'completed', llmSkipped: true }), false);
  assert.equal(isReusableCachedReview({ status: 'failed', llmSkipped: false }), false);

  const skippedComment = formatCommentBody([], [], 41, [], ['a.ts'], 10, true);
  assert.ok(skippedComment.includes('AI summary was skipped'));

  const okComment = formatCommentBody([], [], 41, [], ['a.ts'], 10, false);
  assert.equal(okComment.includes('AI summary was skipped'), false);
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

test('capDiffForReview preserves short diffs and truncates oversized diffs with marker', () => {
  const short = 'diff --git a/a.ts b/a.ts\n+const x = 1;';
  assert.equal(capDiffForReview(short, 100), short);

  const long = Array.from({ length: 40 }, (_, i) => `+line ${i} ${'x'.repeat(20)}`).join('\n');
  const capped = capDiffForReview(long, 200);
  assert.ok(capped.includes('[... diff truncated to 200 chars for token budget ...]'));
  assert.ok(capped.length < long.length);
});

test('selectReviewTier routes small low-risk PRs to medium and high-impact PRs to deep', () => {
  assert.equal(selectReviewTier(0, 0, 500), 'medium');
  assert.equal(selectReviewTier(2, 0, 5_999), 'medium');
  assert.equal(selectReviewTier(3, 0, 100), 'deep');
  assert.equal(selectReviewTier(0, 1, 100), 'deep');
  assert.equal(selectReviewTier(0, 0, 6_000), 'deep');
});

test('buildReviewPrompt keeps system strictly static for prefix caching and sets maxTokens', () => {
  const p1 = buildReviewPrompt({
    diffText: '+const a = 1;',
    blastRadiusSummary: 'Caller A',
    repositoryContext: 'Context A',
    tier: 'medium',
  });
  const p2 = buildReviewPrompt({
    diffText: '+const b = 2;',
    blastRadiusSummary: 'Caller B',
    repositoryContext: 'Context B',
    tier: 'deep',
  });

  assert.equal(p1.system, p2.system);
  assert.equal(p1.maxTokens, 2000);
  assert.equal(p1.reasoningEffort, 'low');
  assert.equal(p1.tier, 'medium');
  assert.equal(p2.tier, 'deep');
  assert.ok(p1.user.includes('Caller A'));
  assert.ok(p1.user.includes('+const a = 1;'));
  assert.ok(!p1.system.includes('Caller A'));
});

test('router circuit breaker parses Retry-After and manages provider cooldowns', () => {
  resetProviderCooldowns();
  assert.equal(parseRetryAfterMs({ headers: { get: (k) => (k === 'retry-after' ? '12' : null) } }), 12_000);
  assert.equal(parseRetryAfterMs({ headers: { 'retry-after': '500' } }), 120_000);
  assert.equal(parseRetryAfterMs({}), 30_000);

  assert.equal(isProviderOnCooldown('groq-deep', 1_000), false);
  tripProviderCooldown('groq-deep', 5_000, 1_000);
  assert.equal(isProviderOnCooldown('groq-deep', 3_000), true);
  assert.equal(isProviderOnCooldown('groq-deep', 6_000), false);
  resetProviderCooldowns();
});

test('cache helpers handle JSON round-trip, counters, and singleflight locks', async () => {
  resetMemoryCache();

  await cacheSetJson('test:json', { ok: true, count: 3 }, 60);
  assert.deepEqual(await cacheGetJson('test:json'), { ok: true, count: 3 });
  assert.equal(await cacheGetJson('test:missing'), null);

  assert.equal(await cacheIncrByWithTtl('test:tpm', 150, 60), 150);
  assert.equal(await cacheIncrByWithTtl('test:tpm', 200, 60), 350);

  assert.equal(await cacheAcquireLock('test:lock', 60), true);
  assert.equal(await cacheAcquireLock('test:lock', 60), false);
  await cacheReleaseLock('test:lock');
  assert.equal(await cacheAcquireLock('test:lock', 60), true);
  await cacheReleaseLock('test:lock');

  resetMemoryCache();
});

test('estimatePromptTokens estimates input chars plus maxTokens budget', () => {
  const est = estimatePromptTokens({
    system: 'a'.repeat(400),
    user: 'b'.repeat(400),
    maxTokens: 900,
  });
  assert.equal(est, 1_100);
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

test('parseReviewIssuesJson handles plain, fenced, and prose-wrapped JSON and rejects non-JSON', () => {
  const sample = { issues: [{ filePath: 'a.ts', lineNumber: 4, description: 'Bug', severity: 'high' }] };
  assert.deepEqual(parseReviewIssuesJson(JSON.stringify(sample)), sample.issues);
  assert.deepEqual(
    parseReviewIssuesJson('```json\n' + JSON.stringify(sample) + '\n```'),
    sample.issues,
  );
  assert.deepEqual(
    parseReviewIssuesJson('Here is the result:\n' + JSON.stringify(sample) + '\nDone.'),
    sample.issues,
  );
  assert.throws(() => parseReviewIssuesJson('no json here'));
  assert.throws(() => parseReviewIssuesJson('{"wrongKey":[]}'));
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
    false,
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
  assert.equal(await status({ userError: 403, appError: 404 }), 'not_installed');
  assert.equal(await status({ userError: 403, appError: 500 }), 'unknown');
  assert.equal(await status({}, { ...me, userToken: null, username: null }), 'unknown');
  const personal = { id: 5, account: { id: 7 }, created_at: '2026-01-01T00:00:00Z' };
  assert.equal(await status({ userError: 403, personal }), 'installed');
  // A renamed username now owned by someone else must not match.
  assert.equal(await status({ userError: 403, personal: { ...personal, account: { id: 8 } } }), 'unknown');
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
