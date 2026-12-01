const test = require('node:test');
const assert = require('node:assert/strict');

const { resolveImportSpecifier, buildTargetKeys, resolveImportsForFile } = require('../dist/package/ast/imports');
const { parseDiffHunks, pruneDiffText, isNonLogicFile } = require('../dist/package/ast/diff');
const { buildChatPrompt } = require('../dist/package/ai/chat');
const { evaluateArchitectureRules, parseCortexRc } = require('../dist/package/ast/rules');
const { computeBlastRiskScore } = require('../dist/app/worker-service/services/blastRadius.service');
const { buildBlastMermaid } = require('../dist/app/worker-service/services/review.service');
const { buildDynamicPrompts } = require('../dist/app/api-service/controllers/suggestions.controller');
const { normalizePush } = require('../dist/app/webhook-service/normalizers');
const { ASTParser } = require('../dist/package/ast/parser');

test('resolveImportSpecifier resolves relative and @/ aliased imports', () => {
  assert.equal(resolveImportSpecifier('./auth', 'src/utils/index.ts'), 'src/utils/auth');
  assert.equal(resolveImportSpecifier('../lib/db', 'src/app/page.tsx'), 'src/lib/db');
  assert.equal(resolveImportSpecifier('@/lib/api', 'app/dashboard/page.tsx'), 'lib/api');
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
  assert.equal(score, 36);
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
