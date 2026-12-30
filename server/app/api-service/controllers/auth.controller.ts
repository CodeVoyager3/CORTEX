import { rememberAccount } from '../../../package/usage/accounts';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import type { CookieOptions, Request, Response } from 'express';
import { env } from '../../../package/config/env';
import { readCookie, safeNextPath, seal, unseal, type Session } from '../../../package/auth/session';
import { authorizeUrl, completeLogin, revokeToken } from '../../../package/github/oauth';
import { SESSION_COOKIE, authDisabled, forgetGithubAccess, getSession, signInConfigured } from '../middleware/auth';

const LOGIN_COOKIE = 'cortex_login';
const LOGIN_TTL_MS = 10 * 60 * 1000;
const SESSION_TTL_MS = 14 * 24 * 60 * 60 * 1000;

interface PendingLogin {
  state: string;
  next: string;
  origin: string;
}

function cookieOptions(origin: string, path: string): CookieOptions {
  return { httpOnly: true, sameSite: 'lax', secure: origin.startsWith('https:'), path };
}

const callbackUrl = (origin: string) => `${origin}/api/auth/callback`;

/**
 * GET /api/auth/login?origin=&next= - sends the browser to GitHub.
 * The site proxies /api, so the cookies set here belong to the site itself.
 */
export function startLogin(req: Request, res: Response): void {
  const origin = String(req.query.origin ?? '').replace(/\/+$/, '');
  if (!env.allowedOrigins.includes(origin)) {
    res.status(400).json({ error: `Add ${origin || 'this site'} to ALLOWED_ORIGINS on the server.` });
    return;
  }
  if (!signInConfigured) {
    res.redirect(`${origin}/login?error=unconfigured`);
    return;
  }
  const pending: PendingLogin = {
    state: randomBytes(24).toString('base64url'),
    next: safeNextPath(req.query.next, origin),
    origin,
  };
  res.cookie(LOGIN_COOKIE, seal('login', env.githubClientSecret!, pending, LOGIN_TTL_MS), {
    ...cookieOptions(origin, '/api/auth'),
    maxAge: LOGIN_TTL_MS,
  });
  res.redirect(authorizeUrl(pending.state, callbackUrl(origin)));
}

function sameState(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/**
 * Where to go when GitHub returns here after an installation rather than a sign-in. That happens
 * when the App has "Request user authorization during installation" on. We never started that
 * sign-in, so its code is ignored; /setup carries on, asking for a sign-in only if needed.
 */
export function installReturnPath(query: Record<string, unknown>): string | null {
  const { installation_id: id, setup_action: action, state } = query;
  if (state) return null;
  const installed = typeof id === 'string' && /^\d{1,20}$/.test(id);
  if (!installed && action !== 'request') return null;
  const params = new URLSearchParams();
  if (installed) params.set('installation_id', id);
  if (action === 'install' || action === 'update' || action === 'request') params.set('setup_action', action);
  return `/setup?${params}`;
}

/** GET /api/auth/callback - GitHub returns here; swaps the one-time code for a session. */
export async function finishLogin(req: Request, res: Response): Promise<void> {
  const setup = installReturnPath(req.query);
  if (setup) {
    res.redirect(setup);
    return;
  }
  const pending = signInConfigured
    ? unseal<PendingLogin>('login', env.githubClientSecret!, readCookie(req.headers.cookie, LOGIN_COOKIE))
    : null;
  if (!pending) {
    // Relative, because without the cookie we don't know which site this came from.
    res.redirect('/login?error=expired');
    return;
  }
  const { origin, next, state } = pending;
  res.clearCookie(LOGIN_COOKIE, cookieOptions(origin, '/api/auth'));

  if (!sameState(String(req.query.state ?? ''), state)) {
    res.redirect(`${origin}/login?error=expired`);
    return;
  }
  if (typeof req.query.code !== 'string') {
    res.redirect(`${origin}/login?error=${req.query.error === 'access_denied' ? 'denied' : 'failed'}`);
    return;
  }

  try {
    const { id, expiresInMs, ...user } = await completeLogin(req.query.code, callbackUrl(origin));
    const session: Session = { githubUserId: id, ...user };
    await rememberAccount(id, user.login);
    // If GitHub expires the token, end the session with it; signing in again is one click.
    const ttl = Math.min(SESSION_TTL_MS, expiresInMs ?? SESSION_TTL_MS);
    forgetGithubAccess(id);
    res.cookie(SESSION_COOKIE, seal('session', env.githubClientSecret!, session, ttl), {
      ...cookieOptions(origin, '/'),
      maxAge: ttl,
    });
    res.redirect(`${origin}${next}`);
  } catch (err) {
    console.error('[auth] GitHub sign-in failed:', (err as Error).message);
    res.redirect(`${origin}/login?error=failed`);
  }
}

/** POST /api/auth/logout */
export function logout(req: Request, res: Response): void {
  const session = getSession(req);
  if (session) {
    forgetGithubAccess(session.githubUserId);
    void revokeToken(session.token);
  }
  res.clearCookie(SESSION_COOKIE, { httpOnly: true, sameSite: 'lax', path: '/' });
  res.json({ ok: true });
}

/** GET /api/me - who is signed in. Never includes the GitHub token. */
export function getMe(req: Request, res: Response): void {
  if (authDisabled) {
    res.json({ user: { id: 'local', login: 'local', name: null, avatarUrl: null } });
    return;
  }
  const session = getSession(req);
  res.json({
    user: session && {
      id: session.githubUserId,
      login: session.login,
      name: session.name,
      avatarUrl: session.avatarUrl,
    },
  });
}
