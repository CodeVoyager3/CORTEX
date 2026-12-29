export type GraphNodeId = 'root' | 'rule' | 'h1a' | 'h1b' | 'h2a' | 'h2b';

export interface GraphNodeData {
  id: GraphNodeId;
  col: 0 | 1;
  row: 0 | 1 | 2;
  tag: string;
  compactTag: string;
  title: string;
  subtitle: string;
  compactSubtitle: string;
  variant: 'root' | 'hop1' | 'hop2' | 'rule';
}

export interface DemoStep {
  code: string;
  title: string;
  lines: string[];
}

export interface ScoreBreakdownRow {
  group: string;
  groupPts: string;
  label: string;
  pts: string;
  cumPts: number;
}

export interface InstallTarget {
  href: string;
  external: boolean;
}

export interface LandingReviewData {
  sourceLabel: 'Example pull request' | 'Demo repository';
  shortLabel: string;
  changedSymbol: string;
  directCount: number;
  twoStepCount: number;
  affectedFiles: number;
  ruleFindings: number;
  riskScore: number;
  riskTier: 'low' | 'moderate' | 'high';
  graphHeader: string;
  telemetrySummary: string;
  compactTelemetrySummary: string;
  graphNodes: GraphNodeData[];
  demoSteps: DemoStep[];
  receiptRows: ScoreBreakdownRow[];
}

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

function getRiskTier(score: number): 'low' | 'moderate' | 'high' {
  if (score >= 65) return 'high';
  if (score >= 30) return 'moderate';
  return 'low';
}

function formatCallName(raw: string): string {
  const clean = raw.trim();
  if (!clean) return 'changed()';
  return clean.endsWith('()') ? clean : `${clean}()`;
}

function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return count === 1 ? singular : plural;
}

export const DEFAULT_INSTALL_TARGET: InstallTarget = {
  href: '/dashboard',
  external: false,
};

export const EXAMPLE_SHOP_DATA: LandingReviewData = {
  sourceLabel: 'Example pull request',
  shortLabel: 'EXAMPLE PULL REQUEST · PR #14',
  changedSymbol: 'calculateTotal()',
  directCount: 2,
  twoStepCount: 1,
  affectedFiles: 3,
  ruleFindings: 1,
  riskScore: 46,
  riskTier: 'moderate',
  graphHeader: 'EXAMPLE PULL REQUEST · SHOP APP',
  telemetrySummary: 'RISK 46 · 3 FILES · 2 DIRECT · 1 TWO-STEP',
  compactTelemetrySummary: 'RISK 46 · 3 FILES',
  graphNodes: [
    {
      id: 'root',
      col: 0,
      row: 0,
      tag: 'CHANGED',
      compactTag: 'CHANGED',
      title: 'calculateTotal()',
      subtitle: '1 changed function',
      compactSubtitle: '1 changed',
      variant: 'root',
    },
    {
      id: 'rule',
      col: 1,
      row: 0,
      tag: 'YOUR RULES',
      compactTag: 'YOUR RULES',
      title: 'Architecture rules',
      subtitle: '1 rule finding',
      compactSubtitle: '1 finding',
      variant: 'rule',
    },
    {
      id: 'h1a',
      col: 0,
      row: 1,
      tag: 'DIRECT CALLER',
      compactTag: 'DIRECT',
      title: 'checkout()',
      subtitle: 'calls calculateTotal()',
      compactSubtitle: 'direct caller',
      variant: 'hop1',
    },
    {
      id: 'h1b',
      col: 1,
      row: 1,
      tag: 'DIRECT CALLER',
      compactTag: 'DIRECT',
      title: 'previewCart()',
      subtitle: 'calls calculateTotal()',
      compactSubtitle: 'direct caller',
      variant: 'hop1',
    },
    {
      id: 'h2a',
      col: 0,
      row: 2,
      tag: 'TWO STEPS AWAY',
      compactTag: 'TWO STEPS',
      title: 'submitOrder()',
      subtitle: 'via checkout()',
      compactSubtitle: 'via checkout()',
      variant: 'hop2',
    },
    {
      id: 'h2b',
      col: 1,
      row: 2,
      tag: 'AFFECTED SCOPE',
      compactTag: 'SCOPE',
      title: '3 affected files',
      subtitle: 'risk 46 · moderate',
      compactSubtitle: 'risk 46',
      variant: 'hop2',
    },
  ],
  demoSteps: [
    {
      code: '01 / PULL REQUEST',
      title: 'A pricing helper changes in your shop app',
      lines: [
        'example pull request #14 opened on GitHub',
        'changed function: calculateTotal()',
        '3 affected files in the change scope',
      ],
    },
    {
      code: '02 / CALLERS',
      title: 'Cortex traces who depends on the change',
      lines: [
        'direct caller: checkout()',
        'direct caller: previewCart()',
        'two steps away: submitOrder() via checkout()',
      ],
    },
    {
      code: '03 / YOUR RULES',
      title: 'Rules are checked from your target branch',
      lines: [
        '1 rule finding flagged for reviewer attention',
        'pull request edits cannot switch off your rules',
        'results still post even if the AI step is unavailable',
      ],
    },
    {
      code: '04 / COMMENT',
      title: 'One pull request comment, kept up to date',
      lines: [
        'risk score: 46 of 100 · moderate · 3 affected files',
        'raw signals: +24 direct, +6 two-step, +12 files, +25 rule (67 raw -> 46 curved)',
        'updated in place when new commits arrive',
      ],
    },
  ],
  receiptRows: [
    {
      group: 'DIRECT CALLERS',
      groupPts: '+24',
      label: '2 DIRECT (CHECKOUT, PREVIEWCART)',
      pts: '+24',
      cumPts: 23,
    },
    {
      group: 'TWO STEPS AWAY',
      groupPts: '+6',
      label: '1 CALLER (SUBMITORDER)',
      pts: '+6',
      cumPts: 27,
    },
    {
      group: 'AFFECTED FILES',
      groupPts: '+12',
      label: '3 FILES AFFECTED BY CHANGE',
      pts: '+12',
      cumPts: 34,
    },
    {
      group: 'RULE FINDING',
      groupPts: '+25',
      label: '1 RULE FINDING FLAGGED',
      pts: '+25',
      cumPts: 46,
    },
  ],
};

