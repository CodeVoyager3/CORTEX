/** Where to go after sign-in. Only same-site paths are honoured, so links can't redirect elsewhere. */
export function safeNextPath(raw: string | null, fallback = '/setup'): string {
  if (!raw) return fallback;
  try {
    const url = new URL(raw, window.location.origin);
    if (url.origin !== window.location.origin || url.pathname.startsWith('/login')) return fallback;
    return `${url.pathname}${url.search}`;
  } catch {
    return fallback;
  }
}
