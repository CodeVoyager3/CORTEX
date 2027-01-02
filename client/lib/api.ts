/**
 * Typed client for the CORTEX API.
 *
 * Paths are same-origin: next.config.ts forwards /api to NEXT_PUBLIC_API_URL, which
 * lets the browser send the sign-in cookie without any cross-site exceptions.
 */

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface QueueCounts {
  waiting: number;
  active: number;
  completed: number;
  failed: number;
}

export interface HealthInfo {
  ok: boolean;
  database: boolean;
  redis: boolean;
  githubConfigured: boolean;
  queues: { rag: QueueCounts | null; review: QueueCounts | null } | null;
}

export interface StatsInfo {
  totalRepos: number;
  totalReviews: number;
  totalIssues: number;
  criticalIssues: number;
  filesIndexed: number;
  chunks: number;
  relationships: number;
  installations: number;
}

export interface ApiRepo {
  id: string;
  owner: string;
  name: string;
  lastIndexedSha: string | null;
  /** What the queue is doing with a repository that hasn't been read yet. */
  readState?: 'waiting' | 'active' | 'failed' | null;
  /** Set when its newest code doesn't fit the account's storage. */
  neededBytes?: number | null;
  installationId: string | null;
  isPublicDemo?: boolean;
  fileCount: number;
  chunkCount: number;
  edgeCount?: number;
  reviewCount: number;
}

export interface RepoIssue {
  id: string;
  reviewId: string;
  filePath: string;
  lineNumber: number;
  description: string;
  severity: string;
}

export interface RepoReview {
  id: string;
  repositoryId: string;
  prNumber: number;
  status: string;
  createdAt: string;
  issues: RepoIssue[];
}

export interface SampleChunk {
  id: string;
  filePath: string;
  symbolName: string;
  nodeType: string;
}

export interface RepoDetailRepo {
  id: string;
  owner: string;
  name: string;
  lastIndexedSha: string | null;
  installationId?: string | null;
  chunks: SampleChunk[];
}

export interface RepoDetail {
  repo: RepoDetailRepo;
  reviews: RepoReview[];
}

export interface JobInfo {
  id: string;
  queue: string;
  name: string;
  state: 'waiting' | 'active' | 'completed' | 'failed' | 'delayed' | 'prioritized' | string;
  progress: number | object;
  failedReason: string | null;
  returnValue: unknown;
}

export interface DependencyMatch {
  repositoryId: string;
  repository: string;
  filePath: string;
  nodeType: string;
  startLine?: number;
  endLine?: number;
  content?: string;
}

export interface BlastRadiusNode {
  id: string;
  symbolName: string;
  filePath: string;
  nodeType: string;
  hopDepth: number;
  reason: string;
  viaSymbol?: string | null;
  line?: number | null;
  /** Cortex has its code, so it can be looked up itself. */
  opens?: boolean;
  isTest: boolean;
}

/** `from` depends on `to`. Both are ids of affected code, or of what was changed. */
export interface ImpactLink {
  from: string;
  to: string;
  /** False where the code leaves open what is called. */
  certain: boolean;
  /** What lies in between but isn't listed, starting at the change. */
  through?: string[];
}

export interface BlastRadiusInfo {
  riskScore: number;
  impactedTests: string[];
  /** How many there are. `nodes` holds the closest ones. */
  total?: number;
  /** Missing while the server is older than the website. */
  links?: ImpactLink[];
  nodes: BlastRadiusNode[];
}

export interface DependenciesResponse {
  found: boolean;
  target_entity: string;
  matches: DependencyMatch[];
  dependencies: string[];
  callers?: string[];
  ioBoundaries?: string[];
  blastRadius?: BlastRadiusInfo;
}

export interface Limits {
  repositories: number;
  storageBytes: number;
  pullRequests: number;
}

export type Currency = 'INR' | 'USD';

export interface PlansInfo {
  /** False while nothing is limited, so there is nothing to choose between. */
  limited: boolean;
  free: Limits;
  /** `amount` is per month, in paise or cents. */
  pro: { limits: Limits; prices: Array<{ currency: Currency; amount: number }> };
}

interface UsedAmounts {
  storageBytes: number;
  pullRequests: number;
}

/** What one GitHub account, a person or an organization, uses. */
export interface AccountUsage extends UsedAmounts {
  account: string;
  repositories: number;
  pullRequestsLastMonth: number;
  /** Checked this month in repositories that have been removed since. */
  removedPullRequests: number;
  /** The limits don't apply to this account. */
  unlimited: boolean;
  plan: string;
  limits: Limits;
  /** Null when Pro can't be bought, or isn't needed. */
  billing: {
    /** This person may pay for the account. */
    canPay: boolean;
    subscription: {
      /** The checkout is done, the payment isn't confirmed yet. */
      confirming: boolean;
      paidUntil: string | null;
      cancelling: boolean;
      /** The last payment failed. Pro goes on while it's retried. */
      failing: boolean;
      paidBy: string;
      canEnd: boolean;
      payUrl: string | null;
    } | null;
  } | null;
  repos: Array<UsedAmounts & { id: string; owner: string; name: string }>;
  /** Repositories that count but that this person can't open. */
  hidden: (UsedAmounts & { repositories: number }) | null;
}

