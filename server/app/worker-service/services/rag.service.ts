import { createHash } from 'crypto';
import { Pinecone } from '@pinecone-database/pinecone';
import { env, assertPresent } from '../../../package/config/env';
import { prisma as sharedPrisma, upsertRepository } from '../../../package/db/prisma';
import { astParser, CodeChunk } from '../../../package/ast/parser';
import { resolveImportsForFile } from '../../../package/ast/imports';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** Metadata stored alongside every Pinecone vector. */
interface ChunkMetadata {
  repositoryId: string;
  filePath: string;
  symbolName: string;
  nodeType: string;
  startLine: number;
  endLine: number;
  // Required index signature to satisfy Pinecone's RecordMetadata constraint
  [key: string]: string | number | boolean | string[];
}

/** A single enriched context snippet returned to the review service. */
export interface ContextSnippet {
  id: string;
  score: number;
  filePath: string;
  symbolName: string;
  nodeType: string;
  startLine: number;
  endLine: number;
  content: string;
  imports: string[];
  calls: string[];
}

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
  embedText: string;
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/** Pinecone Inference embedding model. Change to match your index dimension. */
const EMBED_MODEL = 'llama-text-embed-v2'; // 1024-dim, cosine

/**
 * Max vectors per upsert call.
 * llama-text-embed-v2 supports up to 96 inputs per inference call.
 */
const BATCH_SIZE = 96;

/** Bounded concurrency for parallel Pinecone embed + upsert windows. */
const EMBED_CONCURRENCY = 4;

/** Max lines of code included in Semantic Skeleton embeddings. */
const SKELETON_MAX_LINES = 35;

/** Supported file extensions — must match astParser's switch. */
const SUPPORTED_EXTENSIONS = new Set(['.js', '.jsx', '.ts', '.tsx', '.py', '.cpp', '.cc', '.cxx']);

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Returns the file extension including the leading dot, lower-cased. */
function getExtension(filePath: string): string {
  const idx = filePath.lastIndexOf('.');
  return idx === -1 ? '' : filePath.slice(idx).toLowerCase();
}

/**
 * Builds a deterministic, content-addressable vector ID for a chunk:
 *   "<filePath>::<nodeType>::<symbolName>::<sha256_16>::<index>"
 */
