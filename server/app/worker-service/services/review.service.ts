import { prisma } from '../../../package/db/prisma';
import { ragService } from './rag.service';
import { blastRadiusService, computeBlastRiskScore, ImpactedChunk } from './blastRadius.service';
import { parseDiffHunks, pruneDiffText, isNonLogicFile } from '../../../package/ast/diff';
import { evaluateArchitectureRules, type CortexRcConfig } from '../../../package/ast/rules';
import { buildReviewPrompt, runReview, type ReviewIssue } from '../../../package/ai/review';

export type { ReviewIssue };

export interface ReviewResult {
  reviewId: string;
  status: 'completed' | 'failed';
  riskScore: number;
  issues: ReviewIssue[];
  blastRadius: ImpactedChunk[];
  commentBody: string;
}

function extractChangedFilePaths(diffText: string): string[] {
  const matches = [...diffText.matchAll(/^diff --git a\/([^\s]+) b\/([^\s]+)$/gm)];
  const filePaths: string[] = matches
    .map((match) => (match[1] || match[2] || '').trim())
    .filter((filePath): filePath is string => Boolean(filePath) && !filePath.startsWith('"'));

  return [...new Set(filePaths)];
}

async function findModifiedSymbolsFromDiff(
  repositoryId: string,
  diffText: string,
): Promise<string[]> {
  const fileHunks = parseDiffHunks(diffText).filter((f) => f.hunks.length > 0);
  if (fileHunks.length === 0) return [];

  const symbols = new Set<string>();
  const chunksByFile = await Promise.all(
    fileHunks.map(({ filePath, hunks }) =>
      prisma.codeChunk.findMany({
        where: {
          repositoryId,
          filePath,
          OR: hunks.map((h) => ({
            startLine: { lte: h.endLine },
            endLine: { gte: h.startLine },
          })),
        },
        select: { symbolName: true },
      }),
    ),
  );

  for (const rows of chunksByFile) {
    for (const row of rows) {
      if (row.symbolName) symbols.add(row.symbolName);
    }
  }

  return [...symbols];
}

function isTestFile(filePath: string): boolean {
  return /(\.test\.|\.spec\.|__tests__|\/tests?\/)/i.test(filePath.replace(/\\/g, '/'));
}

