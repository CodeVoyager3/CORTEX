import path from 'node:path';
import {
  Project,
  SyntaxKind,
  Node,
  ModuleResolutionKind,
  ScriptTarget,
  ModuleKind,
  ts,
  type CompilerOptions,
  type SourceFile,
  type Symbol as TsSymbol,
  type TypeChecker,
} from 'ts-morph';

export interface RepoSourceFile {
  path: string;
  content: string;
}

export interface ResolvedSymbolEdge {
  fromFile: string;
  fromSymbol: string;
  fromLine: number;
  toFile: string;
  toSymbol: string;
  toLine: number;
  kind: 'call';
}

export type EdgeResolutionTier = 'ts-morph' | 'basic';

const TS_JS_EXT_RE = /\.(ts|tsx|js|jsx)$/i;
const BASIC_LANG_EXT_RE = /\.(py|cpp|cc|cxx)$/i;
const VIRTUAL_ROOT = '/repo';

export function getEdgeResolutionTier(filePath: string): EdgeResolutionTier | null {
  if (TS_JS_EXT_RE.test(filePath)) return 'ts-morph';
  if (BASIC_LANG_EXT_RE.test(filePath)) return 'basic';
  return null;
}

function normRel(p: string): string {
  return p.replace(/\\/g, '/').replace(/^\/+/, '');
}

function toVirtualPath(relPath: string): string {
  return `${VIRTUAL_ROOT}/${normRel(relPath)}`;
}

function fromVirtualPath(absPath: string): string {
  const norm = absPath.replace(/\\/g, '/');
  if (norm.startsWith(`${VIRTUAL_ROOT}/`)) return norm.slice(VIRTUAL_ROOT.length + 1);
  return norm.replace(/^\/+/, '');
}

function parseJsonc(raw: string): Record<string, any> | null {
  try {
    // Strip /* block comments */, // line comments (not inside strings), and trailing commas
    let out = '';
    let inString = false;
    let escape = false;
    for (let i = 0; i < raw.length; i++) {
      const ch = raw[i]!;
      const next = raw[i + 1];
      if (inString) {
        out += ch;
        if (escape) {
          escape = false;
        } else if (ch === '\\') {
          escape = true;
        } else if (ch === '"') {
          inString = false;
        }
        continue;
      }
      if (ch === '"') {
        inString = true;
        out += ch;
        continue;
      }
      if (ch === '/' && next === '/') {
        while (i < raw.length && raw[i] !== '\n') i++;
        out += '\n';
        continue;
      }
      if (ch === '/' && next === '*') {
        i += 2;
        while (i < raw.length && !(raw[i] === '*' && raw[i + 1] === '/')) i++;
        i++;
        continue;
      }
      out += ch;
    }
    const cleaned = out.replace(/,\s*([}\]])/g, '$1');
    const parsed = JSON.parse(cleaned);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

function buildCompilerOptionsForTsConfig(
  tsconfigDirRel: string,
  rawContent?: string,
): CompilerOptions {
  const baseDirAbs = tsconfigDirRel ? `${VIRTUAL_ROOT}/${tsconfigDirRel}` : VIRTUAL_ROOT;
  const parsed = rawContent ? parseJsonc(rawContent) : null;
  const rawOpts: Record<string, any> = parsed?.compilerOptions ?? {};

  const options: CompilerOptions = {
    allowJs: true,
    checkJs: false,
    noEmit: true,
    skipLibCheck: true,
    strict: false,
    target: ScriptTarget.ES2022,
    module: ModuleKind.ESNext,
    moduleResolution: ModuleResolutionKind.Bundler,
    jsx: ts.JsxEmit.ReactJSX,
    baseUrl:
      typeof rawOpts.baseUrl === 'string'
        ? path.posix.resolve(baseDirAbs, rawOpts.baseUrl)
        : baseDirAbs,
  };

  if (rawOpts.paths && typeof rawOpts.paths === 'object') {
    const resolvedPaths: Record<string, string[]> = {};
    const pathsBase = options.baseUrl ?? baseDirAbs;
    for (const [pattern, targets] of Object.entries(rawOpts.paths)) {
      if (!Array.isArray(targets)) continue;
      resolvedPaths[pattern] = targets
        .filter((t): t is string => typeof t === 'string')
        .map((t) => {
          // ts-morph resolves paths relative to baseUrl when relative, or absolute
          if (t.startsWith('/')) return t;
          const abs = path.posix.resolve(baseDirAbs, t);
          return path.posix.relative(pathsBase, abs) || '.';
        });
    }
    options.paths = resolvedPaths;
  }

  return options;
}

