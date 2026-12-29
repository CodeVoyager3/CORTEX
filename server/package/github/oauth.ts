import { env } from '../config/env';

/** GitHub App user sign-in ("web application flow"). */

const TIMEOUT_MS = 10_000;

export interface GithubLogin {
  id: string;
  login: string;
  name: string | null;
  avatarUrl: string;
  token: string;
  /** Set when the App expires user tokens. */
  expiresInMs: number | null;
}

export function authorizeUrl(state: string, redirectUri: string): string {
  const url = new URL('https://github.com/login/oauth/authorize');
  url.searchParams.set('client_id', env.githubClientId ?? '');
  url.searchParams.set('redirect_uri', redirectUri);
  url.searchParams.set('state', state);
  return url.toString();
}

export async function completeLogin(code: string, redirectUri: string): Promise<GithubLogin> {
  const res = await fetch('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({
      client_id: env.githubClientId,
      client_secret: env.githubClientSecret,
      code,
      redirect_uri: redirectUri,
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const grant = (await res.json()) as { access_token?: string; expires_in?: number; error?: string };
  if (!grant.access_token) throw new Error(`token exchange failed: ${grant.error ?? res.status}`);

  const userRes = await fetch('https://api.github.com/user', {
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${grant.access_token}`,
      'User-Agent': 'cortex',
    },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!userRes.ok) throw new Error(`could not read GitHub user: ${userRes.status}`);
  const user = (await userRes.json()) as {
    id: number;
    login: string;
    name: string | null;
    avatar_url: string;
  };
  return {
    id: String(user.id),
    login: user.login,
    name: user.name,
    avatarUrl: user.avatar_url,
    token: grant.access_token,
    expiresInMs: grant.expires_in ? grant.expires_in * 1000 : null,
  };
}

/** Best effort: signing out also cancels the token on GitHub's side. */
export async function revokeToken(token: string): Promise<void> {
  const basic = Buffer.from(`${env.githubClientId}:${env.githubClientSecret}`).toString('base64');
  await fetch(`https://api.github.com/applications/${env.githubClientId}/token`, {
    method: 'DELETE',
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Basic ${basic}`,
      'Content-Type': 'application/json',
      'User-Agent': 'cortex',
    },
    body: JSON.stringify({ access_token: token }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  }).catch(() => undefined);
}
