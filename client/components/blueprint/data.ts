export const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const;

export const GITHUB_REPO_URL = 'https://github.com/CodeVoyager3/CORTEX';

export const SEAM_TOKENS = [
  'TS-MORPH',
  '3-HOP',
  '.CORTEXRC.JSON',
  'BASE-BRANCH',
  'PG-BOSS',
  'BLAST RADIUS',
  'RISK SCORE',
  'DIFF HUNK',
  'CALLER EDGE',
  'AST PARSER',
  'TREE-SITTER',
  'DRIFT: 0',
  'LLMSKIPPED',
  'POSTGRES 16',
  'NO-API-TO-WORKER',
  'VERIFIED',
  'PR #42',
  'HOP 1',
  'HOP 2',
  'HEAD SHA',
];

export interface RiskInputs {
  direct: number;
  hop2: number;
  hop3: number;
  files: number;
  findings: number;
}

export function computeRiskScore({ direct, hop2, hop3, files, findings }: RiskInputs): number {
  return Math.min(100, 12 * direct + 6 * hop2 + 3 * hop3 + 4 * files + 10 * findings);
}

/* ─── Room 2: Staggered Diagonal Cascade (#features) ────────────────── */
export interface CascadeFeature {
  num: string;
  tag: string;
  body: string;
  trace: string;
  indentClass: string;
}

export const CASCADE_FEATURES: CascadeFeature[] = [
  {
    num: '001',
    tag: 'PER-TSCONFIG SYMBOL EDGES',
    body: 'One in-memory ts-morph Project per tsconfig.json resolves @/ aliases and same-name exports to real repository declarations. Zero .map() or .trim() noise.',
    trace: 'extractTsSymbolEdgesAsync() → SymbolEdge rows in PostgreSQL',
    indentClass: 'lg:ml-0',
  },
  {
    num: '002',
    tag: 'BASE & HEAD DIFF SNAPSHOTS',
    body: 'Changed line spans are intersected with AST nodes from the pull request’s actual base and head commits—never a stale default-branch index.',
    trace: 'parseDiffBaseAndHeadHunks(diff) → exact modified symbol names',
    indentClass: 'lg:ml-[18%]',
  },
  {
    num: '003',
    tag: 'BASE-BRANCH .CORTEXRC.JSON',
    body: 'Import boundary rules are always fetched from the base branch commit SHA. A pull request cannot edit or delete the rule it violates.',
    trace: 'loadCortexRc(octokit, owner, repo, baseSha) → {"rules":[...]}',
    indentClass: 'lg:ml-[36%]',
  },
  {
    num: '004',
    tag: '3-HOP BLAST RADIUS WALK',
    body: 'A recursive PostgreSQL CTE walks up to three hops of callers and records viaSymbol for every transitive edge. Python and C++ remain honestly labelled basic.',
    trace: 'WITH RECURSIVE blast AS (...) → hop 1, hop 2, hop 3 + file:line',
    indentClass: 'lg:ml-0',
  },
  {
    num: '005',
    tag: 'GROUNDED AI + SAFE FALLBACK',
    body: 'No Pinecone lookup on the PR path. Groq reviews the pruned diff plus real caller bodies. If the provider fails, deterministic findings still post and llmSkipped triggers retry.',
    trace: 'llmSkipped: false | retryable on next run (never falsely cached)',
    indentClass: 'lg:ml-[18%]',
  },
  {
    num: '006',
    tag: 'SINGLE-PROCESS PG-BOSS QUEUE',
    body: 'Express 5 API, HMAC-verified GitHub webhooks, and pg-boss workers share one Node.js process backed by PostgreSQL 16. Zero Redis server required.',
    trace: 'POST /webhook → 202 Accepted → sticky PR comment updated in place',
    indentClass: 'lg:ml-[36%]',
  },
];

/* ─── Room 3: Full-Bleed Dark IDE (#the-repo) ───────────────────────── */
export interface IdeRepoFile {
  id: string;
  folder: string;
  name: string;
  path: string;
  engine: 'all' | 'ts' | 'basic';
  lines: string[];
}