function buildVectorId(filePath: string, chunkItem: CodeChunk, index: number): string {
  const hash = createHash('sha256')
    .update(`${chunkItem.type}\0${chunkItem.name}\0${chunkItem.content}`)
    .digest('hex')
    .slice(0, 16);
  return `${filePath}::${chunkItem.type}::${chunkItem.name}::${hash}::${index}`;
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

/**
 * Builds a compact Semantic Skeleton for Pinecone embedding:
 * File path + Symbol Name & Type + Imports + Outgoing Calls + First 35 lines.
 * Full source code stays in PostgreSQL (`CodeChunk.content`) for LLM prompts.
 */
function buildEmbedText(filePath: string, chunkItem: CodeChunk): string {
  const preview = chunkItem.content.split('\n').slice(0, SKELETON_MAX_LINES).join('\n');
  const importsSummary = chunkItem.imports.slice(0, 15).join(', ') || 'none';
  const callsSummary = chunkItem.calls.slice(0, 20).join(', ') || 'none';

  return [
    `File: ${filePath} | ${chunkItem.type}: ${chunkItem.name} (L${chunkItem.startLine}-${chunkItem.endLine})`,
    `Imports: ${importsSummary}`,
    `Calls: ${callsSummary}`,
    '',
    preview,
  ].join('\n');
}

function prepareFileChunks(
  repositoryId: string,
  filePath: string,
  chunks: CodeChunk[],
): PreparedChunk[] {
  if (chunks.length === 0) return [];
  const resolvedImports = resolveImportsForFile(chunks[0]?.imports ?? [], filePath);

  return chunks.map((c, index) => ({
    id: buildVectorId(filePath, c, index),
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
    embedText: buildEmbedText(filePath, c),
  }));
}

// ---------------------------------------------------------------------------
// RAGService
// ---------------------------------------------------------------------------

export class RAGService {
  private pinecone: Pinecone;
  private prisma: typeof sharedPrisma;
  private indexName: string;

  constructor() {
    this.prisma = sharedPrisma;

    this.pinecone = new Pinecone({
      apiKey: assertPresent(env.pineconeApiKey, 'PINECONE_API_KEY'),
    });

    this.indexName = env.pineconeIndex;
  }

  /**
   * Bulk-inserts all prepared chunks into PostgreSQL in a single query.
   */
  private async bulkInsertPostgresChunks(items: PreparedChunk[]): Promise<void> {
    if (items.length === 0) return;

    await this.prisma.codeChunk.createMany({
      data: items.map(({ embedText: _embedText, ...row }) => row),
      skipDuplicates: true,
    });
  }

  /**
   * Embeds and upserts prepared chunks to Pinecone using bounded concurrency.
   */
  private async parallelPineconeUpsert(
    repositoryId: string,
    items: PreparedChunk[],
  ): Promise<void> {
    if (items.length === 0) return;

    const namespace = `repo-${repositoryId}`;
    const index = this.pinecone.index<ChunkMetadata>(this.indexName);
    const ns = index.namespace(namespace);
    const batches = splitIntoBatches(items, BATCH_SIZE);

    for (let i = 0; i < batches.length; i += EMBED_CONCURRENCY) {
      const window = batches.slice(i, i + EMBED_CONCURRENCY);

      await Promise.all(
        window.map(async (batch, offsetInWindow) => {
          const batchNumber = i + offsetInWindow + 1;
          const embeddingsList = await this.pinecone.inference.embed({
            model: EMBED_MODEL,
            inputs: batch.map((item) => item.embedText),
            parameters: { inputType: 'passage', truncate: 'END' },
          });

          const records = batch.map((item, idx) => {
            const embedding = embeddingsList.data[idx];
            if (!embedding || embedding.vectorType !== 'dense') {
              throw new Error(`Missing dense embedding for chunk ${item.id}`);
            }

            return {
              id: item.id,
              values: (embedding as { vectorType: 'dense'; values: number[] }).values,
              metadata: {
                repositoryId,
                filePath: item.filePath,
                symbolName: item.symbolName,
                nodeType: item.nodeType,
                startLine: item.startLine,
                endLine: item.endLine,
              } satisfies ChunkMetadata,
            };
          });

          await ns.upsert({ records });
          console.log(
            `[RAG] Pinecone batch ${batchNumber}/${batches.length} upserted (${batch.length} chunks)`,
          );
        }),
      );
    }
  }

  // -------------------------------------------------------------------------
  // 1. embedAndUpsertChunks
  // -------------------------------------------------------------------------

  /**
   * Bulk-inserts `chunks` into PostgreSQL and embeds/upserts vectors to
   * Pinecone with bounded concurrency.
   */
  public async embedAndUpsertChunks(
    repositoryId: string,
    filePath: string,
    chunks: CodeChunk[],
  ): Promise<void> {
    if (chunks.length === 0) return;

    const prepared = prepareFileChunks(repositoryId, filePath, chunks);
    await this.bulkInsertPostgresChunks(prepared);
    await this.parallelPineconeUpsert(repositoryId, prepared);
  }

  // -------------------------------------------------------------------------
  // 2. clearRepositoryIndex
  // -------------------------------------------------------------------------

  /**
   * Wipes Pinecone vectors + PostgreSQL chunks for a repo before a full re-index.
   */
  public async clearRepositoryIndex(repositoryId: string): Promise<void> {
    const namespace = `repo-${repositoryId}`;
    const index = this.pinecone.index<ChunkMetadata>(this.indexName);
    const ns = index.namespace(namespace);

    try {
      await ns.deleteAll();
    } catch (err: any) {
      // Empty namespaces throw on some Pinecone tiers — safe to ignore
      console.warn(`[RAG] Pinecone deleteAll for ${namespace}: ${err.message}`);
    }

    await this.prisma.codeChunk.deleteMany({ where: { repositoryId } });
    console.log(`[RAG] Cleared existing index for repository ${repositoryId}`);
  }

  // -------------------------------------------------------------------------
  // 3. indexFullRepository
  // -------------------------------------------------------------------------

  /**
   * Two-phase full ingestion workflow:
   *   Phase 1: Parse all supported files in-memory and bulk-insert all CodeChunk
   *            rows into PostgreSQL in a single `createMany()` call, then stamp
   *            `lastIndexedSha` so AST Graph / Blast Radius / Simulator unlock immediately.
   *   Phase 2: Stream compact Semantic Skeleton embeddings to Pinecone in parallel
   *            batches of 96 (`EMBED_CONCURRENCY = 4`).
   */
  public async indexFullRepository(
    owner: string,
    repoName: string,
    files: RepoFile[],
    headSha: string,
  ): Promise<void> {
    const repo = await upsertRepository(owner, repoName);

    console.log(`[RAG] Indexing full repository ${owner}/${repoName} (id=${repo.id})`);

    await this.clearRepositoryIndex(repo.id);

    // Phase 1a: In-memory AST parsing across all files
    const preparedChunks: PreparedChunk[] = [];
    for (const file of files) {
      const ext = getExtension(file.path);
      if (!SUPPORTED_EXTENSIONS.has(ext)) continue;

      const chunks = astParser.parseFile(file.path, file.content, ext);
      if (chunks.length === 0) continue;

      preparedChunks.push(...prepareFileChunks(repo.id, file.path, chunks));
    }

    console.log(
      `[RAG] Parsed ${preparedChunks.length} chunks across ${files.length} files. Writing AST graph to Postgres...`,
    );

    // Phase 1b: Single bulk Postgres insert -> AST Graph & Blast Radius are immediately ready!
    await this.bulkInsertPostgresChunks(preparedChunks);

    await this.prisma.repository.update({
      where: { id: repo.id },
      data: { lastIndexedSha: headSha },
    });

    console.log(
      `[RAG] Phase 1 complete (AST graph ready, SHA=${headSha}). Starting parallel Pinecone embedding...`,
    );

    // Phase 2: Parallel Pinecone embedding & upsert with Semantic Skeletons
    await this.parallelPineconeUpsert(repo.id, preparedChunks);

    console.log(
      `[RAG] Full index complete: ${preparedChunks.length} chunks across ${files.length} files. SHA=${headSha}`,
    );
  }

  // -------------------------------------------------------------------------
  // 4. handleIncrementalPush
  // -------------------------------------------------------------------------

  /**
   * Fast incremental update triggered by a GitHub `push` event:
   *   - Queries stale chunk IDs from PostgreSQL in one query and deletes them
   *     from Pinecone (`deleteMany`) + PostgreSQL in parallel (no `listPaginated` loops).
   *   - Pools all chunks across added/modified files into one bulk Postgres insert
   *     and parallel batch-96 Pinecone upserts.
   */
  public async handleIncrementalPush(
    repositoryId: string,
    changedFiles: ChangedFile[],
    headSha: string,
  ): Promise<void> {
    const namespace = `repo-${repositoryId}`;
    const index = this.pinecone.index<ChunkMetadata>(this.indexName);
    const ns = index.namespace(namespace);

    const staleFilePaths = changedFiles
      .filter((f) => f.status === 'removed' || f.status === 'modified')
      .map((f) => f.path);

    // Step 1: Single-query stale vector + DB row deletion
    if (staleFilePaths.length > 0) {
      const existingChunks = await this.prisma.codeChunk.findMany({
        where: { repositoryId, filePath: { in: staleFilePaths } },
        select: { id: true },
      });
      const staleIds = existingChunks.map((c) => c.id);

      const deletePineconeStale = async () => {
        if (staleIds.length === 0) return;
        const idBatches = splitIntoBatches(staleIds, 1000);
        for (const ids of idBatches) {
          await ns.deleteMany({ ids }).catch((err: any) => {
            console.warn(`[RAG] Pinecone deleteMany warning: ${err?.message ?? err}`);
          });
        }
      };

      await Promise.all([
        deletePineconeStale(),
        this.prisma.codeChunk.deleteMany({
          where: { repositoryId, filePath: { in: staleFilePaths } },
        }),
      ]);

      console.log(
        `[RAG] Deleted ${staleIds.length} stale chunks across ${staleFilePaths.length} files`,
      );
    }

    // Step 2: Parse all added/modified files and pool chunks together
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

    if (pooledChunks.length > 0) {
      await this.bulkInsertPostgresChunks(pooledChunks);
      await this.prisma.repository.update({
        where: { id: repositoryId },
        data: { lastIndexedSha: headSha },
      });
      await this.parallelPineconeUpsert(repositoryId, pooledChunks);
    } else {
      await this.prisma.repository.update({
        where: { id: repositoryId },
        data: { lastIndexedSha: headSha },
      });
    }

    console.log(
      `[RAG] Incremental push complete (${pooledChunks.length} chunks across ${filesToIndex.length} files). SHA=${headSha}`,
    );
  }

  // -------------------------------------------------------------------------
  // 5. retrieveContextForDiff
  // -------------------------------------------------------------------------

  /**
   * Hybrid retrieval for PR review context.
   */
  public async retrieveContextForDiff(
    repositoryId: string,
    diffQuery: string,
    topK = 5,
  ): Promise<ContextSnippet[]> {
    const namespace = `repo-${repositoryId}`;
    const index = this.pinecone.index<ChunkMetadata>(this.indexName);
    const ns = index.namespace(namespace);

    // Step 1: Embed the query text
    const embeddingsList = await this.pinecone.inference.embed({
      model: EMBED_MODEL,
      inputs: [diffQuery],
      parameters: { inputType: 'query', truncate: 'END' },
    });

    const queryEmbedding = embeddingsList.data[0];
    if (!queryEmbedding || queryEmbedding.vectorType !== 'dense') {
      throw new Error('[RAG] Failed to generate query embedding');
    }

    const queryVector = (queryEmbedding as { vectorType: 'dense'; values: number[] }).values;

    // Step 2: Query Pinecone
    const queryResult = await ns.query({
      vector: queryVector,
      topK,
      filter: { repositoryId: { $eq: repositoryId } },
      includeMetadata: true,
    });

    const matches = queryResult.matches ?? [];
    if (matches.length === 0) return [];

    // Step 3: Fetch full CodeChunk rows from PostgreSQL using the vector IDs
    const matchIds = matches.map((m) => m.id);
    const dbChunks = await this.prisma.codeChunk.findMany({
      where: { id: { in: matchIds } },
    });

    const dbMap = new Map(dbChunks.map((c) => [c.id, c]));

    // Step 4: Assemble enriched ContextSnippets in score-descending order
    const snippets: ContextSnippet[] = [];

    for (const match of matches) {
      const db = dbMap.get(match.id);
      if (!db) continue;

      const meta = match.metadata;

      snippets.push({
        id: match.id,
        score: match.score ?? 0,
        filePath: meta?.filePath ?? db.filePath,
        symbolName: meta?.symbolName ?? db.symbolName,
        nodeType: meta?.nodeType ?? db.nodeType,
        startLine: meta?.startLine ?? db.startLine,
        endLine: meta?.endLine ?? db.endLine,
        content: db.content,
        imports: db.imports,
        calls: db.calls,
      });
    }

    return snippets;
  }
}

export const ragService = new RAGService();
