import { prisma } from '../../../package/db/prisma';
import { astParser, type CodeChunk } from '../../../package/ast/parser';
import { resolveImportsForFile } from '../../../package/ast/imports';
import { blastRadiusService, computeBlastRiskScore, ImpactedChunk } from './blastRadius.service';
import {
  INDEX_MAX_FILE_BYTES,
  INDEX_MAX_FILE_LINES,
  getIndexSkipReason,
  parseDiffBaseAndHeadHunks,
  parseDiffHunks,
  pruneDiffText,
  isNonLogicFile,
  type DiffHunk,
} from '../../../package/ast/diff';
import {
  evaluateArchitectureRules,
  type CortexRcConfig,
  type RuleCheckChunk,
} from '../../../package/ast/rules';
import { buildReviewPrompt, runReview, selectReviewTier, type ReviewIssue } from '../../../package/ai/review';
import { cacheAcquireLock, cacheReleaseLock } from '../../../package/cache/redis';

export type { ReviewIssue };

export interface ReviewSourceSnapshot {
  /** PR head file contents keyed by repo-relative path. */
  headFiles?: Map<string, string>;
  /** PR base file contents keyed by repo-relative path. */
  baseFiles?: Map<string, string>;
}

export interface ReviewResult {
  reviewId: string;
  status: 'completed' | 'failed';
  llmSkipped?: boolean;
  riskScore: number;
  issues: ReviewIssue[];
  blastRadius: ImpactedChunk[];
  commentBody: string;
}

export function isReusableCachedReview(review: {
  status: string;
  llmSkipped?: boolean | null;
}): boolean {
  return review.status === 'completed' && !review.llmSkipped;
}

const SUPPORTED_AST_EXTENSIONS = new Set(['.js', '.jsx', '.ts', '.tsx', '.mjs', '.cjs', '.mts', '.cts', '.py', '.cpp', '.cc', '.cxx']);

function getExtension(filePath: string): string {
  const idx = filePath.lastIndexOf('.');
  return idx === -1 ? '' : filePath.slice(idx).toLowerCase();
}

function overlapsAnyHunk(chunk: Pick<CodeChunk, 'startLine' | 'endLine'>, hunks: DiffHunk[]): boolean {
  return hunks.some((h) => chunk.startLine <= h.endLine && chunk.endLine >= h.startLine);
}

/**
 * Matches PR diff hunks against the actual PR head and base ASTs (not the stale default-branch index).
 * Returns the modified symbol names and the parsed PR head chunks for architecture rule checks.
 */