export const IDE_REPO_FILES: IdeRepoFile[] = [
  {
    id: 'readme',
    folder: 'ROOT',
    name: 'README.MD',
    path: 'README.md',
    engine: 'all',
    lines: [
      '# CORTEX — PR Impact Guard',
      '',
      'Know what a pull request can break before you merge it.',
      '',
      '## How a review works',
      '',
      '1. GitHub sends a `pull_request` event (`opened`, `synchronize`, `reopened`).',
      '2. The webhook receiver verifies HMAC-SHA256 and queues a `pg-boss` job.',
      '3. The review worker fetches the diff and base/head file snapshots.',
      '4. Changed symbols are extracted and walked up to 3 hops in PostgreSQL.',
      '5. `.cortexrc.json` rules are read from the base branch commit SHA.',
      '6. Groq reviews the diff with real caller bodies (optional fallback).',
      '7. One sticky PR comment is updated in place and persisted to `PRReview`.',
      '',
      '## Risk score formula',
      '',
      'min(100, 12 × direct + 6 × hop2 + 3 × hop3 + 4 × files + 10 × findings)',
      '',
      '> Heuristic for ordering reviewer attention, not a probability of failure.',
      '',
      '## Language precision',
      '',
      '- **TypeScript / JavaScript**: per-tsconfig `ts-morph` declaration edges.',
      '- **Python / C++**: basic Tree-sitter AST matching (`resolution: "basic"`).',
    ],
  },
  {
    id: 'cortexrc',
    folder: 'ROOT',
    name: '.CORTEXRC.JSON',
    path: '.cortexrc.json',
    engine: 'all',
    lines: [
      '{',
      '  "rules": [',
      '    {',
      '      "name": "no-api-to-worker",',
      '      "from": "app/api-service",',
      '      "disallowImport": "worker-service",',
      '      "severity": "high"',
      '    },',
      '    {',
      '      "name": "pure-shared-packages",',
      '      "from": "server/package/",',
      '      "disallowImport": "server/app/",',
      '      "severity": "medium",',
      '      "message": "Shared packages must not import service entrypoints."',
      '    }',
      '  ]',
      '}',
      '',
      '// Always fetched from the PR base branch commit SHA.',
      '// Edits inside a pull request cannot disable a rule.',
    ],
  },
  {
    id: 'blast',
    folder: 'APP / WORKER-SERVICE',
    name: 'BLASTRADIUS.SERVICE.TS',
    path: 'server/app/worker-service/services/blastRadius.service.ts',
    engine: 'ts',
    lines: [
      "import { prisma } from '../../../package/db/prisma';",
      '',
      '// Recursive PostgreSQL CTE walking verified ts-morph SymbolEdge rows.',
      'export async function calculateBlastRadius(',
      '  repositoryId: string,',
      '  modifiedSymbols: string[],',
      '  maxDepth = 3,',
      ') {',
      '  if (modifiedSymbols.length === 0) return [];',
      '',
      '  // TS/JS files never fall back to bare-name matching once indexed.',
      '  // Each row preserves viaSymbol so Hop-2/3 arrows show true parents.',
      '  const rows = await prisma.$queryRaw`',
      '    WITH RECURSIVE blast AS (',
      '      SELECT "fromFile", "fromSymbol", "fromLine", 1 AS hop,',
      '             "toSymbol" AS via_symbol',
      '      FROM "SymbolEdge"',
      '      WHERE "repositoryId" = ${repositoryId}',
      '        AND "toSymbol" = ANY(${modifiedSymbols})',
      '      UNION ALL',
      '      SELECT e."fromFile", e."fromSymbol", e."fromLine", b.hop + 1,',
      '             b."fromSymbol" AS via_symbol',
      '      FROM "SymbolEdge" e',
      '      JOIN blast b ON e."toSymbol" = b."fromSymbol"',
      '      WHERE e."repositoryId" = ${repositoryId} AND b.hop < ${maxDepth}',
      '    )',
      '    SELECT * FROM blast;',
      '  `;',
      '  return rows;',
      '}',
    ],
  },
  {
    id: 'tsedges',
    folder: 'PACKAGE / AST',
    name: 'TSEDGES.TS',
    path: 'server/package/ast/tsEdges.ts',
    engine: 'ts',
    lines: [
      "import { Project, SyntaxKind, Node } from 'ts-morph';",
      '',
      '// Cooperative async variant keeps Express CORS preflights responsive',
      '// while analyzing large repositories on single-core containers.',
      'export async function extractTsSymbolEdgesAsync(files: RepoSourceFile[]) {',
      '  const prepared = groupTsJsFilesByTsConfig(files);',
      '  if (!prepared) return [];',
      '',
      '  const allEdges: ResolvedSymbolEdge[] = [];',
      '  for (const [dir, groupFiles] of prepared.grouped.entries()) {',
      '    const project = new Project({',
      '      useInMemoryFileSystem: true,',
      '      skipAddingFilesFromTsConfig: true,',
      '      compilerOptions: buildCompilerOptionsForTsConfig(dir),',
      '    });',
      '    for (let i = 0; i < groupFiles.length; i++) {',
      '      if (i > 0 && i % 10 === 0) await yieldToEventLoop();',
      '      project.createSourceFile(toVirtualPath(groupFiles[i].path), groupFiles[i].content);',
      '    }',
      '    await yieldToEventLoop();',
      '    // Resolve call targets strictly to declarations inside repoFileSet',
      '    allEdges.push(...resolveProjectEdges(project, addedFiles, prepared.repoFileSet));',
      '  }',
      '  return allEdges;',
      '}',
    ],
  },
  {
    id: 'review',
    folder: 'APP / WORKER-SERVICE',
    name: 'REVIEW.SERVICE.TS',
    path: 'server/app/worker-service/services/review.service.ts',
    engine: 'all',
    lines: [
      '// Persisted verdict returned by GET /api/reviews/:id',
      'export async function persistReviewResult(params: PersistParams) {',
      '  const { repositoryId, prNumber, headSha, riskScore, blast, llmSkipped } = params;',
      '',
      '  const saved = await prisma.pRReview.create({',
      '    data: {',
      '      repositoryId,',
      '      prNumber,',
      '      headSha,',
      '      riskScore,',
      '      changedSymbols: params.changedSymbols,',
      '      blastRadius: blast,',
      '      llmSkipped,',
      '      status: "completed",',
      '    },',
      '  });',
      '',
      '  // Failed AI reviews are never reused as completed cache hits.',
      '  return saved;',
      '}',
      '',
      'export function isReusableCachedReview(review: PRReview): boolean {',
      '  return review.status === "completed" && !review.llmSkipped;',
      '}',
    ],
  },
  {
    id: 'cpp',
    folder: 'PACKAGE / AST',
    name: 'PARSER.TS (PY / C++)',
    path: 'server/package/ast/parser.ts',
    engine: 'basic',
    lines: [
      '// Basic Tree-sitter fallback for Python & C++ repositories.',
      '// Matched by symbol names and imports — labelled "basic" in the UI.',
      'export function partitionModifiedFiles(paths: string[]) {',
      '  const tsJs: string[] = [];',
      '  const basic: string[] = [];',
      '  const ignored: string[] = [];',
      '',
      '  for (const p of paths) {',
      '    if (/\\.(ts|tsx|js|jsx)$/i.test(p)) tsJs.push(p);',
      '    else if (/\\.(py|cpp|cc|cxx|h|hpp)$/i.test(p)) basic.push(p);',
      '    else ignored.push(p); // Docs/README never trigger bare-name fallback',
      '  }',
      '  return { tsJs, basic, ignored };',
      '}',
    ],
  },
];

