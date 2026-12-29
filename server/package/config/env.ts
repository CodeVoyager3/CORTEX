import 'dotenv/config';

/**
 * Centralized, validated environment config — the single source of truth for
 * every service. Each process reads config from here instead of scattering
 * `process.env` access across modules, so missing/invalid vars fail fast with
 * a clear message instead of causing obscure runtime errors deep in a worker.
 */

function str(name: string): string | undefined {
  let v = process.env[name];
  if (v === undefined || v.trim() === '') return undefined;
  v = v.trim();
  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
    v = v.slice(1, -1).trim();
  }
  return v !== '' ? v : undefined;
}

function num(name: string, fallback: number): number {
  const v = str(name);
  if (v === undefined) return fallback;
  const parsed = Number(v);
  return Number.isFinite(parsed) ? parsed : fallback;
}

/** PEM private keys are commonly stored in .env with literal `\n` sequences. */
function pem(name: string): string | undefined {
  let v = process.env[name];
  if (v === undefined || v.trim() === '') return undefined;
  v = v.trim();
  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
    v = v.slice(1, -1).trim();
  }
  return v ? v.replace(/\\n/g, '\n').trim() : undefined;
}

export const env = {
  nodeEnv: str('NODE_ENV') ?? 'development',

  apiPort: num('API_PORT', 3001),
  webhookPort: num('WEBHOOK_PORT', 3002),

  databaseUrl: str('DATABASE_URL'),
  redisUrl: str('REDIS_URL') ?? 'redis://localhost:6379',
  upstashRedisRestUrl: str('UPSTASH_REDIS_REST_URL'),
  upstashRedisRestToken: str('UPSTASH_REDIS_REST_TOKEN'),
  groqTpmLimit: num('GROQ_TPM_LIMIT', 6_500),

  pineconeApiKey: str('PINECONE_API_KEY'),
  pineconeIndex: str('PINECONE_INDEX') ?? 'cortex-index',

  groqApiKey: str('GROQ_API_KEY'),
  groqModel: str('GROQ_MODEL') ?? 'openai/gpt-oss-120b',
  groqMediumModel: str('GROQ_MEDIUM_MODEL') ?? 'openai/gpt-oss-20b',
  groqFastModel: str('GROQ_FAST_MODEL') ?? 'llama-3.1-8b-instant',
  geminiApiKey: str('GEMINI_API_KEY'),
  cfAccountId: str('CLOUDFLARE_ACCOUNT_ID'),
  cfApiToken: str('CLOUDFLARE_API_TOKEN'),
  cfModel: str('CLOUDFLARE_AI_MODEL') ?? '@cf/meta/llama-3.1-8b-instruct',

  githubWebhookSecret: str('GITHUB_WEBHOOK_SECRET'),
  // Static PAT — used as a fallback when GitHub App credentials are not configured.
  githubToken: str('GITHUB_TOKEN'),
  // GitHub App credentials (preferred in production).
  githubAppId: str('GITHUB_APP_ID'),
  githubAppPrivateKey: pem('GITHUB_APP_PRIVATE_KEY'),
  githubAppSlug: str('GITHUB_APP_SLUG'),
  // Sign-in. The secret also encrypts session cookies, so replacing it signs everyone out.
  githubClientId: str('GITHUB_APP_CLIENT_ID'),
  githubClientSecret: str('GITHUB_APP_CLIENT_SECRET'),
  authDisabled: str('AUTH_DISABLED') === 'true',

  allowedOrigins: (str('ALLOWED_ORIGINS') ?? 'http://localhost:3000,https://cortex-ten-umber.vercel.app')
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean),

  // Bounded zipball indexing limits to avoid OOM crashes on memory-constrained workers (e.g., 512 MB).
  maxIndexFiles: num('MAX_INDEX_FILES', 2_500),
  maxIndexBytes: num('MAX_INDEX_BYTES', 25_000_000),
} as const;

/** Throws a clear error if a required value is absent. */
export function assertPresent(value: string | undefined, name: string): string {
  if (value === undefined) {
    throw new Error(`[config] Missing required environment variable: ${name}`);
  }
  return value;
}

/** True when GitHub App auth is fully configured (else workers fall back to the PAT). */
export const githubAppConfigured = Boolean(env.githubAppId && env.githubAppPrivateKey);

/** True when Upstash Redis REST cache is configured (else fails open to bounded memory cache). */
export const upstashConfigured = Boolean(env.upstashRedisRestUrl && env.upstashRedisRestToken);

// DATABASE_URL is required by every service that touches Prisma.
assertPresent(env.databaseUrl, 'DATABASE_URL');
