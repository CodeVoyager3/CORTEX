export const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const;

export const GITHUB_REPO_URL = 'https://github.com/CodeVoyager3/CORTEX';

export const SEAM_TOKENS = [
  'BLAST RADIUS',
  'RISK SCORE',
  'YOUR RULES',
  'CALLERS',
  'BEFORE YOU MERGE',
];

export interface RiskInputs {
  direct: number;
  hop2: number;
  hop3: number;
  files: number;
  findings: number;
}

export function computeRiskScore({ direct, hop2, hop3, files, findings }: RiskInputs): number {
  if (direct === 0 && hop2 === 0 && hop3 === 0 && files === 0 && findings === 0) return 0;
  // The example rules are "high" severity, which the product scores at 25 (with a floor of 40).
  const raw = 12 * direct + 6 * hop2 + 3 * hop3 + 4 * files + 25 * findings;
  const curved = Math.round((100 * raw) / (raw + 80));
  return Math.min(100, Math.max(findings > 0 ? 40 : 0, curved));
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
    tag: 'FOLLOWS REAL USAGE',
    body: 'See the code in your repo that calls, renders, creates or passes along what you changed, not loose keyword matches.',
    trace: 'Every entry points to code in your own repository.',
    indentClass: 'lg:ml-0',
  },
  {
    num: '002',
    tag: 'SEE UP TO THREE STEPS AWAY',
    body: 'A change in one helper can affect code two or three calls away. Cortex walks the chain so hidden effects surface early.',
    trace: 'Spot indirect callers like submitOrder() before you merge.',
    indentClass: 'lg:ml-[18%]',
  },
  {
    num: '003',
    tag: "A PULL REQUEST CAN'T SWITCH OFF YOUR RULES",
    body: 'Your architecture rules are always read from the target branch. Editing or deleting a rule inside a pull request does not hide a violation.',
    trace: 'Rule checks stay strict until a rule change is reviewed and merged.',
    indentClass: 'lg:ml-[36%]',
  },
  {
    num: '004',
    tag: 'NO AI INVOLVED',
    body: 'Callers, affected files, rule findings and the risk score come from reading your code and your rules. An AI writes none of it.',
    trace: 'Your code is not sent to an AI provider.',
    indentClass: 'lg:ml-0',
  },
  {
    num: '005',
    tag: 'ONE COMMENT, KEPT UP TO DATE',
    body: 'Every push updates the same pull request comment in place, so your thread stays readable from the first commit to approval.',
    trace: 'One living summary per pull request, never duplicate bot spam.',
    indentClass: 'lg:ml-[18%]',
  },
];

/* ─── Room 3: Full-Bleed Dark Code Viewer (#the-repo) ───────────────── */
export interface IdeRepoFile {
  id: string;
  folder: string;
  name: string;
  path: string;
  engine: 'all' | 'shop' | 'comment';
  lines: string[];
}