/* ─── Room 4: ASCII Case Studies (#showcase) ────────────────────────── */
export interface ShowcaseCase {
  id: string;
  label: string;
  pr: string;
  title: string;
  risk: RiskInputs;
  resolution: 'ts-morph' | 'basic';
  verdict: string;
  callSites: string[];
  patternSeed: number;
}

export const SHOWCASE_CASES: ShowcaseCase[] = [
  {
    id: 'sig-break',
    label: 'EXAMPLE PR #42 · SIGNATURE BREAK',
    pr: '#42',
    title: 'Parameter shift on calculateBlastRadius()',
    risk: { direct: 3, hop2: 2, hop3: 0, files: 4, findings: 1 },
    resolution: 'ts-morph',
    verdict: '3 direct callers pass a numeric 3rd arg where an options object is now expected. 0 tests updated.',
    callSites: [
      'review.service.ts:214 — Hop 1',
      'dependencies.controller.ts:180 — Hop 1',
      'review.worker.ts:47 — Hop 2',
    ],
    patternSeed: 101,
  },
  {
    id: 'layer-rule',
    label: 'EXAMPLE PR #45 · LAYER VIOLATION',
    pr: '#45',
    title: 'Direct API-to-Worker import blocked',
    risk: { direct: 3, hop2: 1, hop3: 1, files: 4, findings: 2 },
    resolution: 'ts-morph',
    verdict: 'Violates base-branch rule no-api-to-worker. API controllers must enqueue jobs via pg-boss.',
    callSites: [
      'repos.controller.ts:144 — Violation',
      'routes/index.ts:35 — Hop 1',
      'server/index.ts:54 — Hop 2',
    ],
    patternSeed: 202,
  },
  {
    id: 'cpp-basic',
    label: 'EXAMPLE PR #51 · C++ BLAST RADIUS',
    pr: '#51',
    title: 'fold_constants() propagation across VM',
    risk: { direct: 4, hop2: 1, hop3: 0, files: 5, findings: 0 },
    resolution: 'basic',
    verdict: 'Tree-sitter basic resolution deduplicated file-level import hits across parser, VM, and tests.',
    callSites: [
      'engine/src/implicit_quadtree.cpp — Basic',
      'engine/src/vm.cpp — Basic',
      'engine/tests/engine_test.cpp — Test',
    ],
    patternSeed: 303,
  },
  {
    id: 'clean-pr',
    label: 'EXAMPLE PR #48 · ISOLATED CHANGE',
    pr: '#48',
    title: 'Markdown escaping inside formatCommentBody()',
    risk: { direct: 1, hop2: 0, hop3: 0, files: 1, findings: 0 },
    resolution: 'ts-morph',
    verdict: 'Single direct caller and matching unit test updated in the same PR. Clean merge.',
    callSites: [
      'review.service.ts:288 — Hop 1',
      'test/core.test.js:418 — Test',
    ],
    patternSeed: 404,
  },
];