interface RawBlastItem {
  filePath?: string;
  symbolName?: string;
  hopDepth?: number;
  viaSymbol?: string | null;
}

interface RawReviewItem {
  status?: string;
  prNumber?: number;
  riskScore?: number | null;
  changedSymbols?: string[];
  blastRadius?: RawBlastItem[] | null;
  repository?: { owner?: string; name?: string };
  _count?: { issues?: number };
}

function mapRealReviewToData(review: RawReviewItem, repoLabel: string): LandingReviewData | null {
  if (typeof review.riskScore !== 'number' || !Number.isFinite(review.riskScore)) return null;

  const score = Math.max(0, Math.min(100, Math.round(review.riskScore)));
  const tier = getRiskTier(score);
  const changed = Array.isArray(review.changedSymbols) ? review.changedSymbols.filter(Boolean) : [];
  const blast = Array.isArray(review.blastRadius) ? review.blastRadius : [];

  const directItems = blast.filter((b) => b.hopDepth === 1 && b.symbolName);
  const twoStepItems = blast.filter((b) => b.hopDepth === 2 && b.symbolName);
  const threeStepItems = blast.filter((b) => b.hopDepth === 3 && b.symbolName);

  const uniqueDirect = [...new Set(directItems.map((b) => b.symbolName!))];
  const uniqueTwoStep = [...new Set(twoStepItems.map((b) => b.symbolName!))];
  const uniqueFiles = new Set(blast.map((b) => b.filePath).filter(Boolean));
  const affectedFiles = uniqueFiles.size;
  const ruleFindings = typeof review._count?.issues === 'number' ? review._count.issues : 0;

  const rootTitle = changed[0] ? formatCallName(changed[0]) : 'changedSymbol()';
  const extraChanged = Math.max(0, changed.length - 1);
  const rootSubtitle =
    extraChanged > 0 ? `+${extraChanged} more changed` : 'changed function';

  const h1aTitle = uniqueDirect[0] ? formatCallName(uniqueDirect[0]) : 'No direct caller';
  const h1bTitle = uniqueDirect[1] ? formatCallName(uniqueDirect[1]) : 'No second caller';
  const extraDirect = Math.max(0, uniqueDirect.length - 2);
  const h1bSubtitle =
    extraDirect > 0 ? `+${extraDirect} more callers` : uniqueDirect[1] ? 'direct caller' : 'none found';

  const h2aTitle = uniqueTwoStep[0] ? formatCallName(uniqueTwoStep[0]) : 'No two-step caller';
  const extraTwoStep = Math.max(0, uniqueTwoStep.length - 1);
  const h2aVia = twoStepItems[0]?.viaSymbol ? `via ${formatCallName(twoStepItems[0].viaSymbol)}` : 'two steps away';
  const h2aSubtitle = extraTwoStep > 0 ? `+${extraTwoStep} more callers` : h2aVia;

  const directPts = Math.min(score, uniqueDirect.length * 12);
  const twoStepPts = Math.min(score - directPts, uniqueTwoStep.length * 6);
  const filesPts = Math.min(score - directPts - twoStepPts, affectedFiles * 4);
  const rulePts = Math.max(0, score - directPts - twoStepPts - filesPts);

  const prLabel = typeof review.prNumber === 'number' ? `PR #${review.prNumber}` : 'Latest PR';

  return {
    sourceLabel: 'Demo repository',
    shortLabel: `DEMO REPOSITORY · ${prLabel.toUpperCase()}`,
    changedSymbol: rootTitle,
    directCount: uniqueDirect.length,
    twoStepCount: uniqueTwoStep.length,
    affectedFiles,
    ruleFindings,
    riskScore: score,
    riskTier: tier,
    graphHeader: `DEMO REPOSITORY · ${repoLabel.toUpperCase()}`,
    telemetrySummary: `RISK ${score} · ${uniqueDirect.length} DIRECT · ${uniqueTwoStep.length} TWO-STEP`,
    compactTelemetrySummary: `RISK ${score} · ${uniqueDirect.length} DIRECT`,
    graphNodes: [
      {
        id: 'root',
        col: 0,
        row: 0,
        tag: 'CHANGED',
        compactTag: 'CHANGED',
        title: rootTitle,
        subtitle: rootSubtitle,
        compactSubtitle: extraChanged > 0 ? `+${extraChanged} more` : 'changed',
        variant: 'root',
      },
      {
        id: 'rule',
        col: 1,
        row: 0,
        tag: 'YOUR RULES',
        compactTag: 'YOUR RULES',
        title: 'Architecture rules',
        subtitle: `${ruleFindings} ${pluralize(ruleFindings, 'rule finding')}`,
        compactSubtitle: `${ruleFindings} ${pluralize(ruleFindings, 'finding')}`,
        variant: 'rule',
      },
      {
        id: 'h1a',
        col: 0,
        row: 1,
        tag: 'DIRECT CALLER',
        compactTag: 'DIRECT',
        title: h1aTitle,
        subtitle: uniqueDirect[0] ? `calls ${rootTitle}` : 'none found',
        compactSubtitle: uniqueDirect[0] ? 'direct caller' : 'none',
        variant: 'hop1',
      },
      {
        id: 'h1b',
        col: 1,
        row: 1,
        tag: 'DIRECT CALLER',
        compactTag: 'DIRECT',
        title: h1bTitle,
        subtitle: h1bSubtitle,
        compactSubtitle: extraDirect > 0 ? `+${extraDirect} more` : uniqueDirect[1] ? 'direct caller' : 'none',
        variant: 'hop1',
      },
      {
        id: 'h2a',
        col: 0,
        row: 2,
        tag: 'TWO STEPS AWAY',
        compactTag: 'TWO STEPS',
        title: h2aTitle,
        subtitle: h2aSubtitle,
        compactSubtitle: extraTwoStep > 0 ? `+${extraTwoStep} more` : 'two steps',
        variant: 'hop2',
      },
      {
        id: 'h2b',
        col: 1,
        row: 2,
        tag: 'AFFECTED SCOPE',
        compactTag: 'SCOPE',
        title: `${affectedFiles} affected ${pluralize(affectedFiles, 'file')}`,
        subtitle: `risk ${score} · ${tier}`,
        compactSubtitle: `risk ${score}`,
        variant: 'hop2',
      },
    ],
    demoSteps: [
      {
        code: '01 / PULL REQUEST',
        title: `${prLabel} analysed on the demo repository`,
        lines: [
          `demo repository: ${repoLabel}`,
          `changed: ${rootTitle}${extraChanged > 0 ? ` (+${extraChanged} more)` : ''}`,
          `${affectedFiles} affected ${pluralize(affectedFiles, 'file')}`,
        ],
      },
      {
        code: '02 / CALLERS',
        title: 'Callers traced across the codebase',
        lines: [
          `${uniqueDirect.length} direct ${pluralize(uniqueDirect.length, 'caller')}`,
          `${uniqueTwoStep.length} two steps away`,
          `${threeStepItems.length} three steps away`,
        ],
      },
      {
        code: '03 / YOUR RULES',
        title: 'Findings checked from the target branch',
        lines: [
          `${ruleFindings} ${pluralize(ruleFindings, 'finding')} reported`,
          'pull request edits cannot switch off your rules',
          'results still post if the AI step is unavailable',
        ],
      },
      {
        code: '04 / COMMENT',
        title: 'One pull request comment, kept up to date',
        lines: [
          `risk score: ${score} of 100 · ${tier}`,
          'guide to where to look, not a chance of failure',
          'updated in place when new commits arrive',
        ],
      },
    ],
    receiptRows: [
      {
        group: 'DIRECT CALLERS',
        groupPts: `+${directPts}`,
        label: `${uniqueDirect.length} DIRECT ${pluralize(uniqueDirect.length, 'CALLER').toUpperCase()}`,
        pts: `+${directPts}`,
        cumPts: directPts,
      },
      {
        group: 'TWO STEPS AWAY',
        groupPts: `+${twoStepPts}`,
        label: `${uniqueTwoStep.length} TWO STEPS AWAY`,
        pts: `+${twoStepPts}`,
        cumPts: directPts + twoStepPts,
      },
      {
        group: 'AFFECTED FILES',
        groupPts: `+${filesPts}`,
        label: `${affectedFiles} ${pluralize(affectedFiles, 'FILE').toUpperCase()} AFFECTED`,
        pts: `+${filesPts}`,
        cumPts: directPts + twoStepPts + filesPts,
      },
      {
        group: 'RULE FINDINGS',
        groupPts: `+${rulePts}`,
        label: `${ruleFindings} ${pluralize(ruleFindings, 'FINDING').toUpperCase()} REPORTED`,
        pts: `+${rulePts}`,
        cumPts: score,
      },
    ],
  };
}