function findEnclosingSymbol(node: Node): { name: string; line: number } | null {
  let curr: Node | undefined = node.getParent();
  while (curr) {
    if (Node.isFunctionDeclaration(curr)) {
      const name = curr.getName();
      if (name) return { name, line: curr.getStartLineNumber() };
    }
    if (Node.isMethodDeclaration(curr)) {
      const name = curr.getName();
      if (name) return { name, line: curr.getStartLineNumber() };
    }
    if (Node.isVariableDeclaration(curr)) {
      const init = curr.getInitializer();
      if (init && (Node.isArrowFunction(init) || Node.isFunctionExpression(init))) {
        return { name: curr.getName(), line: curr.getStartLineNumber() };
      }
    }
    if (Node.isClassDeclaration(curr)) {
      const name = curr.getName();
      if (name) return { name, line: curr.getStartLineNumber() };
    }
    curr = curr.getParent();
  }
  return null;
}

function getTargetSymbolName(decl: Node, fallback: string): string {
  if (Node.isFunctionDeclaration(decl) || Node.isClassDeclaration(decl)) {
    return decl.getName() ?? fallback;
  }
  if (Node.isMethodDeclaration(decl) || Node.isPropertyDeclaration(decl) || Node.isVariableDeclaration(decl)) {
    return decl.getName();
  }
  if (Node.isPropertyAssignment(decl)) {
    return decl.getName();
  }
  return fallback;
}

function unwrapAliasedSymbol(symbol: TsSymbol | undefined): TsSymbol | undefined {
  if (!symbol) return undefined;
  let current: TsSymbol | undefined = symbol;
  let guard = 0;
  while (current && current.isAlias() && guard < 8) {
    const next = current.getAliasedSymbol();
    if (!next || next === current) break;
    current = next;
    guard++;
  }
  return current;
}

function resolveSourceFileEdges(
  checker: TypeChecker,
  sourceFile: SourceFile,
  repoFileSet: Set<string>,
  seen: Set<string>,
  edges: ResolvedSymbolEdge[],
): void {
  const fromFile = fromVirtualPath(sourceFile.getFilePath());
  const callExprs = sourceFile.getDescendantsOfKind(SyntaxKind.CallExpression);

  for (const callExpr of callExprs) {
    const expr = callExpr.getExpression();
    const targetNode = Node.isPropertyAccessExpression(expr)
      ? expr.getNameNode()
      : expr;

    const rawSymbol = checker.getSymbolAtLocation(targetNode);
    const resolvedSymbol = unwrapAliasedSymbol(rawSymbol);
    if (!resolvedSymbol) continue;

    const decls = resolvedSymbol.getDeclarations();
    if (decls.length === 0) continue;

    const enclosing = findEnclosingSymbol(callExpr);
    const fromSymbol = enclosing?.name ?? '<module>';
    const fromLine = callExpr.getStartLineNumber();

    for (const decl of decls) {
      const declFile = decl.getSourceFile();
      const toFile = fromVirtualPath(declFile.getFilePath());
      if (!repoFileSet.has(toFile)) continue;

      const toSymbol = getTargetSymbolName(decl, resolvedSymbol.getName());
      if (!toSymbol || (toFile === fromFile && toSymbol === fromSymbol)) continue;

      const toLine = decl.getStartLineNumber();
      const key = `${fromFile}:${fromLine}:${fromSymbol}->${toFile}:${toLine}:${toSymbol}`;
      if (seen.has(key)) continue;
      seen.add(key);

      edges.push({
        fromFile,
        fromSymbol,
        fromLine,
        toFile,
        toSymbol,
        toLine,
        kind: 'call',
      });
    }
  }
}

function resolveProjectEdges(
  project: Project,
  sourceFiles: SourceFile[],
  repoFileSet: Set<string>,
): ResolvedSymbolEdge[] {
  const checker = project.getTypeChecker();
  const edges: ResolvedSymbolEdge[] = [];
  const seen = new Set<string>();

  for (const sourceFile of sourceFiles) {
    resolveSourceFileEdges(checker, sourceFile, repoFileSet, seen, edges);
  }

  return edges;
}

const yieldToEventLoop = () => new Promise<void>((resolve) => setImmediate(resolve));

