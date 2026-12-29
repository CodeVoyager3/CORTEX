import { isTestFile, languageOf } from './languages';
import { normalizePath } from './imports';

/**
 * Links Python imports and C/C++ includes to files in the repository.
 *
 * Results are normalized paths (no extension), so a header and its source file share one key and
 * match `buildTargetKeys`. Without a file list, `guessImport` turns the text into the path it
 * most likely means, which is enough for architecture rules.
 */
export interface ImportResolver {
  resolve(specs: readonly string[], importer: string): string[];
}

/** Modules a plain `import x` means before any file of ours, unless the project defines its own at the top. */
const PYTHON_STDLIB = new Set(
  ('abc argparse array ast asyncio base64 bisect builtins calendar cmath cmd code codecs collections colorsys compileall ' +
    'concurrent configparser contextlib copy csv ctypes curses dataclasses datetime decimal difflib dis email encodings ' +
    'enum errno faulthandler filecmp fnmatch fractions ftplib functools gc getopt getpass gettext glob graphlib gzip ' +
    'hashlib heapq hmac html http imaplib importlib inspect io ipaddress itertools json keyword linecache locale logging ' +
    'lzma mailbox math mimetypes mmap multiprocessing netrc numbers operator optparse os pathlib pdb pickle pkgutil ' +
    'platform plistlib poplib posixpath pprint profile pty queue quopri random re readline reprlib resource runpy sched ' +
    'secrets select selectors shelve shlex shutil signal site smtplib socket socketserver sqlite3 ssl stat statistics ' +
    'string struct subprocess symtable sys sysconfig syslog tarfile tempfile termios textwrap threading time timeit ' +
    'token tokenize tomllib trace traceback tracemalloc tty turtle types typing unicodedata unittest urllib uuid venv ' +
    'warnings wave weakref webbrowser winreg wsgiref xml xmlrpc zipapp zipfile zipimport zlib zoneinfo').split(' '),
);

const dirOf = (path: string) => path.split('/').slice(0, -1);
const join = (dir: readonly string[], rest: string) => [...dir, rest].filter(Boolean).join('/');

/** `..pkg.mod` relative to a file: the directory it starts from and the dotted remainder. */
function relativeBase(spec: string, importer: string): { dir: string[]; rest: string[] } {
  const dots = /^\.+/.exec(spec)![0].length;
  const dir = dirOf(importer);
  return { dir: dir.slice(0, Math.max(0, dir.length - (dots - 1))), rest: spec.slice(dots).split('.').filter(Boolean) };
}

const includePath = (spec: string) => spec.replace(/^["<]|[">]$/g, '');

function collapse(path: string): string {
  const out: string[] = [];
  for (const part of path.split('/')) {
    if (part === '..') out.pop();
    else if (part && part !== '.') out.push(part);
  }
  return out.join('/');
}

export function guessImport(spec: string, importer: string): string | null {
  const language = languageOf(importer);
  if (language === 'py') {
    if (spec.endsWith('.*')) return null;
    if (!spec.startsWith('.')) return spec.split('.').join('/');
    const { dir, rest } = relativeBase(spec, importer);
    return [...dir, ...rest].join('/') || null;
  }
  if (language === 'cpp') {
    const path = includePath(spec);
    return spec.startsWith('<') && !path.includes('/') ? null : normalizePath(collapse(path));
  }
  return null;
}

/**
 * `packageImports` holds the imports of each `__init__.py`, so `from pkg import Name` can be
 * followed to the module that really defines Name.
 */