function sanitizeMermaidLabel(text: string): string {
  return text.replace(/["`<>[\]]/g, '').slice(0, 48);
}

export function buildBlastMermaid(
  modifiedSymbols: string[],
  changedFiles: string[],
  blastRadius: ImpactedChunk[],
): string | null {
  if (blastRadius.length === 0) return null;

  const rootLabels =
    modifiedSymbols.length > 0
      ? modifiedSymbols.slice(0, 3)
      : changedFiles.slice(0, 2).map((f) => f.split('/').pop() ?? f);

  const lines: string[] = ['```mermaid', 'flowchart LR'];
  const rootIds: string[] = [];

  rootLabels.forEach((label, idx) => {
    const id = `M${idx}`;
    rootIds.push(id);
    lines.push(`  ${id}["Modified: ${sanitizeMermaidLabel(label)}"]:::modified`);
  });

  const hop1 = blastRadius.filter((b) => b.hopDepth <= 1).slice(0, 6);
  const hop2 = blastRadius.filter((b) => b.hopDepth >= 2).slice(0, 6);

  hop1.forEach((item, idx) => {
    const id = `D${idx}`;
    lines.push(`  ${id}["${sanitizeMermaidLabel(item.symbolName)} (${sanitizeMermaidLabel(item.filePath.split('/').pop() ?? item.filePath)})"]:::direct`);
    lines.push(`  ${rootIds[0]} --> ${id}`);
  });

  hop2.forEach((item, idx) => {
    const id = `T${idx}`;
    const style = isTestFile(item.filePath) ? 'test' : 'transitive';
    lines.push(`  ${id}["${sanitizeMermaidLabel(item.symbolName)}"]:::${style}`);
    const parentId = hop1.length > 0 ? `D${idx % hop1.length}` : rootIds[0];
    lines.push(`  ${parentId} --> ${id}`);
  });

  lines.push('  classDef modified fill:#fee2e2,stroke:#dc2626,color:#7f1d1d');
  lines.push('  classDef direct fill:#ffedd5,stroke:#ea580c,color:#7c2d12');
  lines.push('  classDef transitive fill:#dbeafe,stroke:#2563eb,color:#1e3a8a');
  lines.push('  classDef test fill:#dcfce7,stroke:#16a34a,color:#14532d');
  lines.push('```');
  return lines.join('\n');
}

function formatCommentBody(
  issues: ReviewIssue[],
  blastRadius: ImpactedChunk[],
  prNumber: number,
  modifiedSymbols: string[],
  changedFiles: string[],
  riskScore: number,
): string {
  const severityOrder: Record<string, number> = {
    critical: 0,
    high: 1,
    medium: 2,
    low: 3,
  };

  const sortedIssues = [...issues].sort(
    (a, b) => (severityOrder[a.severity] ?? 9) - (severityOrder[b.severity] ?? 9),
  );

  const issueLines =
    sortedIssues.length > 0
      ? sortedIssues
        .map((issue) => {
          const base = `- **[${issue.severity}]** \`${issue.filePath}:${issue.lineNumber}\` — ${issue.description}`;
          if (issue.suggestion && issue.suggestion.trim()) {
            return `${base}\n\n\`\`\`suggestion\n${issue.suggestion.trimEnd()}\n\`\`\``;
          }
          return base;
        })
        .join('\n')
      : '_No issues detected._';

  const blastLines =
    blastRadius.length > 0
      ? blastRadius
        .map(
          (impact) =>
            `- \`${impact.filePath}\` :: \`${impact.symbolName}\` (hop ${impact.hopDepth}, ${impact.reason})`,
        )
        .join('\n')
      : '_No downstream dependents found in the index._';

  const uniqueFiles = new Set(blastRadius.map((b) => b.filePath)).size;
  const impactedTests = [...new Set(blastRadius.map((b) => b.filePath).filter(isTestFile))];
  const testLines =
    impactedTests.length > 0
      ? impactedTests.map((t) => `- \`${t}\``).join('\n')
      : '_No impacted test files detected in the index._';

  const riskLabel = riskScore >= 65 ? 'High' : riskScore >= 30 ? 'Moderate' : 'Low';
  const mermaidBlock = buildBlastMermaid(modifiedSymbols, changedFiles, blastRadius);

  return [
    `<!-- cortex-review:pr-${prNumber} -->`,
    `## CORTEX v2.0 Review · Blast Risk Score: **${riskScore}/100** (${riskLabel})`,
    '',
    '### Issues',
    issueLines,
    '',
    '### Blast Radius',
    blastRadius.length > 0
      ? `Changes may affect **${blastRadius.length}** symbol(s) across **${uniqueFiles}** file(s):`
      : 'No blast-radius impact detected from the current index.',
    ...(mermaidBlock ? ['', mermaidBlock, ''] : []),
    blastLines,
    '',
    '### Recommended Tests to Run',
    testLines,
    '',
    '---',
    '_Generated by CORTEX v2.0_',
  ].join('\n');
}

export class ReviewService {
  public async reviewPullRequest(
    repositoryId: string,
    prNumber: number,
    diffText: string,
    cortexRc?: CortexRcConfig,
  ): Promise<ReviewResult> {
    const review = await prisma.pRReview.create({
      data: { repositoryId, prNumber, status: 'pending' },
    });

    try {
      const { prunedDiff, keptFiles } = pruneDiffText(diffText);
      const effectiveDiff = prunedDiff || diffText;

      const changedFilePaths = extractChangedFilePaths(effectiveDiff);
      const changedSymbolNames = await findModifiedSymbolsFromDiff(repositoryId, effectiveDiff);
      const blastRadius = await blastRadiusService.calculateBlastRadius(
        repositoryId,
        changedFilePaths,
        changedSymbolNames,
      );

      let ruleIssues: ReviewIssue[] = [];
      if (cortexRc?.rules && cortexRc.rules.length > 0 && changedFilePaths.length > 0) {
        const changedChunks = await prisma.codeChunk.findMany({
          where: { repositoryId, filePath: { in: changedFilePaths } },
          select: { filePath: true, startLine: true, imports: true, resolvedImports: true },
        });
        ruleIssues = evaluateArchitectureRules(cortexRc, changedChunks);
      }

      const onlyNonLogicOrSkipped =
        keptFiles.length === 0 ||
        (keptFiles.every(isNonLogicFile) &&
          changedSymbolNames.length === 0 &&
          blastRadius.length === 0 &&
          ruleIssues.length === 0);

      let llmIssues: ReviewIssue[] = [];
      if (!onlyNonLogicOrSkipped) {
        const blastRadiusSummary =
          blastRadius.length > 0
            ? blastRadius
                .map(
                  (impact) =>
                    `- ${impact.filePath} :: ${impact.symbolName} (hop ${impact.hopDepth}, ${impact.reason})`,
                )
                .join('\n')
            : 'No downstream dependents were detected in the repository index.';

        const diffHunksByFile = new Map(
          parseDiffHunks(effectiveDiff).map((f) => [f.filePath, f.hunks]),
        );

        const contextSnippets = await ragService.retrieveContextForDiff(repositoryId, effectiveDiff);
        const dedupedSnippets = contextSnippets.filter((snippet) => {
          const hunks = diffHunksByFile.get(snippet.filePath);
          if (!hunks || hunks.length === 0) return true;
          return !hunks.some(
            (h) => snippet.startLine <= h.endLine && snippet.endLine >= h.startLine,
          );
        });

        const repositoryContext = dedupedSnippets
          .map((c) => {
            const trimmedCode = c.content.length > 600 ? `${c.content.slice(0, 600)}\n// ...` : c.content;
            return `File: ${c.filePath}:${c.startLine}-${c.endLine}\n${trimmedCode}\nImports: ${c.imports.slice(0, 6).join(', ')}\nCalls: ${c.calls.slice(0, 8).join(', ')}`;
          })
          .join('\n\n');

        const prompt = buildReviewPrompt({
          diffText: effectiveDiff,
          blastRadiusSummary,
          repositoryContext,
        });
        llmIssues = await runReview(prompt);
      } else {
        console.log(`[Review] PR #${prNumber} skipped LLM (AST pre-filter: 0 logic/symbol changes).`);
      }

      const guardrailIssues: ReviewIssue[] = [];
      if (blastRadius.length >= 3 && changedFilePaths.length > 0 && changedFilePaths.every((f) => !isTestFile(f))) {
        const impactedTestFiles = [...new Set(blastRadius.map((b) => b.filePath).filter(isTestFile))];
        const testHint =
          impactedTestFiles.length > 0
            ? ` Impacted tests to update: ${impactedTestFiles.slice(0, 3).join(', ')}.`
            : ' No test files cover these downstream callers yet.';
        guardrailIssues.push({
          filePath: changedFilePaths[0]!,
          lineNumber: 1,
          severity: 'high',
          description: `Untested Blast Radius: Modified high-impact symbol(s) (${changedSymbolNames.slice(0, 3).join(', ') || changedFilePaths[0]}) affecting ${blastRadius.length} downstream node(s) without modifying any test files.${testHint}`,
        });
      }

      const issues = [...guardrailIssues, ...ruleIssues, ...llmIssues];

      if (issues.length > 0) {
        await prisma.issue.createMany({
          data: issues.map((issue) => ({
            reviewId: review.id,
            filePath: issue.filePath,
            lineNumber: issue.lineNumber,
            description: issue.description,
            severity: issue.severity,
          })),
        });
      }

      await prisma.pRReview.update({
        where: { id: review.id },
        data: { status: 'completed' },
      });

      const riskScore = computeBlastRiskScore(blastRadius, issues.length);
      const commentBody = formatCommentBody(
        issues,
        blastRadius,
        prNumber,
        changedSymbolNames,
        changedFilePaths,
        riskScore,
      );
      console.log(`[Review] PR #${prNumber} completed (risk=${riskScore}/100).`);

      return {
        reviewId: review.id,
        status: 'completed',
        riskScore,
        issues,
        blastRadius,
        commentBody,
      };
    } catch (error) {
      console.error(`[Review] Failed for PR #${prNumber}:`, error);
      await prisma.pRReview.update({
        where: { id: review.id },
        data: { status: 'failed' },
      });
      throw error;
    }
  }
}

export const reviewService = new ReviewService();