function groupTsJsFilesByTsConfig(files: RepoSourceFile[]): {
  repoFileSet: Set<string>;
  tsconfigMap: Map<string, string>;
  grouped: Map<string, RepoSourceFile[]>;
} | null {
  const tsJsFiles = files
    .map((f) => ({ path: normRel(f.path), content: f.content }))
    .filter((f) => TS_JS_EXT_RE.test(f.path));

  if (tsJsFiles.length === 0) return null;

  const repoFileSet = new Set(tsJsFiles.map((f) => f.path));

  // Discover every tsconfig.json (skipping nested variants inside node_modules/dist)
  const tsconfigMap = new Map<string, string>();
  for (const f of files) {
    const rel = normRel(f.path);
    if (rel === 'tsconfig.json' || rel.endsWith('/tsconfig.json')) {
      const dir = path.posix.dirname(rel);
      tsconfigMap.set(dir === '.' ? '' : dir, f.content);
    }
  }

  // Group files by nearest ancestor tsconfig directory (deepest match wins)
  const tsconfigDirs = [...tsconfigMap.keys()].sort((a, b) => b.length - a.length);
  const grouped = new Map<string, RepoSourceFile[]>();

  for (const file of tsJsFiles) {
    let matchedDir = '';
    for (const dir of tsconfigDirs) {
      if (dir === '' || file.path.startsWith(`${dir}/`)) {
        matchedDir = dir;
        break;
      }
    }
    let list = grouped.get(matchedDir);
    if (!list) {
      list = [];
      grouped.set(matchedDir, list);
    }
    list.push(file);
  }

  return { repoFileSet, tsconfigMap, grouped };
}

/**
 * Extracts verified, declaration-resolved call edges for TypeScript and JavaScript
 * files using one in-memory `ts-morph` Project per `tsconfig.json`.
 *
 * Python and C++ files are intentionally skipped here and remain labelled `basic`
 * (Tree-sitter name-matching fallback).
 */
export function extractTsSymbolEdges(files: RepoSourceFile[]): ResolvedSymbolEdge[] {
  const prepared = groupTsJsFilesByTsConfig(files);
  if (!prepared) return [];

  const { repoFileSet, tsconfigMap, grouped } = prepared;
  const allEdges: ResolvedSymbolEdge[] = [];

  for (const [dir, groupFiles] of grouped.entries()) {
    try {
      const compilerOptions = buildCompilerOptionsForTsConfig(dir, tsconfigMap.get(dir));
      const project = new Project({
        useInMemoryFileSystem: true,
        skipAddingFilesFromTsConfig: true,
        compilerOptions,
      });

      const addedFiles: SourceFile[] = [];
      for (const file of groupFiles) {
        addedFiles.push(
          project.createSourceFile(toVirtualPath(file.path), file.content, { overwrite: true }),
        );
      }

      // Also mount declaration/target files from other tsconfigs only when needed is avoided
      // to keep memory bounded on 512MB containers; each tsconfig stays isolated.
      allEdges.push(...resolveProjectEdges(project, addedFiles, repoFileSet));
    } catch (err) {
      console.warn(`[tsEdges] Failed to analyze tsconfig scope "${dir || '<root>'}":`, (err as Error).message);
    }
  }

  return allEdges;
}

/**
 * Async cooperative variant of `extractTsSymbolEdges` that periodically yields
 * back to the Node.js event loop so HTTP/CORS preflight requests stay responsive
 * while background workers analyze large repositories on single-core containers.
 */
export async function extractTsSymbolEdgesAsync(
  files: RepoSourceFile[],
): Promise<ResolvedSymbolEdge[]> {
  const prepared = groupTsJsFilesByTsConfig(files);
  if (!prepared) return [];

  const { repoFileSet, tsconfigMap, grouped } = prepared;
  const allEdges: ResolvedSymbolEdge[] = [];

  for (const [dir, groupFiles] of grouped.entries()) {
    try {
      const compilerOptions = buildCompilerOptionsForTsConfig(dir, tsconfigMap.get(dir));
      const project = new Project({
        useInMemoryFileSystem: true,
        skipAddingFilesFromTsConfig: true,
        compilerOptions,
      });

      const addedFiles: SourceFile[] = [];
      for (let i = 0; i < groupFiles.length; i++) {
        if (i > 0 && i % 10 === 0) {
          await yieldToEventLoop();
        }
        const file = groupFiles[i]!;
        addedFiles.push(
          project.createSourceFile(toVirtualPath(file.path), file.content, { overwrite: true }),
        );
      }

      await yieldToEventLoop();
      const checker = project.getTypeChecker();
      const edges: ResolvedSymbolEdge[] = [];
      const seen = new Set<string>();

      for (let i = 0; i < addedFiles.length; i++) {
        if (i > 0 && i % 5 === 0) {
          await yieldToEventLoop();
        }
        resolveSourceFileEdges(checker, addedFiles[i]!, repoFileSet, seen, edges);
      }

      allEdges.push(...edges);
    } catch (err) {
      console.warn(`[tsEdges] Failed to analyze tsconfig scope "${dir || '<root>'}":`, (err as Error).message);
    }
  }

  return allEdges;
}