export const IDE_REPO_FILES: IdeRepoFile[] = [
  {
    id: 'pr-comment',
    folder: 'PULL REQUEST',
    name: 'PR-COMMENT.MD',
    path: 'Example pull request #14 · comment preview',
    engine: 'all',
    lines: [
      '# Cortex Pull Request Report (Example)',
      '',
      '**Risk score:** 46 of 100 · Moderate · 3 affected files',
      '> A guide to where to look, not a chance of failure.',
      '',
      '## Changed',
      '- `calculateTotal()`',
      '',
      '## Who depends on it',
      '- Direct caller: `checkout()`',
      '- Direct caller: `previewCart()`',
      '- Two steps away: `submitOrder()` (via `checkout()`)',
      '',
      '## Scope and rules',
      '- Affected files: 3',
      '- Rule finding: 1 (cart should not import billing)',
      '',
      '## Score breakdown',
      '- Direct callers (2): +24 raw',
      '- Two steps away (1): +6 raw',
      '- Affected files (3): +12 raw',
      '- Rule finding (1, high): +25 raw',
      '- **Total: 46 of 100** (flattens from 67 raw so large PRs stay distinct)',
      '',
      'Updated in place on every push. Cortex comments and does not block merging.',
    ],
  },
  {
    id: 'rules',
    folder: 'PULL REQUEST',
    name: '.CORTEXRC.JSON',
    path: 'Example shop app rules',
    engine: 'all',
    lines: [
      '{',
      '  "rules": [',
      '    {',
      '      "name": "keep-cart-out-of-billing",',
      '      "from": "src/cart",',
      '      "disallowImport": "src/billing",',
      '      "severity": "high"',
      '    }',
      '  ]',
      '}',
      '',
      '// Example rules for the fictional shop app.',
      '// Always read from the target branch, not the pull request branch.',
    ],
  },
  {
    id: 'pricing',
    folder: 'SRC / CART',
    name: 'PRICING.TS',
    path: 'Example shop app · pricing',
    engine: 'shop',
    lines: [
      'export interface CartItem {',
      '  price: number;',
      '  quantity: number;',
      '}',
      '',
      '// Changed in example pull request #14',
      'export function calculateTotal(items: CartItem[], discount = 0) {',
      '  const subtotal = items.reduce(',
      '    (sum, item) => sum + item.price * item.quantity,',
      '    0,',
      '  );',
      '  return Math.max(0, subtotal - discount);',
      '}',
    ],
  },
  {
    id: 'preview-cart',
    folder: 'SRC / CART',
    name: 'PREVIEWCART.TS',
    path: 'Example shop app · cart preview',
    engine: 'shop',
    lines: [
      "import { calculateTotal, type CartItem } from './pricing';",
      '',
      '// Direct caller found by Cortex',
      'export function previewCart(items: CartItem[]) {',
      '  const total = calculateTotal(items);',
      '  return { count: items.length, total };',
      '}',
    ],
  },
  {
    id: 'checkout',
    folder: 'SRC / CHECKOUT',
    name: 'CHECKOUT.TS',
    path: 'Example shop app · checkout',
    engine: 'shop',
    lines: [
      "import { calculateTotal, type CartItem } from '../cart/pricing';",
      "import { createInvoice } from '../billing/invoice';",
      '',
      '// Direct caller found by Cortex',
      '// Rule finding: cart code should stay separate from billing',
      'export function checkout(items: CartItem[], discount: number) {',
      '  const total = calculateTotal(items, discount);',
      '  return createInvoice(total);',
      '}',
    ],
  },
  {
    id: 'submit-order',
    folder: 'SRC / CHECKOUT',
    name: 'SUBMITORDER.TS',
    path: 'Example shop app · submit order',
    engine: 'shop',
    lines: [
      "import { checkout } from './checkout';",
      "import type { CartItem } from '../cart/pricing';",
      '',
      '// Two steps away from calculateTotal() via checkout()',
      'export function submitOrder(items: CartItem[], discount = 0) {',
      '  const invoice = checkout(items, discount);',
      '  return { status: "ready", invoice };',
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
  scope: string;
  verdict: string;
  callSites: string[];
  patternSeed: number;
}

export const SHOWCASE_CASES: ShowcaseCase[] = [
  {
    id: 'pricing-change',
    label: 'EXAMPLE PR #14 · SHOP PRICING',
    pr: '#14',
    title: 'Discount logic changes in calculateTotal()',
    risk: { direct: 2, hop2: 1, hop3: 0, files: 3, findings: 1 },
    scope: 'moderate risk',
    verdict: 'Touches 2 direct callers, 1 caller two steps away, 3 affected files and 1 rule finding.',
    callSites: [
      'checkout(): Direct caller',
      'previewCart(): Direct caller',
      'submitOrder(): Two steps away',
    ],
    patternSeed: 101,
  },
  {
    id: 'rule-boundary',
    label: 'EXAMPLE PR #19 · RULE CHECK',
    pr: '#19',
    title: 'Cart preview imports billing helper',
    risk: { direct: 1, hop2: 1, hop3: 0, files: 2, findings: 1 },
    scope: 'rule finding',
    verdict: 'Flags a rule violation from the target branch while keeping the rest of the checkout flow clean.',
    callSites: [
      'previewCart(): Rule finding',
      'submitOrder(): Two steps away',
    ],
    patternSeed: 202,
  },
  {
    id: 'checkout-update',
    label: 'EXAMPLE PR #23 · CHECKOUT FLOW',
    pr: '#23',
    title: 'Order validation update in checkout()',
    risk: { direct: 3, hop2: 1, hop3: 1, files: 3, findings: 1 },
    scope: 'wider impact',
    verdict: 'Shows direct and downstream callers across checkout and cart before review starts.',
    callSites: [
      'submitOrder(): Direct caller',
      'previewCart(): Two steps away',
      'calculateTotal(): Shared helper',
    ],
    patternSeed: 303,
  },
  {
    id: 'isolated-change',
    label: 'EXAMPLE PR #27 · SMALL CHANGE',
    pr: '#27',
    title: 'Label formatting in previewCart()',
    risk: { direct: 1, hop2: 0, hop3: 0, files: 1, findings: 0 },
    scope: 'low risk',
    verdict: 'One direct caller, one affected file and no rule findings. Easy pull request to scan.',
    callSites: [
      'previewCart(): Changed',
      'calculateTotal(): Unchanged helper',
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
    id: 'pr14',
    tabLabel: 'PR #14',
    eyebrow: 'EXAMPLE PULL REQUEST · PR #14',
    value: computeRiskScore({ direct: 2, hop2: 1, hop3: 0, files: 3, findings: 1 }),
    caption: '+24 direct · +6 two-step · +12 files · +25 rule',
  },
  {
    id: 'pr19',
    tabLabel: 'PR #19',
    eyebrow: 'EXAMPLE PULL REQUEST · PR #19',
    value: computeRiskScore({ direct: 1, hop2: 1, hop3: 0, files: 2, findings: 1 }),
    caption: '+12 direct · +6 two-step · +8 files · +25 rule',
  },
  {
    id: 'pr23',
    tabLabel: 'PR #23',
    eyebrow: 'EXAMPLE PULL REQUEST · PR #23',
    value: computeRiskScore({ direct: 3, hop2: 1, hop3: 1, files: 3, findings: 1 }),
    caption: '+36 direct · +6 two-step · +3 three-step · +12 files · +25 rule',
  },
  {
    id: 'pr27',
    tabLabel: 'PR #27',
    eyebrow: 'EXAMPLE PULL REQUEST · PR #27',
    value: computeRiskScore({ direct: 1, hop2: 0, hop3: 0, files: 1, findings: 0 }),
    caption: '+12 direct · +4 file · 0 rule findings',
  },
];

export const TICKET_CHECKLIST = [
  'SEE WHICH FUNCTIONS DEPEND ON YOUR CHANGE',
  'SPOT IMPACT UP TO THREE STEPS AWAY',
  'KEEP YOUR RULES ACTIVE ON EVERY PULL REQUEST',
  'RESULTS FROM YOUR CODE, NOT FROM AN AI',
  'ONE CLEAN COMMENT, UPDATED ON EVERY PUSH',
];

/* ─── Room 6: FAQ (#faq) ────────────────────────────────────────────── */
export const FAQ_ITEMS = [
  {
    code: 'Q.001',
    q: 'WHICH LANGUAGES DOES CORTEX SUPPORT?',
    a: 'TypeScript, JavaScript, Python, C and C++. Callers are resolved by type in all of them. Where code leaves the target open, Cortex lists likely matches and marks them as such.',
  },
  {
    code: 'Q.002',
    q: 'WHAT HAPPENS TO MY CODE?',
    a: 'Cortex stores an index of your code so it can trace callers. It is not sent to an AI provider. Removing a repository from Cortex deletes its index.',
  },
  {
    code: 'Q.003',
    q: 'DOES CORTEX BLOCK MERGING?',
    a: 'No. Cortex comments on the pull request to highlight impact and rule findings. It does not block merging.',
  },
  {
    code: 'Q.004',
    q: 'WHAT DOES THE RISK SCORE MEAN?',
    a: 'It is a guide to where to look first, not a chance of failure. It combines direct callers, indirect callers, affected files and rule findings on a flattening curve, so large changes stay distinguishable, and shows the affected file count beside the score.',
  },
  {
    code: 'Q.005',
    q: 'CAN A PULL REQUEST SWITCH OFF MY RULES?',
    a: 'No. Rules are always read from the target branch, so changes to your rules file only apply after they are merged.',
  },
  {
    code: 'Q.006',
    q: 'HOW ACCURATE IS IT?',
    a: 'We renamed code in 11 public projects not used for tuning and checked which files broke. Cortex had listed 93% of them in TypeScript, 96% in Python, 100% in C (one project) and 86% in C++. Results vary by codebase, and changes to types alone are not traced well.',
  },
  {
    code: 'Q.007',
    q: 'WILL IT CATCH BUGS?',
    a: 'Only some. It shows who depends on a change, so you know where to look. Most real breakages we studied were in the changed code itself, or travelled through data instead of calls, and Cortex can’t see those. Use it next to tests and review, not in place of them.',
  },
  {
    code: 'Q.008',
    q: 'DOES CORTEX USE AI?',
    a: 'No. Everything it reports comes from the structure of your code and the rules you set.',
  },
];

export const CORTEXRC_SNIPPET = `{"rules":[{"name":"keep-cart-out-of-billing","from":"src/cart","disallowImport":"src/billing","severity":"high"}]}`;
