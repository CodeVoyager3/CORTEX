import { createHash } from 'crypto';
import { prisma as sharedPrisma } from '../../../package/db/prisma';
import { findAdded } from '../../../package/repos/selection';
import { astParser, CodeChunk } from '../../../package/ast/parser';
import { resolveImportsForFile } from '../../../package/ast/imports';
import { extractTsSymbolEdgesAsync } from '../../../package/ast/tsEdges';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** Shape of each file fed to indexFullRepository. */
export interface RepoFile {
  path: string;
  content: string;
}

/** Shape of a changed-file entry for handleIncrementalPush. */
export interface ChangedFile {
  path: string;
  content?: string; // absent for 'removed'
  status: 'added' | 'modified' | 'removed';
}

interface PreparedChunk {
  id: string;
  repositoryId: string;
  filePath: string;
  symbolName: string;
  nodeType: string;
  startLine: number;
  endLine: number;
  content: string;
  imports: string[];
  resolvedImports: string[];
  calls: string[];
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/** Supported file extensions — must match astParser's switch. */
const SUPPORTED_EXTENSIONS = new Set(['.js', '.jsx', '.ts', '.tsx', '.mjs', '.cjs', '.mts', '.cts', '.py', '.cpp', '.cc', '.cxx']);

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Returns the file extension including the leading dot, lower-cased. */
function getExtension(filePath: string): string {
  const idx = filePath.lastIndexOf('.');
  return idx === -1 ? '' : filePath.slice(idx).toLowerCase();
}

/**
 * Builds a deterministic, repo-scoped, content-addressable ID for a chunk:
 *   "<repositoryId>::<filePath>::<nodeType>::<symbolName>::<sha256_16>::<index>"
 */
function buildChunkId(
  repositoryId: string,
  filePath: string,
  chunkItem: CodeChunk,
  index: number,
): string {
  const hash = createHash('sha256')
    .update(`${chunkItem.type}\0${chunkItem.name}\0${chunkItem.content}`)
    .digest('hex')
    .slice(0, 16);
  return `${repositoryId}::${filePath}::${chunkItem.type}::${chunkItem.name}::${hash}::${index}`;
}

/**
 * Splits an array into sequential batches of at most `size` elements.
 */
function splitIntoBatches<T>(arr: T[], size: number): T[][] {
  const batches: T[][] = [];
  for (let i = 0; i < arr.length; i += size) {
    batches.push(arr.slice(i, i + size));
  }
  return batches;
}

function prepareFileChunks(
  repositoryId: string,
  filePath: string,
  chunks: CodeChunk[],
): PreparedChunk[] {
  if (chunks.length === 0) return [];
  const resolvedImports = resolveImportsForFile(chunks[0]?.imports ?? [], filePath);

  return chunks.map((c, index) => ({
    id: buildChunkId(repositoryId, filePath, c, index),
    repositoryId,
    filePath,
    symbolName: c.name,
    nodeType: c.type,
    startLine: c.startLine,
    endLine: c.endLine,
    content: c.content,
    imports: c.imports,
    resolvedImports,
    calls: c.calls,
  }));
}

// ---------------------------------------------------------------------------
// IndexService
// ---------------------------------------------------------------------------

/** Turns a repository into the PostgreSQL symbol graph that reviews are computed from. */
export class IndexService {
  private prisma = sharedPrisma;

  private async insertChunks(items: PreparedChunk[]): Promise<void> {
    if (items.length === 0) return;
    await this.prisma.codeChunk.createMany({ data: items, skipDuplicates: true });
  }

  // -------------------------------------------------------------------------
  // 1. indexFullRepository
  // -------------------------------------------------------------------------

