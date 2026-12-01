import { runLlmRouter, type LlmPromptPayload } from './router';

/**
 * LLM layer for PR review. Structures static instructions + AST blast-radius/context
 * in `system` for automatic prefix caching, and places the pruned PR diff in `user`.
 */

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
}

export function buildReviewPrompt({
  diffText,
  blastRadiusSummary,
  repositoryContext,
}: ReviewPromptInput): LlmPromptPayload {
  return {
    tier: 'deep',
    temperature: 0,
    jsonMode: true,
    system: `You are an expert code reviewer. Analyze the PR diff using the provided AST blast radius and repository context.
Pay particular attention to downstream callers and flag issues that could break dependent consumers.
Return ONLY a valid JSON object matching this schema:
{ "issues": [{ "filePath": "string", "lineNumber": number, "description": "string", "severity": "low" | "medium" | "high" | "critical", "suggestion": "optional replacement line(s) for GitHub suggestion block" }] }

Downstream Blast Radius:
${blastRadiusSummary}

Repository Context:
${repositoryContext}`,
    user: `PR Diff:\n${diffText}`,
  };
}

/** Calls the multi-provider LLM router and returns the parsed issue list. */
export async function runReview(prompt: LlmPromptPayload | string): Promise<ReviewIssue[]> {
  const payload: LlmPromptPayload =
    typeof prompt === 'string'
      ? { tier: 'deep', temperature: 0, jsonMode: true, system: 'You are an expert code reviewer.', user: prompt }
      : prompt;

  const text = (await runLlmRouter(payload)) || '{"issues":[]}';
  const parsed = JSON.parse(text) as { issues?: ReviewIssue[] };
  return Array.isArray(parsed.issues) ? parsed.issues : [];
}
