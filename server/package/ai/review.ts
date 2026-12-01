import { Groq } from 'groq-sdk';
import { env, assertPresent } from '../config/env';

/**
 * LLM layer for PR review. Uses Groq for fast reviews and optionally falls back
 * to Gemini 2.5 Flash for oversized diffs (> ~25k tokens) when GEMINI_API_KEY is set.
 */

export interface ReviewIssue {
  filePath: string;
  lineNumber: number;
  description: string;
  severity: 'low' | 'medium' | 'high' | 'critical' | string;
  suggestion?: string;
}

const groq = new Groq({ apiKey: assertPresent(env.groqApiKey, 'GROQ_API_KEY') });

export interface ReviewPromptInput {
  diffText: string;
  blastRadiusSummary: string;
  repositoryContext: string;
}

export function buildReviewPrompt({
  diffText,
  blastRadiusSummary,
  repositoryContext,
}: ReviewPromptInput): string {
  return `
        You are an expert code reviewer. Analyze the following PR diff using the provided repository context.
        Pay particular attention to the downstream blast radius below and flag any issues that could break dependent consumers.
        Return ONLY a valid JSON object matching this schema: 
        { "issues": [{ "filePath": "string", "lineNumber": number, "description": "string", "severity": "low" | "medium" | "high" | "critical", "suggestion": "optional replacement line(s) for GitHub suggestion block" }] }

        Downstream Blast Radius:
        ${blastRadiusSummary}

        Repository Context:
        ${repositoryContext}

        PR Diff:
        ${diffText}
      `;
}

async function runGeminiFlashReview(prompt: string): Promise<ReviewIssue[]> {
  const apiKey = env.geminiApiKey;
  if (!apiKey) return [];

  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0,
        responseMimeType: 'application/json',
      },
    }),
  });

  if (!res.ok) {
    throw new Error(`Gemini API returned ${res.status}`);
  }

  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text || '{"issues":[]}';
  const parsed = JSON.parse(text) as { issues?: ReviewIssue[] };
  return Array.isArray(parsed.issues) ? parsed.issues : [];
}

/** Calls the review model and returns the parsed issue list (empty on no issues). */
export async function runReview(prompt: string): Promise<ReviewIssue[]> {
  if (prompt.length > 90_000 && env.geminiApiKey) {
    try {
      return await runGeminiFlashReview(prompt);
    } catch (err) {
      console.warn('[ai/review] Gemini fallback failed, falling back to Groq:', (err as Error).message);
    }
  }

  const completion = await groq.chat.completions.create({
    messages: [{ role: 'user', content: prompt }],
    model: env.groqModel,
    temperature: 0,
    response_format: { type: 'json_object' },
  });

  const text = completion.choices[0]?.message?.content || '{"issues":[]}';
  const parsed = JSON.parse(text) as { issues?: ReviewIssue[] };
  return Array.isArray(parsed.issues) ? parsed.issues : [];
}
