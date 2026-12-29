import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';

/**
 * Encrypted, tamper-proof cookies (AES-256-GCM). The session lives entirely in the
 * browser's HttpOnly cookie, so there is no session table and page scripts can't read it.
 */

export interface Session {
  /** GitHub's numeric user ID: unlike the login, it never changes or gets reused. */
  githubUserId: string;
  login: string;
  name: string | null;
  avatarUrl: string;
  /** The user's GitHub token, used only on the server to ask what they can access. */
  token: string;
}

export type CookieKind = 'session' | 'login';

function keyFor(kind: CookieKind, secret: string): Buffer {
  // A separate key per kind means one cookie can never be replayed as the other.
  return Buffer.from(hkdfSync('sha256', secret, 'cortex', `cookie:${kind}`, 32));
}

export function seal(kind: CookieKind, secret: string, data: object, maxAgeMs: number): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', keyFor(kind, secret), iv);
  const text = JSON.stringify({ data, exp: Date.now() + maxAgeMs });
  const body = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64url');
}

/** Returns null for anything expired, altered or sealed with another secret. */
export function unseal<T>(kind: CookieKind, secret: string, value: string | undefined): T | null {
  if (!value) return null;
  try {
    const raw = Buffer.from(value, 'base64url');
    const decipher = createDecipheriv('aes-256-gcm', keyFor(kind, secret), raw.subarray(0, 12), {
      authTagLength: 16,
    });
    decipher.setAuthTag(raw.subarray(12, 28));
    const text = Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString('utf8');
    const { data, exp } = JSON.parse(text) as { data: T; exp: number };
    return exp > Date.now() ? data : null;
  } catch {
    return null;
  }
}

export function readCookie(header: string | undefined, name: string): string | undefined {
  for (const part of (header ?? '').split(';')) {
    const eq = part.indexOf('=');
    if (eq > 0 && part.slice(0, eq).trim() === name) return part.slice(eq + 1).trim();
  }
  return undefined;
}

/** Where to go after sign-in. Only paths on the same site, so links can't redirect elsewhere. */
export function safeNextPath(raw: unknown, origin: string, fallback = '/setup'): string {
  if (typeof raw !== 'string' || !raw.startsWith('/')) return fallback;
  try {
    const url = new URL(raw, origin);
    if (url.origin !== origin || /^\/(login|api)(\/|$)/.test(url.pathname)) return fallback;
    return `${url.pathname}${url.search}`;
  } catch {
    return fallback;
  }
}
