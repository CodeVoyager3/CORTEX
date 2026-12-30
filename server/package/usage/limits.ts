/**
 * What the Free plan is meant to include. The only place these numbers are set.
 *
 * They are shown on the usage page so real use can be compared with them, and nothing enforces
 * them yet. Turn `LIMITS_ENFORCED` on only together with code that checks them.
 */
export const FREE_LIMITS = {
  repositories: 3,
  storageBytes: 50_000_000,
  pullRequests: 50,
} as const;

export const LIMITS_ENFORCED = false;