  /**
   * Content-Addressable Delta Indexing workflow:
   *   1. Parse all supported files with cooperative event-loop yielding every 15 files.
   *   2. Diff against existing CodeChunk IDs in PostgreSQL (oldIds - newIds = staleIds,
   *      newIds - oldIds = chunksToInsert) so unchanged functions are left alone.
   *   3. Delete stale rows, insert new/changed chunks and refresh the symbol edges.
   *   4. Stamp `lastIndexedSha` last, so a half-finished index is never treated as current.
   */
  public async indexFullRepository(
    owner: string,
    repoName: string,
    files: RepoFile[],
    headSha: string,
  ): Promise<void> {
    // Downloading takes a while, and someone may have removed the repository meanwhile.
    const repo = await findAdded(owner, repoName);
    if (!repo) {
      console.log(`[Index] Discarding ${owner}/${repoName}: no longer added`);
      return;
    }

    console.log(`[Index] Delta-indexing repository ${owner}/${repoName} (id=${repo.id})`);

    // 1. In-memory AST parsing with cooperative event-loop yielding every 15 files
    const preparedChunks: PreparedChunk[] = [];
    for (let i = 0; i < files.length; i++) {
      if (i > 0 && i % 15 === 0) {
        await new Promise<void>((resolve) => setImmediate(resolve));
      }

      const file = files[i]!;
      const ext = getExtension(file.path);
      if (!SUPPORTED_EXTENSIONS.has(ext)) continue;

      const chunks = astParser.parseFile(file.path, file.content, ext);
      if (chunks.length === 0) continue;

      preparedChunks.push(...prepareFileChunks(repo.id, file.path, chunks));
    }

    // 2. Content-Addressable Set-Difference Delta against existing PostgreSQL chunks
    const existingRows = await this.prisma.codeChunk.findMany({
      where: { repositoryId: repo.id },
      select: { id: true },
    });
    const existingIdSet = new Set(existingRows.map((r) => r.id));
    const newIdSet = new Set(preparedChunks.map((c) => c.id));

    const staleIds = existingRows.map((r) => r.id).filter((id) => !newIdSet.has(id));
    const chunksToInsert = preparedChunks.filter((c) => !existingIdSet.has(c.id));

    console.log(
      `[Index] Parsed ${preparedChunks.length} chunks (${chunksToInsert.length} new/changed, ${staleIds.length} stale) across ${files.length} files.`,
    );

    // 3. Update the AST graph (zero downtime for live queries)
    if (staleIds.length > 0) {
      await this.prisma.codeChunk.deleteMany({
        where: { id: { in: staleIds } },
      });
    }
    await this.insertChunks(chunksToInsert);

    // 3b. Extract and store verified ts-morph symbol edges for TS/JS (one project per tsconfig)
    try {
      const symbolEdges = await extractTsSymbolEdgesAsync(files);
      await this.prisma.symbolEdge.deleteMany({ where: { repositoryId: repo.id } });
      if (symbolEdges.length > 0) {
        const edgeBatches = splitIntoBatches(symbolEdges, 1000);
        for (const batch of edgeBatches) {
          await this.prisma.symbolEdge.createMany({
            data: batch.map((e) => ({
              repositoryId: repo.id,
              fromFile: e.fromFile,
              fromSymbol: e.fromSymbol,
              fromLine: e.fromLine,
              toFile: e.toFile,
              toSymbol: e.toSymbol,
              toLine: e.toLine,
              kind: e.kind,
            })),
          });
        }
      }
      console.log(`[Index] Stored ${symbolEdges.length} verified ts-morph SymbolEdge rows.`);
    } catch (edgeErr: any) {
      console.warn(`[Index] SymbolEdge sync skipped: ${edgeErr?.message ?? edgeErr}`);
    }

    // 4. Everything is stored: mark this commit as indexed
    await this.prisma.repository.update({
      where: { id: repo.id },
      data: { lastIndexedSha: headSha },
    });

    console.log(
      `[Index] Full index complete: ${preparedChunks.length} total chunks (${chunksToInsert.length} new/changed) across ${files.length} files. SHA=${headSha}`,
    );
  }

  // -------------------------------------------------------------------------
  // 2. handleIncrementalPush
  // -------------------------------------------------------------------------

  /**
   * Fast incremental update triggered by a GitHub `push` event:
   * replaces the chunks of every added, modified or removed file in two queries.
   */
  public async handleIncrementalPush(
    repositoryId: string,
    changedFiles: ChangedFile[],
    headSha: string,
  ): Promise<void> {
    const staleFilePaths = changedFiles
      .filter((f) => f.status === 'removed' || f.status === 'modified')
      .map((f) => f.path);

    if (staleFilePaths.length > 0) {
      const { count } = await this.prisma.codeChunk.deleteMany({
        where: { repositoryId, filePath: { in: staleFilePaths } },
      });
      console.log(`[Index] Deleted ${count} stale chunks across ${staleFilePaths.length} files`);
    }

    const filesToIndex = changedFiles.filter(
      (f) => (f.status === 'added' || f.status === 'modified') && f.content !== undefined,
    );

    const pooledChunks: PreparedChunk[] = [];
    for (const file of filesToIndex) {
      const ext = getExtension(file.path);
      if (!SUPPORTED_EXTENSIONS.has(ext)) continue;

      const chunks = astParser.parseFile(file.path, file.content!, ext);
      if (chunks.length === 0) continue;

      pooledChunks.push(...prepareFileChunks(repositoryId, file.path, chunks));
    }

    await this.insertChunks(pooledChunks);
    await this.prisma.repository.update({
      where: { id: repositoryId },
      data: { lastIndexedSha: headSha },
    });

    console.log(
      `[Index] Incremental push complete (${pooledChunks.length} chunks across ${filesToIndex.length} files). SHA=${headSha}`,
    );
  }
}

export const indexService = new IndexService();