/* ─── Room 5: Giant Perforated Ticket (#engine) ─────────────────────── */
export interface TicketPreset {
  id: string;
  tabLabel: string;
  eyebrow: string;
  value: number;
  prefix?: string;
  caption: string;
}

export const TICKET_PRESETS: TicketPreset[] = [
  {
    id: 'pr42',
    tabLabel: 'PR #42',
    eyebrow: 'RISK SCORE · EXAMPLE PR #42',
    value: computeRiskScore({ direct: 3, hop2: 2, hop3: 0, files: 4, findings: 1 }),
    caption: '12×3 + 6×2 + 3×0 + 4×4 + 10×1',
  },
  {
    id: 'pr45',
    tabLabel: 'PR #45',
    eyebrow: 'RISK SCORE · EXAMPLE PR #45',
    value: computeRiskScore({ direct: 3, hop2: 1, hop3: 1, files: 4, findings: 2 }),
    caption: '12×3 + 6×1 + 3×1 + 4×4 + 10×2',
  },
  {
    id: 'pr48',
    tabLabel: 'PR #48',
    eyebrow: 'RISK SCORE · EXAMPLE PR #48',
    value: computeRiskScore({ direct: 1, hop2: 0, hop3: 0, files: 1, findings: 0 }),
    caption: '12×1 + 6×0 + 3×0 + 4×1 + 10×0',
  },
  {
    id: 'selfhost',
    tabLabel: 'SELF-HOST',
    eyebrow: 'OPEN SOURCE · SELF-HOST COST',
    value: 0,
    prefix: '$',
    caption: 'PostgreSQL 16 + single Node.js process',
  },
];

export const TICKET_CHECKLIST = [
  'PER-TSCONFIG TS-MORPH SYMBOL EDGES (3 HOPS)',
  'BASE-BRANCH .CORTEXRC.JSON RULE ENFORCEMENT',
  'ONE STICKY GITHUB PR COMMENT UPDATED IN PLACE',
  'DETERMINISTIC FALLBACK IF LLM PROVIDER SKIPS',
  'EXPRESS 5 + POSTGRESQL 16 + PG-BOSS (NO REDIS)',
];

/* ─── Room 6: FAQ (#faq) ────────────────────────────────────────────── */
export const FAQ_ITEMS = [
  {
    code: 'Q.001',
    q: 'HOW DOES CORTEX AVOID NOISY .MAP() AND .TRIM() CALL GRAPHS?',
    a: 'For TypeScript and JavaScript repositories, CORTEX builds one in-memory ts-morph Project per tsconfig.json. Only calls whose declaration lives inside your repository are stored as SymbolEdge rows—built-ins and bare-name guesses are excluded.',
  },
  {
    code: 'Q.002',
    q: 'HOW ACCURATE IS PYTHON AND C++ ANALYSIS?',
    a: 'TypeScript and JavaScript use declaration-resolved ts-morph symbol edges. Python and C++ use a lighter Tree-sitter AST pass matched by symbol names and imports, explicitly labelled "basic" in both PR comments and the dashboard.',
  },
  {
    code: 'Q.003',
    q: 'CAN A PULL REQUEST DISABLE A .CORTEXRC.JSON RULE?',
    a: 'No. The review worker always reads .cortexrc.json from the pull request’s base branch commit SHA—never the head branch. Any edit to your rules file takes effect only after it merges.',
  },
  {
    code: 'Q.004',
    q: 'WHAT HAPPENS IF GROQ OR THE LLM TIMES OUT?',
    a: 'Deterministic findings (risk score, affected file:line call sites, and architecture rule violations) still post. The review is saved with llmSkipped: true so re-running the PR retries the AI step instead of reusing an incomplete cache entry.',
  },
  {
    code: 'Q.005',
    q: 'DO I NEED REDIS OR PINECONE FOR PR REVIEWS?',
    a: 'No. The PR review path uses only PostgreSQL 16 (via Prisma + pg-boss). Upstash Redis is optional for caching, and Pinecone is never queried during pull request reviews.',
  },
  {
    code: 'Q.006',
    q: 'HOW IS THE 0–100 RISK SCORE CALCULATED?',
    a: 'min(100, 12 × direct callers + 6 × 2-hop callers + 3 × 3-hop callers + 4 × affected files + 10 × findings). It is a transparent heuristic for ordering reviewer attention, not a probability of failure.',
  },
];

export const CORTEXRC_SNIPPET = `{"rules":[{"name":"no-api-to-worker","from":"app/api-service","disallowImport":"worker-service","severity":"high"}]}`;
