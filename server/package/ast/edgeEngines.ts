import { languageOf } from './languages';
import { extractPythonEdges, type ParsedFile } from './pyEdges';
import { extractTsSymbolEdgesAsync, type RepoSourceFile, type ResolvedSymbolEdge } from './tsEdges';

/** How sure a result is: worked out by a real type checker, or matched by name. */
export type Resolution = 'ts-morph' | 'pyright' | 'basic';

/**
 * Works out precisely who uses what in one language. All engines fill the same table, so reviews
 * don't care which one an edge came from. A language with no edges is matched by name.
 */
export interface EdgeEngine {
  name: Exclude<Resolution, 'basic'>;
  covers(filePath: string): boolean;
  /** null: not available here. */
  extract(files: RepoSourceFile[], parsed: ParsedFile[]): Promise<ResolvedSymbolEdge[] | null>;
}

const isPython = (filePath: string) => languageOf(filePath) === 'py';

export const EDGE_ENGINES: readonly EdgeEngine[] = [
  {
    name: 'ts-morph',
    covers: (filePath) => /^(js|ts|tsx)$/.test(languageOf(filePath) ?? ''),
    extract: extractTsSymbolEdgesAsync,
  },
  { name: 'pyright', covers: isPython, extract: extractPythonEdges },
];

export function engineFor(filePath: string): EdgeEngine | undefined {
  return EDGE_ENGINES.find((engine) => engine.covers(filePath));
}
