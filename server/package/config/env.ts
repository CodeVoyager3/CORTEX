import 'dotenv/config';
import { isReadablePrivateKey, normalizePem } from './pem';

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

function pem(name: string): string | undefined {
  const v = str(name);
  return v ? normalizePem(v) : undefined;
}

export const env = {
  nodeEnv: str('NODE_ENV') ?? 'development',

  apiPort: num('API_PORT', 3001),
  webhookPort: num('WEBHOOK_PORT', 3002),

  databaseUrl: str('DATABASE_URL'),
  redisUrl: str('REDIS_URL') ?? 'redis://localhost:6379',
  upstashRedisRestUrl: str('UPSTASH_REDIS_REST_URL'),
  upstashRedisRestToken: str('UPSTASH_REDIS_REST_TOKEN'),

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

  /** The website, when it was named. The default list above also holds someone else's. */
  siteUrl: str('ALLOWED_ORIGINS')?.split(',').map((o) => o.trim().replace(/\/+$/, '')).find((o) => /^https?:\/\//.test(o)),

  // Bounded zipball indexing limits to avoid OOM crashes on memory-constrained workers (e.g., 512 MB).
  maxIndexFiles: num('MAX_INDEX_FILES', 2_500),
  maxIndexBytes: num('MAX_INDEX_BYTES', 25_000_000),

  // Limits of the Free plan. Off unless asked for, so self-hosted servers have none.
  freeLimits: str('FREE_LIMITS') === 'on',
  /** GitHub names the limits never apply to, such as your own. */
  unlimitedAccounts: new Set(
    (str('UNLIMITED_ACCOUNTS') ?? '').split(',').map((name) => name.trim().toLowerCase()).filter(Boolean),
  ),
  // Payments through Razorpay. The prices are those of the two plans created there.
  razorpayKeyId: str('RAZORPAY_KEY_ID'),
  razorpayKeySecret: str('RAZORPAY_KEY_SECRET'),
  razorpayWebhookSecret: str('RAZORPAY_WEBHOOK_SECRET'),
  razorpayPlans: { INR: str('RAZORPAY_PLAN_PRO_INR'), USD: str('RAZORPAY_PLAN_PRO_USD') },

  /** Size your database plan allows. New repositories are refused from 80% of it. 0: no check. */
  maxDatabaseMb: num('MAX_DATABASE_MB', 0),

  // Precise Python analysis. 'off' matches Python by name, which needs far less memory.
  pythonAnalysis: str('PYTHON_ANALYSIS') === 'off' ? 'off' : 'on',
  pythonAnalysisSeconds: num('PYTHON_ANALYSIS_SECONDS', 300),
  // The same for C and C++, with clangd. It is downloaded on first use unless CLANGD_PATH is set.
  cppAnalysis: str('CPP_ANALYSIS') === 'off' ? 'off' : 'on',
  cppAnalysisSeconds: num('CPP_ANALYSIS_SECONDS', 300),
  clangdPath: str('CLANGD_PATH'),
} as const;

/** Throws a clear error if a required value is absent. */
export function assertPresent(value: string | undefined, name: string): string {
  if (value === undefined) {
    throw new Error(`[config] Missing required environment variable: ${name}`);
  }
  return value;
}

/** False when GITHUB_APP_PRIVATE_KEY is set but isn't a private key, e.g. cut short when pasted. */
export const githubAppKeyReadable = isReadablePrivateKey(env.githubAppPrivateKey);
if (env.githubAppPrivateKey && !githubAppKeyReadable) {
  console.error('[config] GITHUB_APP_PRIVATE_KEY is not a readable private key. Paste the whole .pem file from GitHub.');
}

/** True when GitHub App auth is fully configured (else workers fall back to the PAT). */
export const githubAppConfigured = Boolean(env.githubAppId && env.githubAppPrivateKey);

/** True when Upstash Redis REST cache is configured (else fails open to bounded memory cache). */
export const upstashConfigured = Boolean(env.upstashRedisRestUrl && env.upstashRedisRestToken);

// DATABASE_URL is required by every service that touches Prisma.
assertPresent(env.databaseUrl, 'DATABASE_URL');
