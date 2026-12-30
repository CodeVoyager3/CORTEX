/** Which files Cortex reads, and how each kind is treated. The only list of file types. */

export type Language = 'js' | 'ts' | 'tsx' | 'py' | 'cpp';

const LANGUAGE_BY_EXTENSION: Readonly<Record<string, Language>> = {
  '.js': 'js', '.jsx': 'js', '.mjs': 'js', '.cjs': 'js',
  '.ts': 'ts', '.mts': 'ts', '.cts': 'ts', '.tsx': 'tsx',
  '.py': 'py',
  // C is read with the C++ grammar, which accepts nearly all of it.
  '.cpp': 'cpp', '.cc': 'cpp', '.cxx': 'cpp', '.c': 'cpp',
  '.h': 'cpp', '.hpp': 'cpp', '.hh': 'cpp', '.hxx': 'cpp',
};

export const SOURCE_EXTENSIONS = Object.keys(LANGUAGE_BY_EXTENSION);

export function getExtension(filePath: string): string {
  const idx = filePath.lastIndexOf('.');
  return idx === -1 ? '' : filePath.slice(idx).toLowerCase();
}

export function languageOf(filePath: string): Language | null {
  return LANGUAGE_BY_EXTENSION[getExtension(filePath)] ?? null;
}

export const isSourceFile = (filePath: string): boolean => languageOf(filePath) !== null;

export const isJsFamily = (language: Language | null): boolean =>
  language === 'js' || language === 'ts' || language === 'tsx';

/** Rows that help matching but aren't something a person would look for. */
export const HELPER_NODE_TYPES = ['module', 'declaration', 'variable', 'field'];

/** Stands for a file's code outside any function or class. */
export const MODULE_SYMBOL = '<module>';

const TEST_PATHS = [
  /(^|\/)(__tests__|tests?)\//i,
  /\.(test|spec)\./i,
  /(^|\/)(test_[^/]*|[^/]*_test|conftest)\.py$/i,
  /(^|[/_-])(unit)?tests?\.(c|cc|cpp|cxx)$/i,
];

export function isTestFile(filePath: string): boolean {
  const path = filePath.replace(/\\/g, '/');
  return TEST_PATHS.some((pattern) => pattern.test(path));
}
