import { runLlmRouter, type LlmPromptPayload } from './router';

/**
 * LLM layer for codebase chat (Copilot).
 * Structures prompts with static instructions + repository context in `system`
 * for automatic prefix caching, and the dynamic developer question in `user`.
 */

export function buildChatPrompt(question: string, context: string): LlmPromptPayload {
  return {
    tier: 'fast',
    temperature: 0.2,
    system: `You are CORTEX, an expert engineering-intelligence assistant.
Answer the developer's question about their codebase using ONLY the repository context below.
- Cite the relevant file paths when you reference code.
- If the context is insufficient to answer fully, say so and name what is missing.
- Be concise, technical and precise. Use short paragraphs or bullet points.

Repository context:
${context}`,
    user: question,
  };
}

/** Calls the multi-provider LLM router and returns the plain-text answer. */
export async function runChat(prompt: LlmPromptPayload | string): Promise<string> {
  const payload: LlmPromptPayload =
    typeof prompt === 'string'
      ? { tier: 'fast', temperature: 0.2, system: 'You are CORTEX, an engineering assistant.', user: prompt }
      : prompt;

  const answer = await runLlmRouter(payload);
  return answer || 'The model returned an empty answer. Try rephrasing the question.';
}
