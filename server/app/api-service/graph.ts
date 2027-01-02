import { prisma } from '../../package/db/prisma';
import { MODULE_SYMBOL } from '../../package/ast/languages';
import { changeId, linkImpact, ROOT, TOP_LEVEL, type ImpactLink, type ImpactedChunk } from '../worker-service/services/blastRadius.service';

/** Header prototypes and constants only help with matching; the definition is what people look for. */
export const DEFINITIONS = { notIn: ['declaration', 'variable', 'field'] };

/** "Class.method" and "Class::method" without the class. */
export const bareName = (symbol: string): string => symbol.replace(/^.*(?:\.|::)(?=[^.:])/, '');

type Place = { filePath: string; symbolName: string };

/** Links can start in code that isn't stored on its own, such as a constant. Those can't be opened. */
export async function findOpenable(repositoryId: string, places: readonly Place[]): Promise<(place: Place) => boolean> {
  const stored = places.length === 0 ? [] : await prisma.codeChunk.findMany({
    where: {
      repositoryId,
      nodeType: DEFINITIONS,
      filePath: { in: [...new Set(places.map((n) => n.filePath))] },
      symbolName: { in: [...new Set(places.flatMap((n) => [n.symbolName, bareName(n.symbolName)]))] },
    },
    select: { filePath: true, symbolName: true },
  });
  const keys = new Set(stored.map((c) => `${c.filePath}::${c.symbolName}`));
  return ({ filePath, symbolName }) => keys.has(`${filePath}::${symbolName}`) || keys.has(`${filePath}::${bareName(symbolName)}`);
}

export interface ReviewGraph {
  changed: Array<{ id: string; name: string; file: string }>;
  links: ImpactLink[];
}

/** The graph of a finished review: what was changed, and how that reaches each result. */
export function graphOfReview(results: readonly ImpactedChunk[], changedSymbols: readonly string[]): ReviewGraph {
  // Reviews from before links were saved only know what each result was reached through.
  const links = results.some((r) => r.links)
    ? results.flatMap((r) => (r.links ?? []).map((link) => ({ from: r.id, ...link })))
    : linkImpact(new Map(changedSymbols.map((name) => [`::${name}`, changeId('', name)])), results, []);
  const listed = new Set(results.map((r) => r.id));
  const changed = [...new Set(links.map((l) => l.to))].filter((id) => !listed.has(id)).map((id) => {
    if (id === ROOT) return { id, name: 'This pull request', file: '' };
    const key = id.slice(id.indexOf(':') + 1);
    const at = key.indexOf('::');
    const symbol = key.slice(at + 2);
    return { id, name: symbol === MODULE_SYMBOL ? TOP_LEVEL : symbol, file: key.slice(0, at) };
  });
  return { changed, links };
}