export interface UsageInfo {
  accounts: AccountUsage[];
  /** False while the limits are only shown. */
  enforced: boolean;
  resetsAt: string;
}

export interface HotspotsResponse {
  unprotectedHotspots: Array<{
    symbolName: string;
    filePath: string;
    nodeType: string;
    fanIn: number;
    testCallers: number;
  }>;
  deadSymbols: Array<{
    symbolName: string;
    filePath: string;
    nodeType: string;
    lines: number;
  }>;
  godFunctions: Array<{
    symbolName: string;
    filePath: string;
    nodeType: string;
    lines: number;
    callCount: number;
  }>;
}

// ---------------------------------------------------------------------------
// Core request helper
// ---------------------------------------------------------------------------

function safeJson(text: string): unknown {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: {
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init?.headers ?? {}),
    },
    cache: 'no-store',
  });

  const data = safeJson(await res.text());

  if (!res.ok) {
    const record = (data ?? {}) as Record<string, unknown>;
    const message =
      (typeof record.error === 'string' && record.error) ||
      (typeof record.detail === 'string' && record.detail) ||
      `Request failed (${res.status})`;
    throw new Error(message);
  }

  return data as T;
}

// ---------------------------------------------------------------------------
// API surface
// ---------------------------------------------------------------------------

export interface User {
  id: string;
  login: string;
  name: string | null;
  avatarUrl: string | null;
}

/** Null when nobody is signed in. */
export const getMe = () =>
  request<{ user: User | null }>('/api/me', { signal: AbortSignal.timeout(60_000) }).then((r) => r.user);

export const signOut = () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' });

export interface InstallInfo {
  configured: boolean;
  installUrl: string | null;
  /** Whether the signed-in user has the GitHub App. `unknown`: couldn't check, so don't prompt. */
  status: 'installed' | 'not_installed' | 'unknown';
  /** GitHub accounts this user has it installed on. */
  accounts: string[];
}

export const getInstall = () => 
  request<InstallInfo>('/api/install-url', { signal: AbortSignal.timeout(20_000) });

export interface SyncResult {
  status: InstallInfo['status'];
  accounts: string[];
  /** Every repository this user has given Cortex on GitHub, added or not. */
  repos: Array<{ owner: string; name: string }>;
  jobs: Array<{ repo: string; jobId: string }>;
  /** Nothing was added, because the account's plan has no room for it. */
  limit?: string;
  /** Why GitHub couldn't answer: sign in again, or a server setting is wrong. */
  problem?: 'signin' | 'app_mismatch' | 'app_key_format' | 'app_key' | 'app_credentials';
}

/** Asks GitHub which repositories the user gave Cortex, and adds the ones named in `add`. */
export const syncInstallations = (add: string[] = []) =>
  request<SyncResult>('/api/installations/sync', { method: 'POST', body: JSON.stringify({ add }), signal: AbortSignal.timeout(60_000) });

export const getHealth = () =>
  request<HealthInfo>('/api/health', { signal: AbortSignal.timeout(5000) });

export const getStats = () => request<StatsInfo>('/api/stats');

export const listRepos = () => request<ApiRepo[]>('/api/repos');

export const getRepo = (id: string) => request<RepoDetail>(`/api/repos/${id}`);

export const indexRepo = (repo: string) =>
  request<{ jobId: string; repository: { id: string; owner: string; name: string } }>(
    '/api/repos/index',
    { method: 'POST', body: JSON.stringify({ repo }) },
  );

export const getJob = (queue: 'rag' | 'review', id: string) =>
  request<JobInfo>(`/api/jobs/${queue}/${encodeURIComponent(id)}`);

export const deleteRepo = (id: string) =>
  request<{ ok: boolean }>(`/api/repos/${id}`, { method: 'DELETE' });

export interface ReviewBlastItem {
  id: string;
  filePath: string;
  symbolName: string;
  nodeType: string;
  hopDepth: number;
  reason: string;
  viaSymbol?: string | null;
  referenceLine?: number | null;
  resolution?: 'ts-morph' | 'pyright' | 'clangd' | 'basic';
  /** Cortex has its code, so it can be looked up itself. */
  opens?: boolean;
}

