import { env, upstashConfigured } from '../config/env';

/**
 * Zero-dependency Upstash Redis REST client with a bounded, fail-open in-memory
 * fallback so local dev and free-tier deploys work seamlessly with or without
 * UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN.
 */

const REQUEST_TIMEOUT_MS = 1_500;
const MAX_MEMORY_ENTRIES = 500;

interface MemoryEntry {
  value: string;
  expiresAt: number;
}

const memoryCache = new Map<string, MemoryEntry>();

function pruneMemoryIfNeeded(): void {
  const now = Date.now();
  for (const [k, entry] of memoryCache) {
    if (now >= entry.expiresAt) memoryCache.delete(k);
  }
  while (memoryCache.size >= MAX_MEMORY_ENTRIES) {
    const oldestKey = memoryCache.keys().next().value;
    if (oldestKey === undefined) break;
    memoryCache.delete(oldestKey);
  }
}

function getMemory(key: string): string | null {
  const entry = memoryCache.get(key);
  if (!entry) return null;
  if (Date.now() >= entry.expiresAt) {
    memoryCache.delete(key);
    return null;
  }
  return entry.value;
}

function setMemory(key: string, value: string, ttlSeconds: number): void {
  pruneMemoryIfNeeded();
  memoryCache.set(key, {
    value,
    expiresAt: Date.now() + Math.max(1, ttlSeconds) * 1000,
  });
}

async function upstashCommand<T = unknown>(command: Array<string | number>): Promise<T | null> {
  if (!upstashConfigured || !env.upstashRedisRestUrl || !env.upstashRedisRestToken) {
    return null;
  }
  const base = env.upstashRedisRestUrl.replace(/\/+$/, '');
  const res = await fetch(base, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.upstashRedisRestToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(command),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!res.ok) return null;
  const data = (await res.json()) as { result?: T; error?: string };
  if (data.error) return null;
  return data.result ?? null;
}

async function upstashPipeline(commands: Array<Array<string | number>>): Promise<Array<{ result?: unknown; error?: string }> | null> {
  if (!upstashConfigured || !env.upstashRedisRestUrl || !env.upstashRedisRestToken) {
    return null;
  }
  const base = env.upstashRedisRestUrl.replace(/\/+$/, '');
  const res = await fetch(`${base}/pipeline`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.upstashRedisRestToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(commands),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!res.ok) return null;
  const data = (await res.json()) as Array<{ result?: unknown; error?: string }>;
  return Array.isArray(data) ? data : null;
}

export async function cacheGetJson<T>(key: string): Promise<T | null> {
  if (upstashConfigured) {
    try {
      const raw = await upstashCommand<string | null>(['GET', key]);
      if (typeof raw === 'string') {
        return JSON.parse(raw) as T;
      }
      return null;
    } catch {
      // Fail open to memory fallback
    }
  }
  const mem = getMemory(key);
  if (mem === null) return null;
  try {
    return JSON.parse(mem) as T;
  } catch {
    return null;
  }
}

export async function cacheSetJson(key: string, value: unknown, ttlSeconds: number): Promise<void> {
  const serialized = JSON.stringify(value);
  const ttl = Math.max(1, Math.ceil(ttlSeconds));
  setMemory(key, serialized, ttl);

  if (upstashConfigured) {
    try {
      await upstashCommand(['SET', key, serialized, 'EX', ttl]);
    } catch {
      // Fail open silently
    }
  }
}

export async function cacheIncrByWithTtl(
  key: string,
  delta: number,
  ttlSeconds: number,
): Promise<number> {
  const ttl = Math.max(1, Math.ceil(ttlSeconds));

  if (upstashConfigured) {
    try {
      const results = await upstashPipeline([
        ['INCRBY', key, delta],
        ['EXPIRE', key, ttl, 'NX'],
      ]);
      const count = Number(results?.[0]?.result);
      if (Number.isFinite(count)) return count;
    } catch {
      // Fail open to memory fallback
    }
  }

  const existing = memoryCache.get(key);
  const now = Date.now();
  if (!existing || now >= existing.expiresAt) {
    pruneMemoryIfNeeded();
    memoryCache.set(key, {
      value: String(delta),
      expiresAt: now + ttl * 1000,
    });
    return delta;
  }
  const next = (Number(existing.value) || 0) + delta;
  existing.value = String(next);
  return next;
}

export async function cacheAcquireLock(key: string, ttlSeconds: number): Promise<boolean> {
  const ttl = Math.max(1, Math.ceil(ttlSeconds));

  if (upstashConfigured) {
    try {
      const result = await upstashCommand<string | null>(['SET', key, '1', 'NX', 'EX', ttl]);
      if (result === 'OK') {
        setMemory(key, '1', ttl);
        return true;
      }
      return false;
    } catch {
      // Fail open to memory fallback
    }
  }

  const existing = getMemory(key);
  if (existing !== null) return false;
  setMemory(key, '1', ttl);
  return true;
}

export async function cacheReleaseLock(key: string): Promise<void> {
  memoryCache.delete(key);
  if (upstashConfigured) {
    try {
      await upstashCommand(['DEL', key]);
    } catch {
      // Fail open silently
    }
  }
}

export async function cachePing(): Promise<boolean> {
  if (!upstashConfigured) return true;
  try {
    const result = await upstashCommand<string>(['PING']);
    return result === 'PONG';
  } catch {
    return false;
  }
}

export function resetMemoryCache(): void {
  memoryCache.clear();
}
