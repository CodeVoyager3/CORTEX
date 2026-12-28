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

function getExtendsTargetDir(tsconfigDirRel: string, rawContent?: string): string | null {
  const parsed = rawContent ? parseJsonc(rawContent) : null;
  const ext = parsed?.extends;
  if (typeof ext !== 'string' || (!ext.startsWith('.') && !ext.startsWith('/'))) return null;
  const baseDirAbs = tsconfigDirRel ? `${VIRTUAL_ROOT}/${tsconfigDirRel}` : VIRTUAL_ROOT;
  const targetAbs = path.posix.resolve(baseDirAbs, ext);
  const targetDirAbs = targetAbs.endsWith('.json') ? path.posix.dirname(targetAbs) : targetAbs;
  const rel = fromVirtualPath(targetDirAbs);
  return rel === '.' ? '' : rel;
}

function extractFirstExportString(entry: unknown): string | null {
  if (typeof entry === 'string') return entry;
  if (!entry || typeof entry !== 'object') return null;
  const obj = entry as Record<string, unknown>;
  for (const key of ['import', 'default', 'require', 'types']) {
    if (key in obj) {
      const found = extractFirstExportString(obj[key]);
      if (found) return found;
    }
  }
  return null;
}

function resolveExportCandidate(
  pkgDirRel: string,
  targetRel: string,
  repoFileSet: Set<string>,
): string | null {
  const cleanTarget = targetRel.replace(/^\.\//, '');
  const base = pkgDirRel ? `${pkgDirRel}/${cleanTarget}` : cleanTarget;
  if (repoFileSet.has(base)) return base;

  // Rewrite built output paths (e.g. ./dist/mutation/index.mjs) back to ./src/*
  const strippedExt = cleanTarget.replace(/\.(d\.)?(mjs|cjs|mts|cts|js|jsx|ts|tsx)$/i, '');
  const candidates = new Set<string>([strippedExt]);
  if (/^(dist|build|lib|out)\//.test(strippedExt)) {
    candidates.add(strippedExt.replace(/^(dist|build|lib|out)\//, 'src/'));
  }

  for (const stem of candidates) {
    for (const ext of ['.ts', '.tsx', '.mts', '.js', '.jsx', '/index.ts', '/index.tsx']) {
      const rel = pkgDirRel ? `${pkgDirRel}/${stem}${ext}` : `${stem}${ext}`;
      if (repoFileSet.has(rel)) return rel;
    }
  }
  return null;
}

function buildPackageExportPaths(
  pkgJsonFiles: Map<string, string>,
  repoFileSet: Set<string>,
): { paths: Record<string, string[]>; packageNames: Set<string>; pkgDirs: Set<string> } {
  const paths: Record<string, string[]> = {};
  const packageNames = new Set<string>();
  const pkgDirs = new Set<string>();

  for (const [pkgDir, raw] of pkgJsonFiles.entries()) {
    try {
      const pkg = JSON.parse(raw) as { name?: unknown; exports?: unknown };
      if (typeof pkg.name !== 'string' || !pkg.name.trim()) continue;
      if (!pkg.exports || typeof pkg.exports !== 'object' || Array.isArray(pkg.exports)) continue;

      const pkgName = pkg.name.trim();
      let mappedAny = false;
      for (const [subpath, target] of Object.entries(pkg.exports as Record<string, unknown>)) {
        if (subpath === './package.json' || subpath.includes('*')) continue;
        const rawTarget = extractFirstExportString(target);
        if (!rawTarget) continue;
        const resolved = resolveExportCandidate(pkgDir, rawTarget, repoFileSet);
        if (!resolved) continue;

        const specifier = subpath === '.' ? pkgName : `${pkgName}/${subpath.replace(/^\.\//, '')}`;
        if (!paths[specifier]) {
          paths[specifier] = [`${VIRTUAL_ROOT}/${resolved}`];
          mappedAny = true;
        }
      }

      if (mappedAny) {
        packageNames.add(pkgName);
        pkgDirs.add(pkgDir);
      }
    } catch {
      // Ignore malformed package.json
    }
  }

  return { paths, packageNames, pkgDirs };
}

function buildCompilerOptionsForTsConfig(
  tsconfigDirRel: string,
  tsconfigMap: Map<string, string>,
  exportPaths: Record<string, string[]>,
): CompilerOptions {
  const baseDirAbs = tsconfigDirRel ? `${VIRTUAL_ROOT}/${tsconfigDirRel}` : VIRTUAL_ROOT;

  // Walk `extends` chain so child tsconfigs inherit parent baseUrl/paths when unset.
  const chain: Array<{ dir: string; opts: Record<string, any> }> = [];
  const seenDirs = new Set<string>();
  let currDir: string | null = tsconfigDirRel;
  while (currDir !== null && !seenDirs.has(currDir) && chain.length < 6) {
    seenDirs.add(currDir);
    const raw = tsconfigMap.get(currDir);
    const parsed = raw ? parseJsonc(raw) : null;
    if (parsed?.compilerOptions && typeof parsed.compilerOptions === 'object') {
      chain.push({ dir: currDir, opts: parsed.compilerOptions });
    }
    currDir = raw ? getExtendsTargetDir(currDir, raw) : null;
  }

  let baseUrl = baseDirAbs;
  let mergedPaths: Record<string, string[]> = {};
  for (let i = chain.length - 1; i >= 0; i--) {
    const entry = chain[i]!;
    const entryBaseAbs = entry.dir ? `${VIRTUAL_ROOT}/${entry.dir}` : VIRTUAL_ROOT;
    if (typeof entry.opts.baseUrl === 'string') {
      baseUrl = path.posix.resolve(entryBaseAbs, entry.opts.baseUrl);
    }
    if (entry.opts.paths && typeof entry.opts.paths === 'object') {
      const pathsBase = baseUrl;
      for (const [pattern, targets] of Object.entries(entry.opts.paths)) {
        if (!Array.isArray(targets)) continue;
        mergedPaths[pattern] = targets
          .filter((t): t is string => typeof t === 'string')
          .map((t) => {
            if (t.startsWith('/')) return t;
            const abs = path.posix.resolve(entryBaseAbs, t);
            return path.posix.relative(pathsBase, abs) || '.';
          });
      }
    }
  }

  // Merge package.json `exports` self-import mappings without overriding explicit tsconfig paths.
  for (const [specifier, targets] of Object.entries(exportPaths)) {
    if (!mergedPaths[specifier]) {
      mergedPaths[specifier] = targets;
    }
  }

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
    baseUrl,
  };

  if (Object.keys(mergedPaths).length > 0) {
    options.paths = mergedPaths;
  }

  return options;
}

function unwrapExpression(expr: Node): Node {
  let current = expr;
  while (
    Node.isParenthesizedExpression(current) ||
    Node.isAsExpression(current) ||
    Node.isTypeAssertion(current) ||
    Node.isSatisfiesExpression(current) ||
    Node.isNonNullExpression(current)
  ) {
    current = current.getExpression();
  }
  return current;
}

function isModuleScopedVarDecl(varDecl: Node): boolean {
  const declList = varDecl.getParent();
  const varStmt = declList?.getParent();
  const container = varStmt?.getParent();
  return Boolean(container && Node.isSourceFile(container));
}

/**
 * Resolves the enclosing top-level callable symbol (module-level function/arrow,
 * class method, or class) for a call site. Returning the outermost non-class
 * enclosing function keeps local returned closures (e.g. `useBoundStore` inside
 * `createImpl`) connected to the externally callable symbol.
 */
function findEnclosingSymbol(node: Node): { name: string; line: number } | null {
  let best: { name: string; line: number } | null = null;
  let curr: Node | undefined = node.getParent();
  while (curr) {
    if (Node.isFunctionDeclaration(curr)) {
      const name = curr.getName();
      if (name) best = { name, line: curr.getStartLineNumber() };
    } else if (Node.isMethodDeclaration(curr)) {
      const name = curr.getName();
      if (name) return { name, line: curr.getStartLineNumber() };
    } else if (Node.isVariableDeclaration(curr)) {
      const rawInit = curr.getInitializer();
      const init = rawInit ? unwrapExpression(rawInit) : undefined;
      if (init && (Node.isArrowFunction(init) || Node.isFunctionExpression(init))) {
        best = { name: curr.getName(), line: curr.getStartLineNumber() };
      }
    } else if (Node.isClassDeclaration(curr)) {
      const name = curr.getName();
      if (name && !best) best = { name, line: curr.getStartLineNumber() };
    }
    curr = curr.getParent();
  }
  return best;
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

  // Emit module-level value alias / cast / HOF factory binding edges:
  //   - `export const persist = persistImpl as unknown as Persist` -> persist -> persistImpl
  //   - `const useSWR = withArgs<SWRHook>(useSWRHandler)` -> useSWR -> useSWRHandler
  //   - `const useSWRImmutable = withMiddleware(useSWR, immutable)` -> useSWRImmutable -> useSWR, immutable
  const emitBindingEdge = (
    fromSymbol: string,
    fromLine: number,
    ident: Node,
  ): void => {
    const rawSymbol = checker.getSymbolAtLocation(ident);
    const resolvedSymbol = unwrapAliasedSymbol(rawSymbol);
    if (!resolvedSymbol) return;

    const decls = resolvedSymbol.getDeclarations();
    if (decls.length === 0) return;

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
  };

  const varDecls = sourceFile.getDescendantsOfKind(SyntaxKind.VariableDeclaration);
  for (const varDecl of varDecls) {
    if (!isModuleScopedVarDecl(varDecl)) continue;
    const rawInit = varDecl.getInitializer();
    if (!rawInit) continue;
    const init = unwrapExpression(rawInit);
    const fromSymbol = varDecl.getName();
    const fromLine = varDecl.getStartLineNumber();

    if (Node.isIdentifier(init)) {
      emitBindingEdge(fromSymbol, fromLine, init);
    } else if (Node.isCallExpression(init)) {
      for (const arg of init.getArguments()) {
        const unwrappedArg = unwrapExpression(arg);
        if (Node.isIdentifier(unwrappedArg)) {
          emitBindingEdge(fromSymbol, fromLine, unwrappedArg);
        }
      }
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
  exportPaths: Record<string, string[]>;
  packageNames: Set<string>;
  pkgDirs: Set<string>;
} | null {
  const tsJsFiles = files
    .map((f) => ({ path: normRel(f.path), content: f.content }))
    .filter((f) => TS_JS_EXT_RE.test(f.path));

  if (tsJsFiles.length === 0) return null;

  const repoFileSet = new Set(tsJsFiles.map((f) => f.path));

  // Discover every tsconfig.json and package.json (skipping nested variants inside node_modules/dist)
  const tsconfigMap = new Map<string, string>();
  const pkgJsonMap = new Map<string, string>();
  for (const f of files) {
    const rel = normRel(f.path);
    if (rel === 'tsconfig.json' || rel.endsWith('/tsconfig.json')) {
      const dir = path.posix.dirname(rel);
      tsconfigMap.set(dir === '.' ? '' : dir, f.content);
    } else if (rel === 'package.json' || rel.endsWith('/package.json')) {
      const dir = path.posix.dirname(rel);
      pkgJsonMap.set(dir === '.' ? '' : dir, f.content);
    }
  }

  const { paths: exportPaths, packageNames, pkgDirs } = buildPackageExportPaths(
    pkgJsonMap,
    repoFileSet,
  );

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

  return { repoFileSet, tsconfigMap, grouped, exportPaths, packageNames, pkgDirs };
}

/**
 * Collects dependency files needed by a tsconfig scope so child configs with `extends`
 * (e.g. `test/tsconfig.json -> ../tsconfig.json`) or self-package `exports` imports
 * (e.g. `import useSWR from 'swr'`) can resolve declarations across scopes without
 * re-emitting duplicate edges for the dependency files.
 */
function collectDependencyFilesForScope(
  dir: string,
  groupFiles: RepoSourceFile[],
  tsconfigMap: Map<string, string>,
  grouped: Map<string, RepoSourceFile[]>,
  packageNames: Set<string>,
  pkgDirs: Set<string>,
): RepoSourceFile[] {
  const ownPaths = new Set(groupFiles.map((f) => f.path));
  const depMap = new Map<string, RepoSourceFile>();
  const addGroup = (targetDir: string) => {
    const targetFiles = grouped.get(targetDir);
    if (!targetFiles) return;
    for (const f of targetFiles) {
      if (!ownPaths.has(f.path) && !depMap.has(f.path)) {
        depMap.set(f.path, f);
      }
    }
  };

  // 1. Mount files belonging to ancestor tsconfigs linked via `extends`.
  const seen = new Set<string>([dir]);
  let curr: string | null = tsconfigMap.has(dir) ? getExtendsTargetDir(dir, tsconfigMap.get(dir)) : null;
  while (curr !== null && !seen.has(curr) && seen.size < 6) {
    seen.add(curr);
    addGroup(curr);
    const parentRaw = tsconfigMap.get(curr);
    curr = parentRaw ? getExtendsTargetDir(curr, parentRaw) : null;
  }

  // 2. If any file in this scope imports a repo package by name, mount that package's tsconfig group.
  if (packageNames.size > 0) {
    const nameRe = new RegExp(
      `from\\s+['"](?:${[...packageNames].map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?:/|['"])`,
    );
    if (groupFiles.some((f) => nameRe.test(f.content))) {
      for (const pDir of pkgDirs) {
        if (pDir !== dir) addGroup(pDir);
      }
    }
  }

  return [...depMap.values()];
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

  const { repoFileSet, tsconfigMap, grouped, exportPaths, packageNames, pkgDirs } = prepared;
  const allEdges: ResolvedSymbolEdge[] = [];

  for (const [dir, groupFiles] of grouped.entries()) {
    try {
      const compilerOptions = buildCompilerOptionsForTsConfig(dir, tsconfigMap, exportPaths);
      const project = new Project({
        useInMemoryFileSystem: true,
        skipAddingFilesFromTsConfig: true,
        compilerOptions,
      });

      const depFiles = collectDependencyFilesForScope(
        dir,
        groupFiles,
        tsconfigMap,
        grouped,
        packageNames,
        pkgDirs,
      );
      for (const file of depFiles) {
        project.createSourceFile(toVirtualPath(file.path), file.content, { overwrite: true });
      }

      const addedFiles: SourceFile[] = [];
      for (const file of groupFiles) {
        addedFiles.push(
          project.createSourceFile(toVirtualPath(file.path), file.content, { overwrite: true }),
        );
      }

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

  const { repoFileSet, tsconfigMap, grouped, exportPaths, packageNames, pkgDirs } = prepared;
  const allEdges: ResolvedSymbolEdge[] = [];

  for (const [dir, groupFiles] of grouped.entries()) {
    try {
      const compilerOptions = buildCompilerOptionsForTsConfig(dir, tsconfigMap, exportPaths);
      const project = new Project({
        useInMemoryFileSystem: true,
        skipAddingFilesFromTsConfig: true,
        compilerOptions,
      });

      const depFiles = collectDependencyFilesForScope(
        dir,
        groupFiles,
        tsconfigMap,
        grouped,
        packageNames,
        pkgDirs,
      );
      for (let i = 0; i < depFiles.length; i++) {
        if (i > 0 && i % 15 === 0) {
          await yieldToEventLoop();
        }
        const file = depFiles[i]!;
        project.createSourceFile(toVirtualPath(file.path), file.content, { overwrite: true });
      }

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