export function findModifiedSymbolsFromSnapshots(
  diffText: string,
  snapshot: ReviewSourceSnapshot,
): { modifiedSymbols: string[]; headRuleChunks: RuleCheckChunk[]; headParsedChunks: Array<{ filePath: string; chunk: CodeChunk }>; symbolsByFile: Map<string, string[]> } {
  const fileEntries = parseDiffBaseAndHeadHunks(diffText);
  const symbols = new Set<string>();
  const symbolsByFile = new Map<string, Set<string>>();
  const addSymbol = (file: string, name: string) => {
    symbols.add(name);
    if (!symbolsByFile.has(file)) symbolsByFile.set(file, new Set());
    symbolsByFile.get(file)!.add(name);
  };
  const headRuleChunks: RuleCheckChunk[] = [];
  const headParsedChunks: Array<{ filePath: string; chunk: CodeChunk }> = [];

  for (const entry of fileEntries) {
    const ext = getExtension(entry.filePath);
    if (!SUPPORTED_AST_EXTENSIONS.has(ext)) continue;

    const headContent = snapshot.headFiles?.get(entry.newPath) ?? snapshot.headFiles?.get(entry.filePath);
    if (headContent !== undefined && entry.status !== 'deleted') {
      const parsed = astParser.parseFile(entry.filePath, headContent, ext);
      const resolvedImports = parsed.length > 0 ? resolveImportsForFile(parsed[0]!.imports, entry.filePath) : [];
      for (const chunk of parsed) {
        headParsedChunks.push({ filePath: entry.filePath, chunk });
        headRuleChunks.push({
          filePath: entry.filePath,
          startLine: chunk.startLine,
          imports: chunk.imports,
          resolvedImports,
        });
        if (overlapsAnyHunk(chunk, entry.headChanged)) {
          if (chunk.name) addSymbol(entry.oldPath, chunk.name);
        }
      }
    }

    const baseContent = snapshot.baseFiles?.get(entry.oldPath) ?? snapshot.baseFiles?.get(entry.filePath);
    if (baseContent !== undefined && entry.status !== 'added' && entry.baseChanged.length > 0) {
      const parsed = astParser.parseFile(entry.oldPath, baseContent, ext);
      for (const chunk of parsed) {
        if (overlapsAnyHunk(chunk, entry.baseChanged) && chunk.name) {
          addSymbol(entry.oldPath, chunk.name);
        }
      }
    }
  }

  return {
    modifiedSymbols: [...symbols],
    symbolsByFile: new Map([...symbolsByFile].map(([file, names]) => [file, [...names]])),
    headRuleChunks,
    headParsedChunks,
  };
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

export function formatCommentBody(
  issues: ReviewIssue[],
  blastRadius: ImpactedChunk[],
  prNumber: number,
  modifiedSymbols: string[],
  changedFiles: string[],
  riskScore: number,
  llmSkipped = false,
  skippedPaths: Array<{ path: string; reason: string }> = [],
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
            return `${base}\n\n  Suggested fix:\n  \`\`\`ts\n${issue.suggestion.trimEnd()}\n  \`\`\``;
          }
          return base;
        })
        .join('\n')
      : '_No issues detected._';

  const blastLines =
    blastRadius.length > 0
      ? blastRadius
        .map((impact) => {
          const loc = impact.referenceLine ? `${impact.filePath}:${impact.referenceLine}` : impact.filePath;
          const mode = impact.resolution === 'ts-morph' ? 'ts-morph' : 'basic';
          return `- \`${loc}\` :: \`${impact.symbolName}\` (hop ${impact.hopDepth}, ${impact.reason}, ${mode})`;
        })
        .join('\n')
      : '_No downstream dependents found in the index._';

  const uniqueFiles = new Set(blastRadius.map((b) => b.filePath)).size;
  const impactedTests = [...new Set(blastRadius.map((b) => b.filePath).filter(isTestFile))];
  const testLines =
    impactedTests.length > 0
      ? impactedTests.map((t) => `- \`${t}\``).join('\n')
      : '_No impacted test files detected in the index._';

  const riskLabel = riskScore >= 65 ? 'High' : riskScore >= 30 ? 'Moderate' : 'Low';
  const fileCountLabel = blastRadius.length > 0 ? ` · **${uniqueFiles}** affected file(s)` : '';
  const mermaidBlock = buildBlastMermaid(modifiedSymbols, changedFiles, blastRadius);
  const skippedLines =
    skippedPaths.length > 0
      ? [
          '',
          `> **Note:** ${skippedPaths.length} changed file(s) are outside the index: ${skippedPaths
            .slice(0, 5)
            .map((s) => `\`${s.path}\` (${s.reason})`)
            .join(', ')}${skippedPaths.length > 5 ? `, and ${skippedPaths.length - 5} more` : ''}.`,
        ]
      : [];

  return [
    `<!-- cortex-review:pr-${prNumber} -->`,
    `## CORTEX v2.0 Review · Blast Risk Score: **${riskScore}/100** (${riskLabel})${fileCountLabel}`,
    ...(llmSkipped
      ? [
          '',
          '> **Note:** AI summary was skipped due to an LLM error; deterministic AST & rule findings are shown below. Re-run this review to retry AI analysis.',
        ]
      : []),
    ...skippedLines,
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
    `_Generated by CORTEX v2.0 · Indexing skips \`vendor\`, \`build\`, \`public\`, \`assets\`, \`dist\`, \`out\`, and files over ${Math.round(INDEX_MAX_FILE_BYTES / 1000)} KB or ${INDEX_MAX_FILE_LINES.toLocaleString('en-US')} lines._`,
  ].join('\n');
}

