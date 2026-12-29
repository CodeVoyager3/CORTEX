const key = (userId: string) => `cortex:setup-skipped:${userId}`;

/** Remembers "Not now", so the dashboard never sends the user back to setup by itself. */
export function skipSetup(userId: string): void {
  try {
    localStorage.setItem(key(userId), '1');
  } catch {
    // Storage blocked: they may see setup once more.
  }
}

export function setupSkipped(userId: string): boolean {
  try {
    return localStorage.getItem(key(userId)) !== null;
  } catch {
    return false;
  }
}
