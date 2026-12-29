import type { Octokit } from '@octokit/rest';
import AdmZip from 'adm-zip';
import { QUEUE_NAMES, initQueues, type IndexJobData } from '../../../package/queue';
import { getOctokit, getPublicOctokit } from '../../../package/github/client';
import { createAppOctokit } from '../../../package/github/app-auth';
import { env, githubAppConfigured } from '../../../package/config/env';
import { prisma } from '../../../package/db/prisma';
import {
  INDEX_MAX_FILE_BYTES,
  INDEX_MAX_FILE_LINES,
  INDEX_SKIP_DIRS,
} from '../../../package/ast/diff';
import { findAdded } from '../../../package/repos/selection';
import { indexService, type ChangedFile, type RepoFile } from '../services/index.service';

const SUPPORTED_EXTENSIONS = new Set(['.js', '.jsx', '.ts', '.tsx', '.mjs', '.cjs', '.mts', '.cts', '.py', '.cpp', '.cc', '.cxx']);
const SKIP_DIRS = INDEX_SKIP_DIRS;

function getExtension(filePath: string): string {
  const idx = filePath.lastIndexOf('.');
  return idx === -1 ? '' : filePath.slice(idx).toLowerCase();
}

function shouldSkipPath(relativePath: string): boolean {
  const normalized = relativePath.replace(/\\/g, '/').replace(/^\/+/, '');
  const segments = normalized.split('/');
  if (segments.some((seg) => seg.startsWith('.') || SKIP_DIRS.has(seg))) {
    return true;
  }
  if (
    /\.d\.[mc]?ts$/.test(normalized) ||
    normalized.endsWith('.min.js') ||
    normalized.endsWith('.bundle.js') ||
    normalized.endsWith('.map')
  ) {
    return true;
  }
  return false;
}

const MAX_FILE_BYTES = INDEX_MAX_FILE_BYTES;
const MAX_FILE_LINES = INDEX_MAX_FILE_LINES;

function exceedsLineLimit(content: string, limit: number): boolean {
  let lines = 1;
  for (let i = 0; i < content.length; i++) {
    if (content.charCodeAt(i) === 10 && ++lines > limit) {
      return true;
    }
  }
  return false;
}

/** Downloads the repo zipball at `ref`, extracts supported source files (<= 500 KB / 15,000 lines, bounded by MAX_INDEX_FILES/MAX_INDEX_BYTES), and reads the commit SHA from the zipball root folder. */
async function downloadRepositoryFiles(
  octokit: Octokit,
  owner: string,
  repoName: string,
  ref: string,
): Promise<{ files: RepoFile[]; headSha: string | null }> {
  console.log(`[Index Worker] Downloading zipball ${owner}/${repoName}@${ref.substring(0, 7)}`);

  const response = await octokit.rest.repos.downloadZipballArchive({ owner, repo: repoName, ref });

  const zipBuffer = Buffer.from(response.data as ArrayBuffer);
  const zip = new AdmZip(zipBuffer);
  const files: RepoFile[] = [];
  let headSha: string | null = null;
  let totalBytes = 0;
  let skippedOversize = 0;
  let skippedByCap = 0;

  const entries = zip.getEntries();
  for (let i = 0; i < entries.length; i++) {
    if (i > 0 && i % 25 === 0) {
      await new Promise<void>((resolve) => setImmediate(resolve));
    }
    const entry = entries[i]!;
    // GitHub zipballs prefix paths with "{owner}-{repo}-{sha}/..."
    if (!headSha) {
      const rootFolder = entry.entryName.split('/')[0] ?? '';
      const shaMatch = rootFolder.match(/-([0-9a-f]{7,40})$/i);
      if (shaMatch?.[1]) {
        headSha = shaMatch[1];
      }
    }

    if (entry.isDirectory) continue;
    const relativePath = entry.entryName.split('/').slice(1).join('/');
    if (!relativePath || shouldSkipPath(relativePath)) continue;
    const isTsConfig =
      /(^|\/)(tsconfig[^/]*|jsconfig)\.json$/.test(relativePath) ||
      relativePath === 'package.json' ||
      relativePath.endsWith('/package.json');
    if (!isTsConfig && !SUPPORTED_EXTENSIONS.has(getExtension(relativePath))) continue;

    if (entry.header.size > MAX_FILE_BYTES) {
      skippedOversize += 1;
      continue;
    }

    if (files.length >= env.maxIndexFiles || totalBytes >= env.maxIndexBytes) {
      skippedByCap += 1;
      continue;
    }

    try {
      const content = entry.getData().toString('utf-8');
      if (content.length > MAX_FILE_BYTES || exceedsLineLimit(content, MAX_FILE_LINES)) {
        skippedOversize += 1;
        continue;
      }
      totalBytes += content.length;
      files.push({ path: relativePath, content });
    } catch (err) {
      console.warn(`[Index Worker] Skipping ${relativePath}: ${(err as Error).message}`);
    }
  }

  console.log(
    `[Index Worker] Extracted ${files.length} supported source files (${Math.round(totalBytes / 1024)} KB) from zipball (sha=${headSha?.slice(0, 7) ?? 'unknown'}, skippedOversize=${skippedOversize}, skippedByCap=${skippedByCap})`,
  );
  if (skippedByCap > 0) {
    console.warn(
      `[Index Worker] Repo ${owner}/${repoName} exceeded index cap (${env.maxIndexFiles} files / ${Math.round(env.maxIndexBytes / 1_000_000)} MB); ${skippedByCap} file(s) were skipped to protect worker memory. Increase MAX_INDEX_FILES/MAX_INDEX_BYTES on a larger worker.`,
    );
  }
  return { files, headSha };
}

