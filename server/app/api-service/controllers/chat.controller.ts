import type { Request, Response } from 'express';
import { prisma } from '../../../package/db/prisma';
import { buildChatPrompt, runChat } from '../../../package/ai/chat';
import { resolveImportSpecifier } from '../../../package/ast/imports';
import type { ContextSnippet } from '../../worker-service/services/rag.service';
import { buildRepoAccessWhere } from '../middleware/auth';

/** Fan-out guards so one chat request stays cheap on multi-repo workspaces. */
const MAX_REPOS = 10;
const TOP_K_PER_REPO = 5;
const MAX_SNIPPETS = 8;
const MAX_DEPENDENCIES = 12;

/** Outgoing edges of the top snippet, shown as a "related code" affordance in chat. */
function collectDependencies(top: ContextSnippet): string[] {
  const deps = new Set<string>();

  for (const name of top.calls) {
    const trimmed = name.trim();
    if (trimmed) deps.add(trimmed);
  }
  for (const spec of top.imports) {
    const resolved = resolveImportSpecifier(spec, top.filePath);
    if (resolved) deps.add(resolved);
  }

  return [...deps].slice(0, MAX_DEPENDENCIES);
}

/**
 * POST /api/chat - RAG question answering across the indexed repositories.
 *
 * Embeds the question, retrieves the best matching code snippets from each
 * repository's Pinecone namespace, and asks the LLM to answer strictly from
 * that context with file citations.
 */
export async function chat(req: Request, res: Response): Promise<void> {
  try {
    const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
    const mode = req.body?.mode === 'simulate' ? 'simulate' : 'chat';
    const targetSymbol = typeof req.body?.symbol === 'string' ? req.body.symbol.trim() : '';
    const repoId =
      typeof req.body?.repoId === 'string' && req.body.repoId ? req.body.repoId : undefined;

    if (!question) {
      res.status(400).json({ error: 'A question is required.' });
      return;
    }

    const repos = await prisma.repository.findMany({
      where: {
        AND: [
          buildRepoAccessWhere(req),
          ...(repoId ? [{ id: repoId }] : []),
        ],
      },
      select: { id: true },
      take: MAX_REPOS,
    });

    if (repos.length === 0) {
      res.status(400).json({ error: 'No repositories indexed yet. Index a repository first.' });
      return;
    }

    if (mode === 'simulate' && targetSymbol) {
      const { blastRadiusService } = await import('../../worker-service/services/blastRadius.service');
      const repoIds = repos.map((r) => r.id);
      const targetChunks = await prisma.codeChunk.findMany({
        where: { repositoryId: { in: repoIds }, symbolName: targetSymbol },
        select: { id: true, repositoryId: true, filePath: true, symbolName: true, startLine: true, endLine: true, content: true },
        take: 5,
      });

      const blastNotes: string[] = [];
      for (const tc of targetChunks) {
        const impacts = await blastRadiusService.calculateBlastRadius(
          tc.repositoryId,
          [tc.filePath],
          [tc.symbolName],
        );
        blastNotes.push(
          `Target Symbol: ${tc.symbolName} (${tc.filePath}:${tc.startLine}-${tc.endLine})\n${tc.content}\n\nDownstream Blast Radius (${impacts.length} impacted symbols across up to 3 hops):\n` +
            (impacts.length > 0
              ? impacts.map((i) => `- [Hop ${i.hopDepth}] ${i.filePath} :: ${i.symbolName} (${i.reason})`).join('\n')
              : '- No downstream callers or importers found in index.'),
        );
      }

      const simContext =
        blastNotes.length > 0
          ? blastNotes.join('\n\n---\n\n')
          : `No indexed symbol named "${targetSymbol}" was found.`;

      const simPrompt = `What-If Refactor Simulation for symbol "${targetSymbol}".\nUser scenario: ${question}\nProduce a concrete, file-by-file migration checklist grounded strictly in the downstream callers and AST context below.`;
      const answer = await runChat(buildChatPrompt(simPrompt, simContext));
      res.json({
        answer,
        target_entity: targetSymbol,
      });
      return;
    }

    // Loaded lazily so the API service can boot (and serve health/stats/list)
    // even when Pinecone is not configured.
    const { ragService } = await import('../../worker-service/services/rag.service');

    const snippets: ContextSnippet[] = [];
    let attempted = 0;
    let failed = 0;

    for (const repo of repos) {
      attempted += 1;
      try {
        const hits = await ragService.retrieveContextForDiff(repo.id, question, TOP_K_PER_REPO);
        snippets.push(...hits);
      } catch (error) {
        failed += 1;
        console.warn(`[api] chat retrieval failed for repo ${repo.id}:`, (error as Error).message);
      }
    }

    snippets.sort((a, b) => b.score - a.score);
    const top = snippets.slice(0, MAX_SNIPPETS);
    const [topHit] = top;

    if (!topHit) {
      if (attempted > 0 && failed === attempted) {
        res
          .status(500)
          .json({ error: 'Vector search failed. Check the Pinecone configuration and try again.' });
        return;
      }
      res.json({
        answer:
          'No relevant code was found in the index for this question. Make sure a repository has been indexed and try rephrasing.',
      });
      return;
    }

    const topSymbolNames = [...new Set(top.map((s) => s.symbolName).filter(Boolean))];
    const topCallees = [...new Set(top.flatMap((s) => s.calls).filter(Boolean))].slice(0, 20);
    const repoIds = repos.map((r) => r.id);

    const [incomingCallers, outgoingDefs] = await Promise.all([
      topSymbolNames.length > 0
        ? prisma.codeChunk.findMany({
            where: { repositoryId: { in: repoIds }, calls: { hasSome: topSymbolNames } },
            select: { symbolName: true, filePath: true, calls: true },
            take: 15,
          })
        : [],
      topCallees.length > 0
        ? prisma.codeChunk.findMany({
            where: { repositoryId: { in: repoIds }, symbolName: { in: topCallees } },
            select: { symbolName: true, filePath: true, nodeType: true, startLine: true, endLine: true },
            take: 15,
          })
        : [],
    ]);

    const graphNotes: string[] = [];
    if (incomingCallers.length > 0) {
      graphNotes.push(
        'Incoming callers (1-hop graph expansion):\n' +
          incomingCallers
            .map((c) => `- ${c.symbolName} (${c.filePath}) calls: ${c.calls.filter((n) => topSymbolNames.includes(n)).join(', ')}`)
            .join('\n'),
      );
    }
    if (outgoingDefs.length > 0) {
      graphNotes.push(
        'Referenced callee definitions (1-hop graph expansion):\n' +
          outgoingDefs
            .map((d) => `- ${d.symbolName} (${d.nodeType}) at ${d.filePath}:${d.startLine}-${d.endLine}`)
            .join('\n'),
      );
    }

    const context = [
      ...top.map(
        (snippet) =>
          `File: ${snippet.filePath}\nSymbol: ${snippet.symbolName} (${snippet.nodeType}), lines ${snippet.startLine}-${snippet.endLine}\n${snippet.content}`,
      ),
      ...graphNotes,
    ].join('\n\n---\n\n');

    const answer = await runChat(buildChatPrompt(question, context));
    const dependencies = collectDependencies(topHit);

    res.json({
      answer,
      target_entity: topHit.symbolName,
      ...(dependencies.length > 0 ? { dependencies } : {}),
    });
  } catch (error) {
    console.error('[api] Error in /api/chat:', error);
    res.status(500).json({ error: error instanceof Error ? error.message : 'Chat failed' });
  }
}
