const fs = require('node:fs');
const path = require('node:path');

const { ASTParser } = require('../dist/package/ast/parser');
const { resolveImportsForFile } = require('../dist/package/ast/imports');
const { parseCortexRc, evaluateArchitectureRules } = require('../dist/package/ast/rules');

const REPO_ROOT = path.resolve(__dirname, '..', '..');
const RC_PATH = path.join(REPO_ROOT, '.cortexrc.json');
const SCAN_DIRS = [
  'server/app',
  'server/package',
  'client/app',
  'client/components',
];
const IGNORED_DIRS = new Set(['node_modules', '.next', 'dist', '.git']);
const CODE_EXTS = new Set(['.ts', '.tsx', '.js', '.jsx']);

function collectFiles(dir, out) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORED_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectFiles(full, out);
    } else if (entry.isFile() && CODE_EXTS.has(path.extname(entry.name).toLowerCase())) {
      out.push(full);
    }
  }
}

function main() {
  if (!fs.existsSync(RC_PATH)) {
    console.error(`[check-rules] Missing ${RC_PATH}`);
    process.exit(1);
  }

  const raw = fs.readFileSync(RC_PATH, 'utf-8');
  const config = parseCortexRc(raw);
  const rules = config.rules ?? [];
  if (rules.length === 0) {
    console.error('[check-rules] .cortexrc.json parsed to 0 valid rules.');
    process.exit(1);
  }

  const files = [];
  for (const rel of SCAN_DIRS) {
    collectFiles(path.join(REPO_ROOT, rel), files);
  }

  const parser = new ASTParser();
  const chunks = [];
  for (const absPath of files) {
    const ext = path.extname(absPath).toLowerCase();
    const relPath = path.relative(REPO_ROOT, absPath).replace(/\\/g, '/');
    const content = fs.readFileSync(absPath, 'utf-8');
    const parsed = parser.parseFile(relPath, content, ext);
    if (parsed.length === 0) continue;

    const imports = [...new Set(parsed.flatMap((c) => c.imports ?? []))];
    const resolvedImports = resolveImportsForFile(imports, relPath);
    chunks.push({
      filePath: relPath,
      startLine: parsed[0].startLine || 1,
      imports,
      resolvedImports,
    });
  }

  const violations = evaluateArchitectureRules(config, chunks);
  if (violations.length > 0) {
    console.error(`[check-rules] Found ${violations.length} violation(s):`);
    for (const v of violations) {
      console.error(`  [${v.severity}] ${v.filePath}:${v.lineNumber} — ${v.description}`);
    }
    process.exit(1);
  }

  console.log(
    `[check-rules] Checked ${files.length} file(s) against ${rules.length} rule(s) — 0 violations.`,
  );
}

main();
