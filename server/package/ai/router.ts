import { Groq } from 'groq-sdk';
import { env } from '../config/env';
import { cacheGetJson, cacheIncrByWithTtl, cacheSetJson } from '../cache/redis';

export type LlmTier = 'fast' | 'medium' | 'deep';

export interface LlmPromptPayload {
  system: string;
  user: string;
  tier?: LlmTier;
  temperature?: number;
  jsonMode?: boolean;
  maxTokens?: number;
  reasoningEffort?: 'none' | 'default' | 'low' | 'medium' | 'high';
}

const DEFAULT_MAX_TOKENS = 1024;
const providerCooldowns = new Map<string, number>();

export function estimatePromptTokens(payload: LlmPromptPayload): number {
  return Math.ceil((payload.system.length + payload.user.length) / 4) + (payload.maxTokens ?? DEFAULT_MAX_TOKENS);
}

export function parseRetryAfterMs(err: unknown, fallbackMs = 30_000): number {
  const e = err as {
    headers?: { get?: (name: string) => string | null | undefined; [k: string]: unknown };
    response?: { headers?: { get?: (name: string) => string | null | undefined; [k: string]: unknown } };
  } | null;

  const raw =
    e?.headers?.get?.('retry-after') ??
    e?.headers?.['retry-after'] ??
    e?.response?.headers?.get?.('retry-after') ??
    e?.response?.headers?.['retry-after'];

  if (typeof raw === 'string' && raw.trim()) {
    const trimmed = raw.trim();
    const numeric = Number(trimmed);
    if (Number.isFinite(numeric) && numeric >= 0) {
      return Math.min(120_000, Math.max(1_000, Math.ceil(numeric * 1000)));
    }
    const parsedDate = Date.parse(trimmed);
    if (Number.isFinite(parsedDate)) {
      const delta = parsedDate - Date.now();
      return Math.min(120_000, Math.max(1_000, delta));
    }
  } else if (typeof raw === 'number' && Number.isFinite(raw) && raw >= 0) {
    return Math.min(120_000, Math.max(1_000, Math.ceil(raw * 1000)));
  }

  return fallbackMs;
}

export function isProviderOnCooldown(provider: string, now = Date.now()): boolean {
  const until = providerCooldowns.get(provider);
  if (!until) return false;
  if (now >= until) {
    providerCooldowns.delete(provider);
    return false;
  }
  return true;
}

export function tripProviderCooldown(provider: string, durationMs: number, now = Date.now()): void {
  const clamped = Math.min(120_000, Math.max(1_000, durationMs));
  providerCooldowns.set(provider, now + clamped);
}

export function resetProviderCooldowns(): void {
  providerCooldowns.clear();
}

