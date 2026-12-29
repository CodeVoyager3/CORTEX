const key = (userId: string) => `cortex:setup-skipped:${userId}`;

/** Remembers "Not now", so the dashboard never sends the user back to setup by itself. */
export function skipSetup(userId: string): void {
  try {
    localStorage.setItem(key(userId), '1');
  } catch {
    // Storage blocked: they may see setup once more.
  }
}

/** True once per visit, so the dashboard and setup can never send someone back and forth. */
export function claimSetupVisit(userId: string): boolean {
  try {
    const seen = `cortex:setup-visited:${userId}`;
    if (sessionStorage.getItem(seen) !== null) return false;
    sessionStorage.setItem(seen, '1');
    return true;
  } catch {
    return false;
  }
}

export function setupSkipped(userId: string): boolean {
  try {
    return localStorage.getItem(key(userId)) !== null;
  } catch {
    return false;
  }
}
