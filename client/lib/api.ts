/**
 * Typed client for the CORTEX API service (server/app/api-service, port 3001).
 *
 * The dashboard previously talked to a legacy Python backend on port 8000;
 * everything now goes through this module so the base URL is configurable via
 * NEXT_PUBLIC_API_URL and response shapes live in one place.
 */

export const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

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
  pineconeConfigured: boolean;
  groqConfigured: boolean;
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

export interface ChatResponse {
  answer: string;
  target_entity?: string;
  dependencies?: string[];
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

export interface DynamicPrompt {
  category: string;
  text: string;
  targetSymbol?: string;
}

export interface SuggestionsResponse {
  repository: string | null;
  repositoryId: string | null;
  prompts: DynamicPrompt[];
  topSymbols: SymbolSummary[];
}

export interface BlastRadiusNode {
  id: string;
  symbolName: string;
  filePath: string;
  nodeType: string;
  hopDepth: number;
  reason: string;
  viaSymbol?: string | null;
  isTest: boolean;
}

export interface BlastRadiusInfo {
  riskScore: number;
  impactedTests: string[];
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

let getAuthToken: (() => Promise<string | null>) | null = null;

export function registerAuthTokenGetter(getter: () => Promise<string | null>): void {
  getAuthToken = getter;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getAuthToken ? await getAuthToken().catch(() => null) : null;
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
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

export interface InstallInfo {
  configured: boolean;
  installUrl: string | null;
  /** Whether the signed-in user has the GitHub App. `unknown`: couldn't check, so don't prompt. */
  status: 'installed' | 'not_installed' | 'unknown';
  /** GitHub accounts this user has it installed on. */
  accounts: string[];
  /** The user signed in without linking a GitHub account. */
  needsGithub: boolean;
}

export const getInstall = () => 
  request<InstallInfo>('/api/install-url', { signal: AbortSignal.timeout(20_000) });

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
  request<{ ok: boolean; pineconeCleared: boolean }>(`/api/repos/${id}`, { method: 'DELETE' });

export interface ReviewBlastItem {
  id: string;
  filePath: string;
  symbolName: string;
  nodeType: string;
  hopDepth: number;
  reason: string;
  viaSymbol?: string | null;
  referenceLine?: number | null;
  resolution?: 'ts-morph' | 'basic';
}

export interface ReviewListItem {
  id: string;
  repositoryId: string;
  prNumber: number;
  headSha?: string | null;
  status: string;
  llmSkipped?: boolean;
  riskScore?: number | null;
  changedSymbols?: string[];
  blastRadius?: ReviewBlastItem[] | null;
  createdAt: string;
  repository?: { owner: string; name: string; lastIndexedSha?: string | null };
  _count?: { issues: number };
}

export interface ReviewDetail extends ReviewListItem {
  issues: RepoIssue[];
}

export const listReviews = (repoId?: string) =>
  request<ReviewListItem[]>(
    `/api/reviews${repoId ? `?repoId=${encodeURIComponent(repoId)}` : ''}`,
  );

export const getReview = (id: string) =>
  request<ReviewDetail>(`/api/reviews/${encodeURIComponent(id)}`);

export const triggerReview = (owner: string, repo: string, prNumber: number) =>
  request<{ jobId: string }>('/api/reviews', {
    method: 'POST',
    body: JSON.stringify({ owner, repo, prNumber }),
  });

export const chat = (
  question: string,
  options?: { repoId?: string; mode?: 'chat' | 'simulate'; symbol?: string },
) =>
  request<ChatResponse>('/api/chat', {
    method: 'POST',
    body: JSON.stringify({ question, ...options }),
  });

export const getSuggestions = (repoId?: string) => {
  const params = new URLSearchParams();
  if (repoId) params.set('repoId', repoId);
  const qs = params.toString();
  return request<SuggestionsResponse>(`/api/suggestions${qs ? `?${qs}` : ''}`);
};

export interface SymbolSummary {
  name: string;
  nodeType: string;
  filePath: string;
  depCount: number;
}

export const getDependencySymbols = (repoId?: string) =>
  request<{ symbols: SymbolSummary[] }>(
    `/api/dependencies/symbols${repoId ? `?repoId=${encodeURIComponent(repoId)}` : ''}`,
  );

export const getDependencies = (symbol: string, repoId?: string) => {
  const params = new URLSearchParams({ symbol });
  if (repoId) params.set('repoId', repoId);
  return request<DependenciesResponse>(`/api/dependencies?${params.toString()}`);
};

export const getHotspots = (repoId?: string) =>
  request<HotspotsResponse>(
    `/api/dependencies/hotspots${repoId ? `?repoId=${encodeURIComponent(repoId)}` : ''}`,
  );
