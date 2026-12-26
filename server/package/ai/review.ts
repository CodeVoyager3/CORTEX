import { runLlmRouter, type LlmPromptPayload, type LlmTier } from './router';

/**
 * LLM layer for PR review. Keeps `system` strictly static so every PR across every
 * repo hits automatic prefix prompt caching (e.g. Groq's 50% cached-input discount),
 * and places dynamic blast-radius, context, and capped diff inside `user`.
 */

export const DEFAULT_MAX_REVIEW_DIFF_CHARS = 12_000;

const STATIC_REVIEW_SYSTEM_PROMPT = `You are an expert code reviewer. Analyze the PR diff using the provided AST blast radius and repository context.
Pay particular attention to downstream callers and flag issues that could break dependent consumers.
Return ONLY a valid JSON object matching this schema:
{ "issues": [{ "filePath": "string", "lineNumber": number, "description": "string", "severity": "low" | "medium" | "high" | "critical", "suggestion": "optional replacement line(s) for GitHub suggestion block" }] }`;

export interface ReviewIssue {
  filePath: string;
  lineNumber: number;
  description: string;
  severity: 'low' | 'medium' | 'high' | 'critical' | string;
  suggestion?: string;
}

export interface ReviewPromptInput {
  diffText: string;
  blastRadiusSummary: string;
  repositoryContext: string;
  tier?: LlmTier;
  maxTokens?: number;
}

export function capDiffForReview(
  diffText: string,
  maxChars = DEFAULT_MAX_REVIEW_DIFF_CHARS,
): string {
  if (diffText.length <= maxChars) return diffText;
  let cut = diffText.slice(0, maxChars);
  const lastNewline = cut.lastIndexOf('\n');
  if (lastNewline > maxChars * 0.7) {
    cut = cut.slice(0, lastNewline);
  }
  return `${cut}\n\n[... diff truncated to ${maxChars} chars for token budget ...]`;
}

export function selectReviewTier(
  blastCount: number,
  ruleIssueCount: number,
  diffChars: number,
): LlmTier {
  if (blastCount >= 3 || ruleIssueCount > 0 || diffChars >= 6_000) {
    return 'deep';
  }
  return 'medium';
}

export function buildReviewPrompt({
  diffText,
  blastRadiusSummary,
  repositoryContext,
  tier,
  maxTokens,
}: ReviewPromptInput): LlmPromptPayload {
  const cappedDiff = capDiffForReview(diffText);
  return {
    tier: tier ?? 'deep',
    temperature: 0,
    jsonMode: true,
    maxTokens: maxTokens ?? 2000,
    reasoningEffort: 'low',
    system: STATIC_REVIEW_SYSTEM_PROMPT,
    user: [
      'Downstream Blast Radius:',
      blastRadiusSummary,
      '',
      'Repository Context:',
      repositoryContext,
      '',
      'PR Diff:',
      cappedDiff,
    ].join('\n'),
  };
}

/** Calls the multi-provider LLM router and returns the parsed issue list. */
export async function runReview(prompt: LlmPromptPayload | string): Promise<ReviewIssue[]> {
  const payload: LlmPromptPayload =
    typeof prompt === 'string'
      ? {
          tier: 'deep',
          temperature: 0,
          jsonMode: true,
          maxTokens: 2000,
          reasoningEffort: 'low',
          system: STATIC_REVIEW_SYSTEM_PROMPT,
          user: prompt,
        }
      : prompt;

  const text = (await runLlmRouter(payload)) || '{"issues":[]}';
  const parsed = JSON.parse(text) as { issues?: ReviewIssue[] };
  return Array.isArray(parsed.issues) ? parsed.issues : [];
}