/** Points a Repository at its Installation (best-effort; App installs only). */
async function linkInstallation(
  repositoryId: string,
  githubInstallationId: number | undefined,
): Promise<void> {
  if (githubInstallationId === undefined) return;
  const installation = await prisma.installation.findUnique({
    where: { githubInstallationId: BigInt(githubInstallationId) },
    select: { id: true },
  });
  if (!installation) return;
  await prisma.repository.update({
    where: { id: repositoryId },
    data: { installationId: installation.id },
  });
}

/**
 * Full-index workflow shared by `install` (GitHub App installed) and `manual`
 * (dashboard "Index Repository") jobs: resolve default branch, download the
 * zipball (extracting the commit SHA directly from the archive root folder),
 * and store its AST graph.
 */
async function runFullIndex(
  label: 'install' | 'manual',
  owner: string,
  repoName: string,
  installationId: number | undefined,
): Promise<void> {
  // Removed again while it was waiting in the queue: don't bring it back.
  const added = await findAdded(owner, repoName);
  if (!added) {
    console.log(`[Index Worker] Skipping ${owner}/${repoName}: no longer added`);
    return;
  }
  console.log(`[Index Worker] Full index (${label}) for ${owner}/${repoName}`);

  let effectiveInstallationId = installationId;
  if (effectiveInstallationId === undefined && githubAppConfigured) {
    try {
      const appOctokit = createAppOctokit();
      const { data: inst } = await appOctokit.rest.apps.getRepoInstallation({ owner, repo: repoName });
      if (inst?.id) effectiveInstallationId = inst.id;
    } catch {
      // App not installed on repo, will fallback
    }
  }

  let octokit = getOctokit(effectiveInstallationId);
  let repoMeta;
  try {
    ({ data: repoMeta } = await octokit.rest.repos.get({ owner, repo: repoName }));
  } catch (err: any) {
    const status = err?.status ?? err?.response?.status;
    if (status === 401 && effectiveInstallationId === undefined) {
      console.warn(
        `[Index Worker] GITHUB_TOKEN rejected (401 Bad credentials) — retrying unauthenticated for public repo ${owner}/${repoName}. Rotate or remove GITHUB_TOKEN in your environment.`,
      );
      octokit = getPublicOctokit();
      ({ data: repoMeta } = await octokit.rest.repos.get({ owner, repo: repoName }));
    } else {
      throw err;
    }
  }
  await linkInstallation(added.id, effectiveInstallationId);

  const { files, headSha } = await downloadRepositoryFiles(
    octokit,
    owner,
    repoName,
    repoMeta.default_branch,
  );
  await indexService.indexFullRepository(owner, repoName, files, headSha ?? repoMeta.default_branch);
  console.log(`[Index Worker] Full index complete for ${owner}/${repoName}`);
}

async function handleInstall(job: Extract<IndexJobData, { kind: 'install' }>): Promise<void> {
  await runFullIndex('install', job.owner, job.repo, job.installationId);
}

async function handleManual(job: Extract<IndexJobData, { kind: 'manual' }>): Promise<void> {
  await runFullIndex('manual', job.owner, job.repo, job.installationId);
}

