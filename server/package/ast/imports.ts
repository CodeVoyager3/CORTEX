import { guessImport, type ImportResolver } from './importResolver';
import { SOURCE_EXTENSIONS, getExtension, isJsFamily, languageOf } from './languages';

/**
 * Shared import/path resolution helpers.
 *
 * `CodeChunk.imports` stores raw import specifiers exactly as they appear in
 * source (`./foo`, `../utils/auth`, `@/lib/api`, `react`), while repository
 * files are repo-relative paths (`client/lib/api.ts`, `src/utils/auth.ts`).
 * Both the blast-radius analysis and the dependency-explorer API share these
 * rules as the single source of truth.
 */

export { SOURCE_EXTENSIONS };

const APP_ROOT_MARKERS = new Set(['app', 'src', 'pages', 'components', 'lib', 'hooks', 'utils']);

/** Strips a known source extension so `a.ts` and `a` compare equal. */
export function stripSourceExtension(p: string): string {
  const ext = getExtension(p);
  return ext && SOURCE_EXTENSIONS.includes(ext) ? p.slice(0, -ext.length) : p;
}

/** Normalizes a repo-relative path: forward slashes, no leading `./`, extension stripped. */
export function normalizePath(p: string): string {
  let n = p.replace(/\\/g, '/');
  if (n.startsWith('./')) n = n.slice(2);
  return stripSourceExtension(n);
}

/**
 * Infers the nearest app/package root prefix for `@/` or `~/` path aliases
 * when no `knownFiles` lookup is provided.
 *
 * Examples:
 *   - `app/dashboard/page.tsx`        -> `""`
 *   - `client/app/dashboard/page.tsx` -> `"client"`
 *   - `packages/web/src/home.tsx`     -> `"packages/web"`
 */
export function inferAliasRoot(importerFilePath: string): string {
  const dirs = importerFilePath.replace(/\\/g, '/').split('/').slice(0, -1);
  for (let i = 0; i < dirs.length; i++) {
    if (APP_ROOT_MARKERS.has(dirs[i]!)) {
      return dirs.slice(0, i).join('/');
    }
  }
  return '';
}

/**
 * Resolves a relative or `@/`/`~/` aliased import specifier against the
 * importing file's directory (and optional `knownFiles` set of normalized paths).
 * Returns null for bare package specifiers (`react`, `@octokit/rest`).
 */
export function resolveImportSpecifier(
  spec: string,
  importerFilePath: string,
  knownFiles?: ReadonlySet<string> | ReadonlyMap<string, string>,
): string | null {
  const s = spec.trim();

  // Support TypeScript / Next.js path aliases (`@/...`, `~/...`)
  if (s.startsWith('@/') || s.startsWith('~/')) {
    const sub = normalizePath(s.slice(2));
    if (!sub) return null;

    if (knownFiles) {
      const dirs = importerFilePath.replace(/\\/g, '/').split('/').slice(0, -1);
      for (let len = dirs.length; len >= 0; len--) {
        const prefix = dirs.slice(0, len).join('/');
        const base = prefix ? `${prefix}/${sub}` : sub;
        const srcBase = prefix ? `${prefix}/src/${sub}` : `src/${sub}`;
        for (const candidate of [base, srcBase]) {
          if (knownFiles.has(candidate) || knownFiles.has(`${candidate}/index`)) {
            return candidate;
          }
        }
      }
    }

    const root = inferAliasRoot(importerFilePath);
    return root ? `${root}/${sub}` : sub;
  }

  if (!s.startsWith('.')) return null;

  const segments = importerFilePath.replace(/\\/g, '/').split('/').slice(0, -1);
  for (const part of s.split('/')) {
    if (part === '' || part === '.') continue;
    if (part === '..') segments.pop();
    else segments.push(part);
  }
  return normalizePath(segments.join('/'));
}

/**
 * Builds the set of normalized keys a resolved import can match for the given
 * modified files. An `index` file also matches its directory, so `import '../utils'`
 * resolves to a change in `src/utils/index.ts`.
 */
export function buildTargetKeys(modifiedFiles: string[]): Set<string> {
  const keys = new Set<string>();
  for (const f of modifiedFiles) {
    const norm = normalizePath(f);
    if (!norm) continue;
    keys.add(norm);
    const parts = norm.split('/');
    if (parts[parts.length - 1] === 'index') {
      const dir = parts.slice(0, -1).join('/');
      if (dir) keys.add(dir);
    }
  }
  return keys;
}

/**
 * Pre-resolves a source file's imports at index time so PostgreSQL GIN indexes on
 * `resolvedImports` can match directly. JavaScript and TypeScript are resolved from the text;
 * Python and C++ need `resolver`, and are guessed from the text without it.
 */
export function resolveImportsForFile(
  imports: string[],
  filePath: string,
  resolver?: ImportResolver,
): string[] {
  const language = languageOf(filePath);
  if (language !== null && !isJsFamily(language)) {
    if (resolver) return resolver.resolve(imports, filePath);
    return [...new Set(imports.map((spec) => guessImport(spec, filePath)).filter((path): path is string => Boolean(path)))];
  }

  const resolved = new Set<string>();
  for (const spec of imports) {
    const r = resolveImportSpecifier(spec, filePath);
    if (r) resolved.add(r);
  }
  return [...resolved];
}
