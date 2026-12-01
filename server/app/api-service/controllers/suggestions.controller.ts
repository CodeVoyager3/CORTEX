import type { Request, Response } from 'express';
import { prisma } from '../../../package/db/prisma';
import { buildRepoAccessWhere } from '../middleware/auth';

export interface DynamicPrompt {
  category: string;
  text: string;
  targetSymbol?: string;
}

export interface SuggestionChunkInput {
  symbolName: string;
  nodeType: string;
  filePath: string;
  calls: string[];
  imports: string[];
}

export function buildDynamicPrompts(chunks: SuggestionChunkInput[]): {
  prompts: DynamicPrompt[];
  topSymbols: Array<{ name: string; nodeType: string; filePath: string; depCount: number }>;
} {
  const seen = new Map<string, { name: string; nodeType: string; filePath: string; depCount: number }>();

  for (const c of chunks) {
    const name = c.symbolName?.trim();
    if (!name || name === 'anonymous' || name === 'default') continue;
    const depCount = c.calls.length + c.imports.length;
    const prev = seen.get(name);
    if (!prev || depCount > prev.depCount) {
      seen.set(name, { name, nodeType: c.nodeType, filePath: c.filePath, depCount });
    }
  }

  const ranked = Array.from(seen.values()).sort((a, b) => b.depCount - a.depCount);
  const topHub = ranked[0];
  const topClass = ranked.find((c) => c.nodeType === 'class');
  const routeFile = chunks.find((c) => /(route|controller|api|webhook|handler)/i.test(c.filePath));
  const authOrDbFile = chunks.find((c) => /(auth|prisma|db|schema|middleware|queue)/i.test(c.filePath));

  const prompts: DynamicPrompt[] = [];

  if (topHub) {
    prompts.push({
      category: 'Blast Radius',
      text: `What is the downstream blast radius if I refactor ${topHub.name} in ${topHub.filePath}?`,
      targetSymbol: topHub.name,
    });
  }
  if (routeFile) {
    prompts.push({
      category: 'Architecture',
      text: `Walk through the request lifecycle and error handling in ${routeFile.filePath}`,
    });
  }
  if (authOrDbFile) {
    prompts.push({
      category: 'Data & Auth',
      text: `How does ${authOrDbFile.filePath} manage state, connections, or security checks?`,
    });
  }
  if (topClass) {
    prompts.push({
      category: 'Class Design',
      text: `Explain the responsibilities and outgoing dependencies of ${topClass.name}`,
      targetSymbol: topClass.name,
    });
  }

  return {
    prompts: prompts.slice(0, 4),
    topSymbols: ranked.slice(0, 16),
  };
}

/**
 * GET /api/suggestions?repoId=
 * Synthesizes repository-specific starter prompts and top-degree symbols
 * deterministically from indexed AST chunks (zero LLM cost).
 */
export async function getDynamicSuggestions(req: Request, res: Response): Promise<void> {
  try {
    const repoId =
      typeof req.query.repoId === 'string' && req.query.repoId ? req.query.repoId : undefined;

    const repo = await prisma.repository.findFirst({
      where: {
        AND: [
          buildRepoAccessWhere(req),
          ...(repoId ? [{ id: repoId }] : []),
        ],
      },
      orderBy: { name: 'asc' },
      select: { id: true, owner: true, name: true },
    });

    if (!repo) {
      res.json({ repository: null, repositoryId: null, prompts: [], topSymbols: [] });
      return;
    }

    const chunks = await prisma.codeChunk.findMany({
      where: { repositoryId: repo.id },
      select: {
        symbolName: true,
        nodeType: true,
        filePath: true,
        calls: true,
        imports: true,
      },
      take: 250,
    });

    const { prompts, topSymbols } = buildDynamicPrompts(chunks);

    res.json({
      repository: `${repo.owner}/${repo.name}`,
      repositoryId: repo.id,
      prompts,
      topSymbols,
    });
  } catch (error) {
    console.error('[api] Error generating dynamic suggestions:', error);
    res.status(500).json({ error: 'Failed to generate suggestions' });
  }
}