export class ReviewService {
  public async reviewPullRequest(
    repositoryId: string,
    prNumber: number,
    diffText: string,
    cortexRc?: CortexRcConfig,
    snapshot?: ReviewSourceSnapshot,
    headSha?: string,
  ): Promise<ReviewResult> {
    let lockKey: string | null = null;
    if (headSha) {
      const existing = await prisma.pRReview.findFirst({
        where: { repositoryId, prNumber, headSha, status: 'completed', llmSkipped: false },
        include: { issues: true },
        orderBy: { createdAt: 'desc' },
      });
      if (existing) {
        const cachedBlastRadius = (
          Array.isArray(existing.blastRadius) ? existing.blastRadius : []
        ) as unknown as ImpactedChunk[];
        const cachedIssues: ReviewIssue[] = existing.issues.map((i) => ({
          filePath: i.filePath,
          lineNumber: i.lineNumber,
          description: i.description,
          severity: i.severity,
        }));
        const cachedRisk =
          existing.riskScore ?? computeBlastRiskScore(cachedBlastRadius, cachedIssues);
        const commentBody = formatCommentBody(
          cachedIssues,
          cachedBlastRadius,
          prNumber,
          existing.changedSymbols ?? [],
          extractChangedFilePaths(diffText),
          cachedRisk,
          false,
        );
        console.log(
          `[Review] PR #${prNumber} (${headSha.slice(0, 7)}) served from cached review ${existing.id} (0 LLM tokens).`,
        );
        return {
          reviewId: existing.id,
          status: 'completed',
          llmSkipped: false,
          riskScore: cachedRisk,
          issues: cachedIssues,
          blastRadius: cachedBlastRadius,
          commentBody,
        };
      }

      const candidateKey = `lock:review:${repositoryId}:${prNumber}:${headSha}`;
      const acquired = await cacheAcquireLock(candidateKey, 120);
      if (!acquired) {
        await new Promise<void>((resolve) => setTimeout(resolve, 2_500));
        const afterWait = await prisma.pRReview.findFirst({
          where: { repositoryId, prNumber, headSha, status: 'completed', llmSkipped: false },
          include: { issues: true },
          orderBy: { createdAt: 'desc' },
        });
        if (afterWait) {
          const cachedBlastRadius = (
            Array.isArray(afterWait.blastRadius) ? afterWait.blastRadius : []
          ) as unknown as ImpactedChunk[];
          const cachedIssues: ReviewIssue[] = afterWait.issues.map((i) => ({
            filePath: i.filePath,
            lineNumber: i.lineNumber,
            description: i.description,
            severity: i.severity,
          }));
          const cachedRisk =
            afterWait.riskScore ?? computeBlastRiskScore(cachedBlastRadius, cachedIssues);
          const commentBody = formatCommentBody(
            cachedIssues,
            cachedBlastRadius,
            prNumber,
            afterWait.changedSymbols ?? [],
            extractChangedFilePaths(diffText),
            cachedRisk,
            false,
          );
          return {
            reviewId: afterWait.id,
            status: 'completed',
            llmSkipped: false,
            riskScore: cachedRisk,
            issues: cachedIssues,
            blastRadius: cachedBlastRadius,
            commentBody,
          };
        }
        console.log(
          `[Review] PR #${prNumber} (${headSha.slice(0, 7)}) already in progress on another worker — skipping duplicate run.`,
        );
        return {
          reviewId: '',
          status: 'completed',
          riskScore: 0,
          issues: [],
          blastRadius: [],
          commentBody: '',
        };
      }
      lockKey = candidateKey;
    }

    const review = await prisma.pRReview.create({
      data: { repositoryId, prNumber, headSha: headSha ?? null, status: 'pending' },
    });

    try {
      const { prunedDiff, keptFiles } = pruneDiffText(diffText);
      const effectiveDiff = prunedDiff || diffText;

      const changedFilePaths = extractChangedFilePaths(effectiveDiff);
      const hasSnapshot = Boolean(
        (snapshot?.headFiles && snapshot.headFiles.size > 0) ||
          (snapshot?.baseFiles && snapshot.baseFiles.size > 0),
      );

      let changedSymbolNames: string[];
      let symbolsByFile: Map<string, string[]> | undefined;
      let headRuleChunks: RuleCheckChunk[] = [];
      let headParsedChunks: Array<{ filePath: string; chunk: CodeChunk }> = [];

      if (hasSnapshot && snapshot) {
        const snap = findModifiedSymbolsFromSnapshots(effectiveDiff, snapshot);
        changedSymbolNames = snap.modifiedSymbols;
        symbolsByFile = snap.symbolsByFile;
        headRuleChunks = snap.headRuleChunks;
        headParsedChunks = snap.headParsedChunks;
      } else {
        changedSymbolNames = await findModifiedSymbolsFromDiff(repositoryId, effectiveDiff);
      }

      const blastRadius = await blastRadiusService.calculateBlastRadius(
        repositoryId,
        changedFilePaths,
        changedSymbolNames,
        symbolsByFile,
      );

      let ruleIssues: ReviewIssue[] = [];
      if (cortexRc?.rules && cortexRc.rules.length > 0 && changedFilePaths.length > 0) {
        if (headRuleChunks.length > 0) {
          ruleIssues = evaluateArchitectureRules(cortexRc, headRuleChunks);
        } else {
          const changedChunks = await prisma.codeChunk.findMany({
            where: { repositoryId, filePath: { in: changedFilePaths } },
            select: { filePath: true, startLine: true, imports: true, resolvedImports: true },
          });
          ruleIssues = evaluateArchitectureRules(cortexRc, changedChunks);
        }
      }

      const onlyNonLogicOrSkipped =
        keptFiles.length === 0 ||
        (keptFiles.every(isNonLogicFile) &&
          changedSymbolNames.length === 0 &&
          blastRadius.length === 0 &&
          ruleIssues.length === 0);

      let llmIssues: ReviewIssue[] = [];
      let llmSkipped = false;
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

        // Build context deterministically from Postgres + PR head AST (zero Pinecone cost on PR path).
        // Match caller chunks by (filePath, symbolName) so both ts-morph and basic blast-radius rows resolve.
        const callerTargets = blastRadius.slice(0, 8);
        const callerRows =
          callerTargets.length > 0
            ? await prisma.codeChunk.findMany({
                where: {
                  repositoryId,
                  OR: callerTargets.map((b) => ({
                    filePath: b.filePath,
                    symbolName: b.symbolName,
                  })),
                },
                select: {
                  filePath: true,
                  startLine: true,
                  endLine: true,
                  content: true,
                  imports: true,
                  calls: true,
                },
                take: 8,
              })
            : [];

        const contextParts = [
          ...callerRows.map((c) => {
            const trimmedCode = c.content.length > 600 ? `${c.content.slice(0, 600)}\n// ...` : c.content;
            return `Caller: ${c.filePath}:${c.startLine}-${c.endLine}\n${trimmedCode}\nImports: ${c.imports.slice(0, 6).join(', ')}\nCalls: ${c.calls.slice(0, 8).join(', ')}`;
          }),
          ...headParsedChunks.slice(0, 4).map(({ filePath, chunk }) => {
            const trimmedCode = chunk.content.length > 600 ? `${chunk.content.slice(0, 600)}\n// ...` : chunk.content;
            return `PR Head Symbol: ${filePath}:${chunk.startLine}-${chunk.endLine} (${chunk.name})\n${trimmedCode}`;
          }),
        ];

        const repositoryContext = contextParts.join('\n\n') || 'No additional caller snippets available.';

        try {
          const reviewTier = selectReviewTier(
            blastRadius.length,
            ruleIssues.length,
            effectiveDiff.length,
          );
          const prompt = buildReviewPrompt({
            diffText: effectiveDiff,
            blastRadiusSummary,
            repositoryContext,
            tier: reviewTier,
          });
          llmIssues = await runReview(prompt);
        } catch (llmErr) {
          // LLM summary is optional on the PR path — deterministic findings still post,
          // and llmSkipped=true prevents caching this partial review as reusable.
          llmSkipped = true;
          console.warn(`[Review] PR #${prNumber} LLM summary skipped: ${(llmErr as Error).message}`);
        }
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

      const riskScore = computeBlastRiskScore(blastRadius, issues);

      await prisma.pRReview.update({
        where: { id: review.id },
        data: {
          status: 'completed',
          llmSkipped,
          ...(headSha ? { headSha } : {}),
          riskScore,
          changedSymbols: changedSymbolNames,
          blastRadius: blastRadius as unknown as object,
        },
      });

      const skippedPaths = changedFilePaths
        .map((filePath) => {
          const content = snapshot?.headFiles?.get(filePath) ?? snapshot?.baseFiles?.get(filePath);
          const reason = getIndexSkipReason(filePath, content);
          return reason ? { path: filePath, reason } : null;
        })
        .filter((entry): entry is { path: string; reason: string } => entry !== null);

      const commentBody = formatCommentBody(
        issues,
        blastRadius,
        prNumber,
        changedSymbolNames,
        changedFilePaths,
        riskScore,
        llmSkipped,
        skippedPaths,
      );
      console.log(`[Review] PR #${prNumber} completed (risk=${riskScore}/100, llmSkipped=${llmSkipped}).`);

      return {
        reviewId: review.id,
        status: 'completed',
        llmSkipped,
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
    } finally {
      if (lockKey) {
        await cacheReleaseLock(lockKey);
      }
    }
  }
}

export const reviewService = new ReviewService();