function getErrorStatus(err: unknown): number | undefined {
  const e = err as { status?: number; response?: { status?: number }; message?: string } | null;
  if (typeof e?.status === 'number') return e.status;
  if (typeof e?.response?.status === 'number') return e.response.status;
  if (typeof e?.message === 'string') {
    const match = e.message.match(/returned (429|503)\b/);
    if (match) return Number(match[1]);
  }
  return undefined;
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
    max_completion_tokens: payload.maxTokens ?? DEFAULT_MAX_TOKENS,
    ...(payload.reasoningEffort && model.includes('gpt-oss')
      ? { reasoning_effort: payload.reasoningEffort }
      : {}),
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
      max_tokens: payload.maxTokens ?? DEFAULT_MAX_TOKENS,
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
        maxOutputTokens: payload.maxTokens ?? DEFAULT_MAX_TOKENS,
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
 * Multi-provider free-tier LLM router with cooldown circuit breaker:
 * - Oversized prompts (> 80k chars) route straight to Gemini 2.5 Flash (1M context) if available.
 * - `fast` tier: Groq fast (8B) -> Cloudflare AI -> Groq deep -> Gemini Flash.
 * - `medium` tier: Groq medium (gpt-oss-20b) -> Gemini Flash -> Groq fast -> Cloudflare AI -> Groq deep.
 * - `deep` tier: Groq deep (gpt-oss-120b) -> Gemini Flash -> Groq medium -> Groq fast -> Cloudflare AI.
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
  } else if (tier === 'medium') {
    if (env.groqApiKey) {
      attempts.push({ name: 'groq-medium', run: () => callGroq(env.groqMediumModel, payload) });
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
    if (env.groqApiKey) {
      attempts.push({ name: 'groq-deep', run: () => callGroq(env.groqModel, payload) });
    }
  } else {
    if (env.groqApiKey) {
      attempts.push({ name: 'groq-deep', run: () => callGroq(env.groqModel, payload) });
    }
    if (env.geminiApiKey) {
      attempts.push({ name: 'gemini-flash', run: () => callGeminiFlash(payload) });
    }
    if (env.groqApiKey) {
      attempts.push({ name: 'groq-medium', run: () => callGroq(env.groqMediumModel, payload) });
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

  const now = Date.now();
  const cooldownStates = await Promise.all(
    attempts.map(async (attempt) => {
      if (isProviderOnCooldown(attempt.name, now)) {
        return { attempt, cooling: true, until: providerCooldowns.get(attempt.name) ?? now + 10_000 };
      }
      const distUntil = await cacheGetJson<number>(`cb:${attempt.name}`);
      if (typeof distUntil === 'number' && distUntil > now) {
        tripProviderCooldown(attempt.name, distUntil - now, now);
        return { attempt, cooling: true, until: distUntil };
      }
      return { attempt, cooling: false, until: 0 };
    }),
  );

  const ready = cooldownStates.filter((s) => !s.cooling).map((s) => s.attempt);
  const cooling = cooldownStates
    .filter((s) => s.cooling)
    .sort((a, b) => a.until - b.until)
    .map((s) => s.attempt);

  // If every provider is cooling down, still try the earliest-expiring one to avoid deadlocking.
  const queue = ready.length > 0 ? ready : cooling.slice(0, 1);

  const estimatedTokens = estimatePromptTokens(payload);
  const minuteBucket = Math.floor(now / 60_000);
  const tpmKey = `groq:tpm:${minuteBucket}`;

  let lastError: unknown;
  for (let i = 0; i < queue.length; i += 1) {
    const attempt = queue[i]!;
    const isGroq = attempt.name.startsWith('groq-');
    const hasNonGroqFallback = queue.slice(i + 1).some((next) => !next.name.startsWith('groq-'));

    if (isGroq && hasNonGroqFallback) {
      const currentTpm = (await cacheGetJson<number>(tpmKey)) ?? 0;
      if (currentTpm + estimatedTokens > env.groqTpmLimit) {
        console.warn(
          `[ai/router] Proactive TPM bypass for ${attempt.name} (${currentTpm}+${estimatedTokens} > ${env.groqTpmLimit})`,
        );
        continue;
      }
    }

    try {
      const text = await attempt.run();
      if (text) {
        if (isGroq) {
          void cacheIncrByWithTtl(tpmKey, estimatedTokens, 70);
        }
        return text;
      }
      console.warn(`[ai/router] Provider ${attempt.name} returned empty content`);
    } catch (err) {
      lastError = err;
      const status = getErrorStatus(err);
      if (status === 429 || status === 503) {
        const cooldownMs = parseRetryAfterMs(err, status === 429 ? 30_000 : 15_000);
        tripProviderCooldown(attempt.name, cooldownMs);
        void cacheSetJson(`cb:${attempt.name}`, Date.now() + cooldownMs, Math.ceil(cooldownMs / 1000));
        console.warn(
          `[ai/router] Provider ${attempt.name} cooled down for ${Math.round(cooldownMs / 1000)}s (HTTP ${status})`,
        );
      } else {
        console.warn(`[ai/router] Provider ${attempt.name} failed:`, (err as Error).message);
      }
    }
  }

  throw lastError instanceof Error ? lastError : new Error('All LLM providers failed');
}