export interface ReviewListItem {
  id: string;
  repositoryId: string;
  prNumber: number;
  headSha?: string | null;
  status: string;
  riskScore?: number | null;
  changedSymbols?: string[];
  /** Callers affected. The list has the count; `blastRadius` comes with a single review. */
  affectedCount?: number;
  blastRadius?: ReviewBlastItem[] | null;
  /** False when the review was saved before AI was removed. */
  aiFree?: boolean;
  createdAt: string;
  repository?: { owner: string; name: string; lastIndexedSha?: string | null };
  _count?: { issues: number };
}

export interface ReviewDetail extends ReviewListItem {
  issues: RepoIssue[];
  /** Missing while the server is older than the website. */
  graph?: { changed: Array<{ id: string; name: string; file: string; opens?: boolean }>; links: ImpactLink[] };
}

export const listReviews = (repoId?: string) =>
  request<ReviewListItem[]>(
    `/api/reviews${repoId ? `?repoId=${encodeURIComponent(repoId)}` : ''}`,
  );

export const getReview = (id: string) =>
  request<ReviewDetail>(`/api/reviews/${encodeURIComponent(id)}`);

export interface PullSummary {
  repositoryId: string;
  number: number;
  title: string;
  author: string | null;
  avatarUrl: string | null;
  state: 'open' | 'draft' | 'merged' | 'closed';
  headSha: string;
  updatedAt: string;
}

/** Live from GitHub. `failed` holds the repositories GitHub wouldn't answer for. */
export const listPulls = () => request<{ pulls: PullSummary[]; failed: string[] }>('/api/pulls');

export interface Finding extends RepoIssue {
  repositoryId: string;
  prNumber: number;
  headSha: string | null;
}

export const listFindings = () => request<Finding[]>('/api/findings');

export const triggerReview = (owner: string, repo: string, prNumber: number) =>
  request<{ jobId: string }>('/api/reviews', {
    method: 'POST',
    body: JSON.stringify({ owner, repo, prNumber }),
  });

export interface SymbolSummary {
  repositoryId?: string;
  name: string;
  nodeType: string;
  filePath: string;
}

export const searchSymbols = (q: string, repoId?: string, signal?: AbortSignal) => {
  const params = new URLSearchParams({ q });
  if (repoId) params.set('repoId', repoId);
  return request<{ symbols: SymbolSummary[] }>(`/api/dependencies/symbols?${params}`, signal ? { signal } : {}).then(
    (r) => r.symbols,
  );
};

/** `file` says which one is meant where several share the name. */
export const getDependencies = (symbol: string, repoId?: string, file?: string) => {
  const params = new URLSearchParams({ symbol });
  if (repoId) params.set('repoId', repoId);
  if (file) params.set('file', file);
  return request<DependenciesResponse>(`/api/dependencies?${params.toString()}`);
};

export const getHotspots = (repoId?: string) =>
  request<HotspotsResponse>(
    `/api/dependencies/hotspots${repoId ? `?repoId=${encodeURIComponent(repoId)}` : ''}`,
  );

export const getUsage = () => request<UsageInfo>('/api/usage');

export type UptimePart = 'server' | 'database' | 'jobs' | 'github';

export interface UptimeRange {
  /** When the first bar begins. Each one covers `step` milliseconds. */
  from: string;
  step: number;
  /** Share of the time each part worked, from 0 to 1. Null where nothing is known. */
  bars: Record<UptimePart | 'overall', Array<number | null>>;
  total: Record<UptimePart | 'overall', number | null>;
}

export interface UptimeInfo {
  live: Record<UptimePart, boolean> & { databaseMs: number | null; checkedAt: string };
  /** Null while it can't be read. */
  history: {
    since: string | null;
    ranges: { day: UptimeRange; month: UptimeRange };
    incidents: Array<{ part: UptimePart; from: string; minutes: number }>;
  } | null;
}

export const getUptime = (signal?: AbortSignal) => request<UptimeInfo>('/api/uptime', signal ? { signal } : {});

export const getPlans = () => request<PlansInfo>('/api/plans');

export const startSubscription = (account: string, currency: Currency) =>
  request<{ subscriptionId: string; keyId: string }>('/api/billing/subscribe', { method: 'POST', body: JSON.stringify({ account, currency }) });

export interface CheckoutReceipt {
  razorpay_payment_id: string;
  razorpay_subscription_id: string;
  razorpay_signature: string;
}

export const confirmPayment = (receipt: CheckoutReceipt) =>
  request<{ active: boolean }>('/api/billing/confirm', { method: 'POST', body: JSON.stringify(receipt) });

export const cancelPlan = (account: string) =>
  request<{ ok: boolean }>('/api/billing/cancel', { method: 'POST', body: JSON.stringify({ account }) });
