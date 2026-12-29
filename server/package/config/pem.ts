import { createPrivateKey } from 'node:crypto';

const PEM = /-----BEGIN ((?:RSA )?PRIVATE KEY)-----([\s\S]*?)-----END \1-----/;

/**
 * Hosting dashboards often mangle a multi-line key: line breaks turn into spaces or "\n", or
 * disappear, and lines get indented. The letters are what matters, so put them back in order.
 * Also accepts the whole file encoded as base64.
 */
export function normalizePem(raw: string): string {
  const text = raw.trim().replace(/^(["'])([\s\S]*)\1$/, '$2').replace(/\\r/g, '').replace(/\\n/g, '\n').trim();
  const direct = PEM.exec(text);
  const match = direct ?? PEM.exec(Buffer.from(text, 'base64').toString('utf8'));
  if (!match) return text;
  const body = match[2]!.replace(/\s+/g, '').match(/.{1,64}/g) ?? [];
  return [`-----BEGIN ${match[1]}-----`, ...body, `-----END ${match[1]}-----`].join('\n');
}

export function isReadablePrivateKey(pem: string | undefined): boolean {
  if (!pem) return false;
  try {
    createPrivateKey(pem);
    return true;
  } catch {
    return false;
  }
}
