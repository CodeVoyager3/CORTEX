const test = require('node:test');
const assert = require('node:assert/strict');

const { resolveImportSpecifier, buildTargetKeys, resolveImportsForFile } = require('../dist/package/ast/imports');
const { parseDiffHunks } = require('../dist/package/ast/diff');
const { computeBlastRiskScore } = require('../dist/app/worker-service/services/blastRadius.service');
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