async function handlePush(job: Extract<IndexJobData, { kind: 'push' }>): Promise<void> {
  const { owner, repo: repoName, headSha, changedFiles, installationId } = job;

  // Ignore branch deletes (GitHub sends an all-zeros `after` sha).
  if (/^0+$/.test(headSha)) {
    console.log(`[Index Worker] Ignoring branch delete for ${owner}/${repoName}`);
    return;
  }

  const repo = await findAdded(owner, repoName);
  if (!repo) {
    console.log(`[Index Worker] Skipping push for ${owner}/${repoName}: no longer added`);
    return;
  }

  console.log(`[Index Worker] Processing push for ${owner}/${repoName} @ ${headSha.substring(0, 7)}`);
  const octokit = getOctokit(installationId);
  await linkInstallation(repo.id, installationId);

  // First push / never indexed -> full zipball index.
  if (!repo.lastIndexedSha) {
    console.log('[Index Worker] No lastIndexedSha - running full repository index');
    const { files } = await downloadRepositoryFiles(octokit, owner, repoName, headSha);
    await indexService.indexFullRepository(owner, repoName, files, headSha);
    console.log(`[Index Worker] Full index complete for ${owner}/${repoName}`);
    return;
  }

  // Incremental: prefer GitHub Compare API from lastIndexedSha..headSha so >20 commit pushes don't drop files.
  let rawChanged = changedFiles;
  try {
    const compare = await octokit.rest.repos.compareCommitsWithBasehead({
      owner,
      repo: repoName,
      basehead: `${repo.lastIndexedSha}...${headSha}`,
    });
    if (Array.isArray(compare.data.files) && compare.data.files.length > 0) {
      rawChanged = compare.data.files.map((f) => ({
        path: f.filename,
        status:
          f.status === 'removed'
            ? 'removed'
            : f.status === 'added'
              ? 'added'
              : 'modified',
      }));
    }
  } catch (err) {
    console.warn(`[Index Worker] Compare API failed, falling back to webhook commit list: ${(err as Error).message}`);
  }

  const hasTsOrConfigChange = rawChanged.some((f) => {
    const p = f.path.replace(/\\/g, '/');
    return (
      /(^|\/)(tsconfig[^/]*|jsconfig)\.json$/.test(p) ||
      /\.(ts|tsx|js|jsx|mjs|cjs|mts|cts)$/i.test(p)
    );
  });

  if (hasTsOrConfigChange) {
    console.log('[Index Worker] Push modifies TS/JS or tsconfig.json — running delta full index to refresh SymbolEdge graph');
    const { files: repoFiles } = await downloadRepositoryFiles(octokit, owner, repoName, headSha);
    await indexService.indexFullRepository(owner, repoName, repoFiles, headSha);
    console.log(`[Index Worker] Delta full index complete for ${owner}/${repoName}`);
    return;
  }

  const files: ChangedFile[] = rawChanged
    .filter((f) => !shouldSkipPath(f.path) && SUPPORTED_EXTENSIONS.has(getExtension(f.path)))
    .map((f) => ({ path: f.path, status: f.status }));
  if (files.length === 0) {
    console.log('[Index Worker] No supported changed files detected in push. Skipping.');
    return;
  }

  const filesToFetch = files.filter((f) => f.status === 'added' || f.status === 'modified');
  const CONCURRENCY = 5;
  for (let i = 0; i < filesToFetch.length; i += CONCURRENCY) {
    const batch = filesToFetch.slice(i, i + CONCURRENCY);
    await Promise.all(
      batch.map(async (file) => {
        try {
          const response = await octokit.rest.repos.getContent({
            owner,
            repo: repoName,
            path: file.path,
            ref: headSha,
          });
          if ('content' in response.data && typeof response.data.content === 'string') {
            file.content = Buffer.from(response.data.content, 'base64').toString('utf-8');
          }
        } catch (err) {
          console.warn(`[Index Worker] Failed to fetch content for ${file.path}: ${(err as Error).message}`);
        }
      }),
    );
  }

  await indexService.handleIncrementalPush(repo.id, files, headSha);
  console.log(`[Index Worker] Successfully indexed push for ${owner}/${repoName}`);
}

async function processIndexJob(data: IndexJobData): Promise<void> {
  switch (data.kind) {
    case 'install':
      await handleInstall(data);
      return;
    case 'manual':
      await handleManual(data);
      return;
    case 'push':
      await handlePush(data);
      return;
    default: {
      const unhandled: never = data;
      throw new Error(`[Index Worker] Unknown job kind: ${JSON.stringify(unhandled)}`);
    }
  }
}

export async function startIndexWorker(): Promise<void> {
  const boss = await initQueues();
  await boss.work<IndexJobData>(QUEUE_NAMES.index, async (jobs) => {
    for (const job of jobs) {
      console.log(`[Index Worker] Picked up job #${job.id} (${job.data.kind})`);
      try {
        await processIndexJob(job.data);
        console.log(`[Index Worker] Job #${job.id} completed successfully`);
      } catch (err) {
        console.error(`[Index Worker] Job #${job.id} failed: ${(err as Error).message}`);
        throw err;
      }
    }
  });
}

void startIndexWorker().catch((err) => {
  console.error('[Index Worker] Failed to start:', err);
});
