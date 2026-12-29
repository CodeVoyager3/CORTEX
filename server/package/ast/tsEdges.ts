import path from 'node:path';
import {
  Project,
  ModuleResolutionKind,
  ScriptTarget,
  ModuleKind,
  ts,
  type CompilerOptions,
  type SourceFile,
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

const TS_JS_EXT_RE = /\.(ts|tsx|js|jsx|mjs|cjs|mts|cts)$/i;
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

/** Resolves a relative `extends` to the config file's repo path. */
function getExtendsTarget(fromFile: string, rawContent: string | undefined): string | null {
  const parsed = rawContent ? parseJsonc(rawContent) : null;
  const ext = Array.isArray(parsed?.extends) ? parsed.extends[parsed.extends.length - 1] : parsed?.extends;
  if (typeof ext !== 'string' || !ext.startsWith('.')) return null;
  const target = path.posix.join(path.posix.dirname(fromFile), ext);
  return target.endsWith('.json') ? target : `${target}.json`;
}

function collectExportStrings(entry: unknown, out: string[] = []): string[] {
  if (typeof entry === 'string') out.push(entry);
  else if (entry && typeof entry === 'object') {
    for (const value of Object.values(entry as Record<string, unknown>)) collectExportStrings(value, out);
  }
  return out;
}

const SOURCE_EXTS = ['.ts', '.tsx', '.mts', '.cts', '.js', '.jsx', '.mjs', '.cjs'];

function resolveStem(stem: string, repoFileSet: Set<string>): string | null {
  if (repoFileSet.has(stem)) return stem;
  for (const ext of SOURCE_EXTS) {
    if (repoFileSet.has(`${stem}${ext}`)) return `${stem}${ext}`;
  }
  for (const ext of SOURCE_EXTS) {
    if (repoFileSet.has(`${stem}/index${ext}`)) return `${stem}/index${ext}`;
  }
  return null;
}

/** Maps a package entry point (often a built file) back to the source file in the repo. */
function resolvePackageEntry(
  pkgDirRel: string,
  subpath: string,
  targets: string[],
  repoFileSet: Set<string>,
): string | null {
  const join = (p: string) => path.posix.join(pkgDirRel || '.', p);
  const strip = (t: string) => t.replace(/^\.\//, '').replace(/(\.d)?\.[mc]?[jt]sx?$/i, '');
  const stems: string[] = [];
  // 1. A target that already points at source wins.
  for (const t of targets) if (/^(\.\/)?src\//.test(t)) stems.push(join(strip(t)));
  // 2. Built output rewritten to src/.
  for (const t of targets) {
    const built = /^(dist|build|lib|out)\/(?:(?:esm|cjs|es|modern|legacy|types)\/)?(.*)$/.exec(strip(t));
    if (built) stems.push(join(`src/${built[2]}`));
  }
  // 3. Conventional source locations for this subpath.
  const rest = subpath === '.' ? 'index' : subpath.replace(/^\.\//, '');
  stems.push(join(`src/${rest}`), join(`source/${rest}`));
  // 4. The literal target.
  for (const t of targets) stems.push(join(strip(t)));
  if (subpath !== '.') stems.push(join(rest));

  for (const stem of stems) {
    const hit = resolveStem(stem, repoFileSet);
    if (hit) return hit;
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
      const pkg = JSON.parse(raw) as Record<string, unknown>;
      if (typeof pkg.name !== 'string' || !pkg.name.trim()) continue;
      const pkgName = pkg.name.trim();

      const exp = pkg.exports;
      let entries: Array<[string, unknown]> = [];
      if (exp && typeof exp === 'object' && !Array.isArray(exp)) {
        const obj = exp as Record<string, unknown>;
        entries = Object.keys(obj).some((k) => k.startsWith('.')) ? Object.entries(obj) : [['.', obj]];
      } else if (typeof exp === 'string') {
        entries = [['.', exp]];
      }
      if (!entries.some(([k]) => k === '.')) {
        entries.push(['.', [pkg.source, pkg.module, pkg.main, pkg.types].filter(Boolean)]);
      }

      for (const [subpath, target] of entries) {
        if (subpath === './package.json' || subpath.includes('*')) continue;
        const resolved = resolvePackageEntry(pkgDir, subpath, collectExportStrings(target), repoFileSet);
        if (!resolved) continue;
        const specifier = subpath === '.' ? pkgName : `${pkgName}/${subpath.replace(/^\.\//, '')}`;
        if (!paths[specifier]) {
          paths[specifier] = [`${VIRTUAL_ROOT}/${resolved}`];
          packageNames.add(pkgName);
          pkgDirs.add(pkgDir);
        }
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
  const seenFiles = new Set<string>();
  let currFile: string | null = path.posix.join(tsconfigDirRel || '.', 'tsconfig.json');
  while (currFile !== null && !seenFiles.has(currFile) && seenFiles.size < 6) {
    seenFiles.add(currFile);
    const raw = tsconfigMap.get(currFile);
    const parsed = raw ? parseJsonc(raw) : null;
    if (parsed?.compilerOptions && typeof parsed.compilerOptions === 'object') {
      const dir = path.posix.dirname(currFile);
      chain.push({ dir: dir === '.' ? '' : dir, opts: parsed.compilerOptions });
    }
    currFile = raw ? getExtendsTarget(currFile, raw) : null;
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

function unwrapTs(expr: ts.Expression): ts.Expression {
  let current = expr;
  while (
    ts.isParenthesizedExpression(current) ||
    ts.isAsExpression(current) ||
    ts.isTypeAssertionExpression(current) ||
    ts.isSatisfiesExpression(current) ||
    ts.isNonNullExpression(current)
  ) {
    current = current.expression;
  }
  return current;
}

/** Name of the symbol a reference sits in: method, module-level function/variable, or class. */
function findEnclosingName(node: ts.Node): string {
  let best: string | null = null;
  let curr: ts.Node | undefined = node.parent;
  while (curr) {
    if (ts.isMethodDeclaration(curr) && ts.isIdentifier(curr.name)) return curr.name.text;
    if ((ts.isFunctionDeclaration(curr) || ts.isClassDeclaration(curr)) && curr.name) {
      if (!ts.isClassDeclaration(curr) || !best) best = curr.name.text;
    } else if ((ts.isInterfaceDeclaration(curr) || ts.isTypeAliasDeclaration(curr)) && !best) {
      best = curr.name.text;
    } else if (ts.isVariableDeclaration(curr) && ts.isIdentifier(curr.name)) {
      const init = curr.initializer ? unwrapTs(curr.initializer) : undefined;
      const moduleScoped = ts.isSourceFile(curr.parent?.parent?.parent ?? curr);
      if (moduleScoped || (init && (ts.isArrowFunction(init) || ts.isFunctionExpression(init)))) {
        best = curr.name.text;
      }
    } else if (
      ts.isBinaryExpression(curr) &&
      curr.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
      ts.isPropertyAccessExpression(curr.left) &&
      (ts.isFunctionExpression(curr.right) || ts.isArrowFunction(curr.right))
    ) {
      // CommonJS style: `app.handle = function () {}`
      best = curr.left.name.text;
    }
    curr = curr.parent;
  }
  return best ?? '<module>';
}

const isExportsTarget = (node: ts.Expression) => /^(module\.)?exports\b/.test(node.getText());

/** True when the identifier is a real use, not an import, re-export, type or declaration name. */
function isValueReference(node: ts.Identifier): boolean {
  for (let n: ts.Node = node; n && !ts.isSourceFile(n); n = n.parent) {
    if (ts.isImportDeclaration(n) || ts.isExportDeclaration(n) || ts.isImportEqualsDeclaration(n)) return false;
    if (ts.isExpressionWithTypeArguments(n)) {
      const clause = n.parent;
      return ts.isHeritageClause(clause) && clause.token === ts.SyntaxKind.ExtendsKeyword;
    }
    if (ts.isTypeNode(n)) return false;
    if (ts.isExportAssignment(n) && unwrapTs(n.expression) === node) return false;
    if (ts.isBinaryExpression(n) && n.right === node && isExportsTarget(n.left)) return false;
  }
  const parent = node.parent;
  if (ts.isShorthandPropertyAssignment(parent)) {
    const holder = parent.parent.parent;
    // `module.exports = { a }`, `export default { a }` and `const api = { a }` are export tables.
    return !(
      ts.isExportAssignment(holder) ||
      ts.isVariableDeclaration(holder) ||
      (ts.isBinaryExpression(holder) && isExportsTarget(holder.left))
    );
  }
  if (ts.isBindingElement(parent) && parent.parent.parent.getText().includes('require(')) return false;
  if (ts.isPropertyAccessExpression(parent)) return true;
  if (ts.isJsxOpeningElement(parent) || ts.isJsxSelfClosingElement(parent)) return true;
  if (ts.isJsxClosingElement(parent)) return false;
  return (parent as ts.NamedDeclaration).name !== node;
}

/** True when the identifier references a type (type annotation, interface/type alias, extends/implements). */
function isTypeReference(node: ts.Identifier): boolean {
  for (let n: ts.Node = node; n && !ts.isSourceFile(n); n = n.parent) {
    if (ts.isImportDeclaration(n) || ts.isExportDeclaration(n) || ts.isImportEqualsDeclaration(n)) return false;
  }
  const parent = node.parent;
  if (ts.isTypeReferenceNode(parent)) return parent.typeName === node;
  if (ts.isQualifiedName(parent)) return true;
  if (ts.isExpressionWithTypeArguments(parent) && ts.isHeritageClause(parent.parent)) return true;
  return false;
}

/**
 * A member (enum value, property, method) must not stand in for a top-level symbol that
 * happens to share its name: `manager.isServer()` is not a use of `export const isServer`.
 */
function isAddressableTarget(decl: ts.Declaration, name: string): boolean {
  if (ts.isEnumMember(decl) || ts.isPropertySignature(decl) || ts.isMethodSignature(decl)) return false;
  const isMember =
    ts.isMethodDeclaration(decl) ||
    ts.isPropertyDeclaration(decl) ||
    ts.isPropertyAssignment(decl) ||
    ts.isShorthandPropertyAssignment(decl) ||
    ts.isGetAccessorDeclaration(decl) ||
    ts.isSetAccessorDeclaration(decl);
  if (!isMember) return true;
  const locals = (decl.getSourceFile() as unknown as { locals?: Map<string, unknown> }).locals;
  return !locals?.has(name);
}

/** Follows aliases, object shorthands and CommonJS exports down to real declarations. */
function resolveDeclarations(
  checker: ts.TypeChecker,
  symbol: ts.Symbol | undefined,
  out: Map<ts.Declaration, string> = new Map(),
  seen: Set<ts.Symbol> = new Set(),
): Map<ts.Declaration, string> {
  if (!symbol || seen.has(symbol) || seen.size > 25) return out;
  seen.add(symbol);
  if (symbol.flags & ts.SymbolFlags.Alias) {
    try {
      resolveDeclarations(checker, checker.getAliasedSymbol(symbol), out, seen);
    } catch {
      // Unresolvable alias (external module)
    }
  }
  const follow = (expr: ts.Expression) =>
    resolveDeclarations(checker, checker.getSymbolAtLocation(expr), out, seen);
  for (const decl of symbol.declarations ?? []) {
    if (ts.isShorthandPropertyAssignment(decl)) {
      resolveDeclarations(checker, checker.getShorthandAssignmentValueSymbol(decl), out, seen);
    } else if (ts.isPropertyAssignment(decl) && ts.isIdentifier(unwrapTs(decl.initializer))) {
      follow(unwrapTs(decl.initializer));
    } else if (ts.isExportAssignment(decl) && ts.isIdentifier(unwrapTs(decl.expression))) {
      follow(unwrapTs(decl.expression));
    } else if (ts.isBinaryExpression(decl) && ts.isIdentifier(decl.right)) {
      follow(decl.right);
    } else if (ts.isImportSpecifier(decl) || ts.isImportClause(decl) || ts.isExportSpecifier(decl)) {
      continue;
    } else {
      out.set(decl, symbol.getName());
    }
  }
  return out;
}

function resolveSourceFileEdges(
  checker: TypeChecker,
  sourceFile: SourceFile,
  repoFileSet: Set<string>,
  seen: Set<string>,
  edges: ResolvedSymbolEdge[],
): void {
  const fromFile = fromVirtualPath(sourceFile.getFilePath());
  const tsChecker = checker.compilerObject as unknown as ts.TypeChecker;
  const root = sourceFile.compilerNode as unknown as ts.SourceFile;
  const lineOf = (file: ts.SourceFile, node: ts.Node) =>
    file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1;

  const emit = (fromSymbol: string, fromLine: number, ident: ts.Identifier) => {
    const symbol = ts.isShorthandPropertyAssignment(ident.parent)
      ? tsChecker.getShorthandAssignmentValueSymbol(ident.parent)
      : tsChecker.getSymbolAtLocation(ident);
    for (const [decl, fallback] of resolveDeclarations(tsChecker, symbol)) {
      // Locals, parameters, type parameters and object members are not addressable symbols.
      if (ts.isParameter(decl) || ts.isTypeParameterDeclaration(decl) || ts.isBindingElement(decl)) continue;
      const declFile = decl.getSourceFile();
      const toFile = fromVirtualPath(declFile.fileName);
      if (!repoFileSet.has(toFile)) continue;

      const name = (decl as ts.NamedDeclaration).name;
      const toSymbol = name && ts.isIdentifier(name) ? name.text : fallback;
      if (!toSymbol || toSymbol === 'default' || toSymbol.startsWith('"')) continue;
      if (!isAddressableTarget(decl, toSymbol)) continue;
      if (toFile === fromFile && toSymbol === fromSymbol) continue;

      const key = `${fromFile}:${fromSymbol}->${toFile}:${toSymbol}`;
      if (seen.has(key)) continue;
      seen.add(key);
      edges.push({
        fromFile,
        fromSymbol,
        fromLine,
        toFile,
        toSymbol,
        toLine: lineOf(declFile, decl),
        kind: 'call',
      });
    }
  };

  const walk = (node: ts.Node) => {
    if (ts.isIdentifier(node) && (isValueReference(node) || isTypeReference(node))) {
      emit(findEnclosingName(node), lineOf(root, node), node);
    }
    ts.forEachChild(node, walk);
  };
  walk(root);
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
    if (/(^|\/)(tsconfig[^/]*|jsconfig)\.json$/.test(rel)) {
      tsconfigMap.set(rel, f.content);
    } else if (rel === 'package.json' || rel.endsWith('/package.json')) {
      const dir = path.posix.dirname(rel);
      pkgJsonMap.set(dir === '.' ? '' : dir, f.content);
    }
  }

  const { paths: exportPaths } = buildPackageExportPaths(
    pkgJsonMap,
    repoFileSet,
  );

  // Group files by nearest ancestor tsconfig directory (deepest match wins)
  const tsconfigDirs = [...tsconfigMap.keys()]
    .filter((p) => p === 'tsconfig.json' || p.endsWith('/tsconfig.json'))
    .map((p) => (p === 'tsconfig.json' ? '' : path.posix.dirname(p)))
    .sort((a, b) => b.length - a.length);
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

  return { repoFileSet, tsconfigMap, grouped, exportPaths };
}

/**
 * Collects every repo file a scope can reach through imports/require (relative paths and
 * workspace package names), so declarations outside its own tsconfig folder still resolve.
 */
function collectDependencyFilesForScope(
  groupFiles: RepoSourceFile[],
  allFiles: Map<string, RepoSourceFile>,
  options: CompilerOptions,
  repoFileSet: Set<string>,
): RepoSourceFile[] {
  const own = new Set(groupFiles.map((f) => f.path));
  const deps = new Map<string, RepoSourceFile>();
  const queue = [...groupFiles];
  const paths = (options.paths ?? {}) as Record<string, string[]>;
  const baseUrl = String(options.baseUrl ?? VIRTUAL_ROOT);

  const resolveSpecifier = (from: string, spec: string): string | null => {
    const clean = (p: string) => p.replace(/\.[mc]?jsx?$/, '');
    const tryStem = (stem: string) => resolveStem(stem, repoFileSet) ?? resolveStem(clean(stem), repoFileSet);
    if (spec.startsWith('.')) return tryStem(path.posix.join(path.posix.dirname(from), spec));
    for (const [pattern, targets] of Object.entries(paths)) {
      const star = pattern.indexOf('*');
      let match: string | null = null;
      if (star === -1) match = spec === pattern ? '' : null;
      else if (spec.startsWith(pattern.slice(0, star)) && spec.endsWith(pattern.slice(star + 1))) {
        match = spec.slice(star, spec.length - (pattern.length - star - 1));
      }
      if (match === null) continue;
      for (const target of targets) {
        const abs = path.posix.resolve(baseUrl, target.replace('*', match));
        const hit = tryStem(fromVirtualPath(abs));
        if (hit) return hit;
      }
    }
    return null;
  };

  while (queue.length > 0) {
    const file = queue.pop()!;
    for (const imported of ts.preProcessFile(file.content, true, true).importedFiles) {
      const target = resolveSpecifier(file.path, imported.fileName);
      if (!target || own.has(target) || deps.has(target)) continue;
      const dep = allFiles.get(target)!;
      deps.set(target, dep);
      queue.push(dep);
    }
  }

  return [...deps.values()];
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

  const { repoFileSet, tsconfigMap, grouped, exportPaths } = prepared;
  const allEdges: ResolvedSymbolEdge[] = [];
  const allFiles = new Map([...grouped.values()].flat().map((f) => [f.path, f]));

  for (const [dir, groupFiles] of grouped.entries()) {
    try {
      const compilerOptions = buildCompilerOptionsForTsConfig(dir, tsconfigMap, exportPaths);
      const project = new Project({
        useInMemoryFileSystem: true,
        skipAddingFilesFromTsConfig: true,
        compilerOptions,
      });

      const depFiles = collectDependencyFilesForScope(groupFiles, allFiles, compilerOptions, repoFileSet);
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

  const { repoFileSet, tsconfigMap, grouped, exportPaths } = prepared;
  const allEdges: ResolvedSymbolEdge[] = [];
  const allFiles = new Map([...grouped.values()].flat().map((f) => [f.path, f]));

  for (const [dir, groupFiles] of grouped.entries()) {
    try {
      const compilerOptions = buildCompilerOptionsForTsConfig(dir, tsconfigMap, exportPaths);
      const project = new Project({
        useInMemoryFileSystem: true,
        skipAddingFilesFromTsConfig: true,
        compilerOptions,
      });

      const depFiles = collectDependencyFilesForScope(groupFiles, allFiles, compilerOptions, repoFileSet);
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
