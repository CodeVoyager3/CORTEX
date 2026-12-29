import path from 'node:path';
import { withLanguageServer, type LanguageSession } from './languageServer';

const SERVER = require.resolve('pyright/langserver.index.js');
/**
 * For every answer in Python's own library, Pyright searches all imports for the source behind the
 * stub, which took two thirds of the time and finds nothing here. This starts Pyright with that
 * search off. If a new version words the check differently, it still works, only slower.
 */
export const STUB_SEARCH = '_isStubThatShouldBeMappedToImplementation(e){return';
const LAUNCHER = `
const Module = require('module');
const compile = Module.prototype._compile;
Module.prototype._compile = function (code, file) {
  if (file.endsWith('pyright-internal.js')) code = code.replace(${JSON.stringify(STUB_SEARCH)}, '$& false &&');
  return compile.call(this, code, file);
};
process.argv = [process.argv[0], ${JSON.stringify(SERVER)}, '--stdio'];
require(${JSON.stringify(SERVER)});
`;

export function withPyright<T>(
  files: ReadonlyMap<string, string>,
  importRoots: readonly string[],
  limits: { heapMb: number; timeoutMs: number },
  work: (session: LanguageSession) => Promise<T>,
): Promise<T> {
  return withLanguageServer(
    files,
    {
      name: 'Pyright',
      languageId: 'python',
      timeoutMs: limits.timeoutMs,
      // Pyright runs `python` when it finds one. It gets no PATH, so it doesn't.
      command: () => ({ file: process.execPath, args: [`--max-old-space-size=${limits.heapMb}`, '-e', LAUNCHER] }),
      settings: (root) => ({
        python: { pythonPath: '' },
        'python.analysis': {
          typeCheckingMode: 'off',
          diagnosticMode: 'openFilesOnly',
          useLibraryCodeForTypes: false,
          autoSearchPaths: true,
          extraPaths: importRoots.map((dir) => path.join(root, dir)),
        },
      }),
    },
    work,
  );
}