export async function getLandingData(): Promise<{
  installTarget: InstallTarget;
  demoData: LandingReviewData;
}> {
  let installTarget: InstallTarget = DEFAULT_INSTALL_TARGET;
  let demoData: LandingReviewData = EXAMPLE_SHOP_DATA;

  try {
    const res = await fetch(`${API_BASE}/api/install-url`, {
      next: { revalidate: 3600 },
      signal: AbortSignal.timeout(5000),
    });
    if (res.ok) {
      const json = (await res.json()) as { configured?: boolean; installUrl?: string | null };
      if (json.configured && typeof json.installUrl === 'string' && json.installUrl.trim()) {
        installTarget = { href: json.installUrl.trim(), external: true };
      }
    }
  } catch {
    installTarget = DEFAULT_INSTALL_TARGET;
  }

  const demoRepo = process.env.NEXT_PUBLIC_DEMO_REPO?.trim() ?? '';
  if (/^[^/\s]+\/[^/\s]+$/.test(demoRepo)) {
    const [owner, name] = demoRepo.split('/');
    try {
      const res = await fetch(`${API_BASE}/api/reviews`, {
        next: { revalidate: 3600 },
        signal: AbortSignal.timeout(5000),
      });
      if (res.ok) {
        const list = (await res.json()) as RawReviewItem[];
        const match = Array.isArray(list)
          ? list.find(
              (r) =>
                r.status === 'completed' &&
                r.repository?.owner?.toLowerCase() === owner?.toLowerCase() &&
                r.repository?.name?.toLowerCase() === name?.toLowerCase() &&
                typeof r.riskScore === 'number',
            )
          : undefined;
        if (match) {
          const mapped = mapRealReviewToData(match, demoRepo);
          if (mapped) demoData = mapped;
        }
      }
    } catch {
      demoData = EXAMPLE_SHOP_DATA;
    }
  }

  return { installTarget, demoData };
}
