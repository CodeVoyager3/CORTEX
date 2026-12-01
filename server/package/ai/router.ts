import { Groq } from 'groq-sdk';
import { env } from '../config/env';

export type LlmTier = 'fast' | 'deep';

export interface LlmPromptPayload {
  system: string;
  user: string;
  tier?: LlmTier;
  temperature?: number;
  jsonMode?: boolean;
}

let groqClient: Groq | null = null;

function getGroq(): Groq | null {
  if (!env.groqApiKey) return null;
  if (!groqClient) {
    groqClient = new Groq({ apiKey: env.groqApiKey });
  }
  return groqClient;
}

async function callGroq(
  model: string,
  payload: LlmPromptPayload,
): Promise<string> {
  const groq = getGroq();
  if (!groq) throw new Error('GROQ_API_KEY not configured');

  const completion = await groq.chat.completions.create({
    messages: [
      { role: 'system', content: payload.system },
      { role: 'user', content: payload.user },
    ],
    model,
    temperature: payload.temperature ?? 0.2,
    ...(payload.jsonMode ? { response_format: { type: 'json_object' } } : {}),
  });

  return completion.choices[0]?.message?.content?.trim() ?? '';
}

async function callCloudflareWorkersAi(payload: LlmPromptPayload): Promise<string> {
  if (!env.cfAccountId || !env.cfApiToken) {
    throw new Error('Cloudflare Workers AI not configured');
  }

  const url = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(env.cfAccountId)}/ai/run/${env.cfModel}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.cfApiToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      messages: [
        { role: 'system', content: payload.system },
        { role: 'user', content: payload.user },
      ],
    }),
  });

  if (!res.ok) {
    throw new Error(`Cloudflare AI returned ${res.status}`);
  }

  const data = (await res.json()) as { result?: { response?: string } };
  return data.result?.response?.trim() ?? '';
}

async function callGeminiFlash(payload: LlmPromptPayload): Promise<string> {
  if (!env.geminiApiKey) {
    throw new Error('GEMINI_API_KEY not configured');
  }

  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(env.geminiApiKey)}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: payload.system }] },
      contents: [{ role: 'user', parts: [{ text: payload.user }] }],
      generationConfig: {
        temperature: payload.temperature ?? 0.2,
        ...(payload.jsonMode ? { responseMimeType: 'application/json' } : {}),
      },
    }),
  });

  if (!res.ok) {
    throw new Error(`Gemini API returned ${res.status}`);
  }

  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  return data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() ?? '';
}

/**
 * Multi-provider free-tier LLM router:
 * - Oversized prompts (> 80k chars) route straight to Gemini 2.5 Flash (1M context) if available.
 * - `fast` tier tries Groq fast model (8B) -> Cloudflare Workers AI -> Groq deep model -> Gemini Flash.
 * - `deep` tier tries Groq deep model (70B/120B) -> Gemini Flash -> Groq fast model.
 */
export async function runLlmRouter(payload: LlmPromptPayload): Promise<string> {
  const totalChars = payload.system.length + payload.user.length;
  const tier = payload.tier ?? 'deep';

  const attempts: Array<{ name: string; run: () => Promise<string> }> = [];

  if (totalChars > 80_000 && env.geminiApiKey) {
    attempts.push({ name: 'gemini-flash-large', run: () => callGeminiFlash(payload) });
  }

  if (tier === 'fast') {
    if (env.groqApiKey) {
      attempts.push({ name: 'groq-fast', run: () => callGroq(env.groqFastModel, payload) });
    }
    if (env.cfAccountId && env.cfApiToken) {
      attempts.push({ name: 'cloudflare-ai', run: () => callCloudflareWorkersAi(payload) });
    }
    if (env.groqApiKey) {
      attempts.push({ name: 'groq-deep', run: () => callGroq(env.groqModel, payload) });
    }
    if (env.geminiApiKey) {
      attempts.push({ name: 'gemini-flash', run: () => callGeminiFlash(payload) });
    }
  } else {
    if (env.groqApiKey) {
      attempts.push({ name: 'groq-deep', run: () => callGroq(env.groqModel, payload) });
    }
    if (env.geminiApiKey) {
      attempts.push({ name: 'gemini-flash', run: () => callGeminiFlash(payload) });
    }
    if (env.groqApiKey) {
      attempts.push({ name: 'groq-fast', run: () => callGroq(env.groqFastModel, payload) });
    }
    if (env.cfAccountId && env.cfApiToken) {
      attempts.push({ name: 'cloudflare-ai', run: () => callCloudflareWorkersAi(payload) });
    }
  }

  if (attempts.length === 0) {
    throw new Error('No LLM provider configured (set GROQ_API_KEY, GEMINI_API_KEY, or CLOUDFLARE_API_TOKEN)');
  }

  let lastError: unknown;
  for (const attempt of attempts) {
    try {
      const text = await attempt.run();
      if (text) return text;
    } catch (err) {
      lastError = err;
      console.warn(`[ai/router] Provider ${attempt.name} failed:`, (err as Error).message);
    }
  }

  throw lastError instanceof Error ? lastError : new Error('All LLM providers failed');
}