export function createImportResolver(
  filePaths: Iterable<string>,
  packageImports: ReadonlyMap<string, readonly string[]> = new Map(),
): ImportResolver {
  const python = new Set<string>();
  const headers = new Set<string>();
  /** Every path ending of a file, e.g. "db/x.h" and "x.h" for "src/db/x.h". */
  const endings = new Map<string, string[]>();
  const addEndings = (key: string, file: string) => {
    const parts = key.split('/');
    for (let i = 0; i < parts.length; i++) {
      const ending = parts.slice(i).join('/');
      const list = endings.get(ending);
      if (list) list.push(file);
      else endings.set(ending, [file]);
    }
  };
  for (const raw of filePaths) {
    const file = raw.replace(/\\/g, '/');
    const language = languageOf(file);
    if (language === 'py') {
      const module = normalizePath(file);
      python.add(module);
      addEndings(module.replace(/\/__init__$/, ''), module);
    } else if (language === 'cpp') {
      headers.add(file);
      addEndings(file, file);
    }
  }

  /** Of several files with the same ending, the one that shares most of the importer's folders. */
  const nearest = (candidates: readonly string[], importer: string): string => {
    const from = dirOf(importer);
    const shared = (file: string) => {
      const dir = dirOf(file);
      let n = 0;
      while (n < from.length && from[n] === dir[n]) n++;
      return n;
    };
    return [...candidates].sort((a, b) => shared(b) - shared(a) || a.length - b.length || a.localeCompare(b))[0]!;
  };

  const pythonModule = (path: string): string | null =>
    python.has(path) ? path : python.has(`${path}/__init__`) ? `${path}/__init__` : null;

  /** The folder Python would search: the first one above the file that isn't itself a package. */
  const sourceRoot = (importer: string): string[] => {
    const dir = dirOf(importer);
    while (dir.length > 0 && python.has(join(dir, '__init__'))) dir.pop();
    return dir;
  };

  const findPython = (parts: readonly string[], importer: string): string | null => {
    const path = parts.join('/');
    for (const root of [[], ['src'], ['lib']]) {
      const found = pythonModule(join(root, path));
      if (found) return found;
    }
    if (PYTHON_STDLIB.has(parts[0]!)) return null;
    const found = pythonModule(join(sourceRoot(importer), path));
    if (found) return found;
    // A project folder we don't recognise as a root, such as "backend/". A single name is too vague
    // unless it is a package.
    const candidates = (endings.get(path) ?? []).filter((c) => parts.length > 1 || c.endsWith('/__init__'));
    return candidates.length > 0 ? nearest(candidates, importer) : null;
  };

  const resolvePython = (spec: string, importer: string, depth: number): string[] => {
    const star = spec.endsWith('.*');
    const text = star ? spec.slice(0, -2) || '.' : spec;
    let locate: (parts: readonly string[]) => string | null;
    let parts: string[];
    if (text.startsWith('.')) {
      const { dir, rest } = relativeBase(text, importer);
      locate = (p) => pythonModule([...dir, ...p].join('/'));
      parts = rest;
    } else {
      locate = (p) => (p.length > 0 ? findPython(p, importer) : null);
      parts = text.split('.');
    }

    const module = locate(parts);
    if (module) return [module];
    // The last part may be a name inside the module rather than a module.
    const owner = locate(parts.slice(0, -1));
    if (!owner) return [];
    if (!owner.endsWith('__init__') || depth >= 4) return [owner];
    const name = parts[parts.length - 1]!;
    const init = `${owner}.py`;
    const exported = (packageImports.get(owner) ?? []).filter((s) => s.endsWith(`.${name}`) || s.endsWith('.*'));
    return [owner, ...exported.flatMap((s) => resolvePython(s, init, depth + 1)).filter((m) => m !== owner)];
  };

  const resolveInclude = (spec: string, importer: string): string | null => {
    const path = includePath(spec);
    const local = collapse(join(dirOf(importer), path));
    if (!spec.startsWith('<') && headers.has(local)) return local;
    const clean = collapse(path);
    for (const root of ['', 'include', 'src']) {
      const candidate = join([root], clean);
      if (headers.has(candidate)) return candidate;
    }
    const candidates = endings.get(clean);
    return candidates ? nearest(candidates, importer) : null;
  };

  return {
    resolve(specs, importer) {
      const language = languageOf(importer);
      const self = normalizePath(importer);
      const found = new Set<string>();
      for (const spec of specs) {
        if (language === 'py') resolvePython(spec, importer, 0).forEach((m) => found.add(m));
        else if (language === 'cpp') {
          const header = resolveInclude(spec, importer);
          if (header) found.add(normalizePath(header));
        }
      }
      // pytest loads every conftest.py from the test's folder upwards without an import.
      if (language === 'py' && isTestFile(importer)) {
        const dir = dirOf(importer);
        for (let i = dir.length; i >= 0; i--) {
          const conftest = pythonModule(join(dir.slice(0, i), 'conftest'));
          if (conftest) found.add(conftest);
        }
      }
      found.delete(self);
      return [...found];
    },
  };
}
