import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

/**
 * Runs Pyright's language server over a set of Python files and asks where names are defined.
 *
 * The code comes from other people's repositories, so it is only ever read. The process gets no
 * environment (no secrets, and no PATH, because Pyright runs `python` when it finds one), works in
 * a temporary folder holding nothing but the Python files, and has a memory and a time limit.
 */

export interface Position {
  /** Zero-based, as in the language server protocol. */
  line: number;
  character: number;
}

export interface Location {
  file: string;
  line: number;
}

export interface Definition {
  /** Places inside the project. */
  locations: Location[];
  /** False when Pyright found nothing at all, not even in Python's own library. */
  known: boolean;
}

export interface PyrightSession {
  /** Where each position in `file` is defined, in the same order. */
  define(file: string, positions: readonly Position[]): Promise<Definition[]>;
}

export interface PyrightLimits {
  heapMb: number;
  timeoutMs: number;
}

const HEADER_END = Buffer.from('\r\n\r\n');
/** Questions sent at once: enough to keep Pyright busy without queueing a whole large file. */
const IN_FLIGHT = 200;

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

class LanguageServer {
  private nextId = 0;
  private readonly pending = new Map<number, { resolve: (value: any) => void; reject: (error: Error) => void }>();
  private chunks: Buffer[] = [];
  private failure: Error | null = null;

  constructor(
    private readonly child: ChildProcessWithoutNullStreams,
    private readonly settings: Record<string, unknown>,
  ) {
    child.stdout.on('data', (data: Buffer) => {
      try {
        this.read(data);
      } catch (error) {
        this.fail(error as Error);
      }
    });
    child.stderr.resume();
    child.stdin.on('error', (error) => this.fail(error));
    child.on('error', (error) => this.fail(error));
    child.on('exit', (code, signal) => this.fail(new Error(`Pyright stopped (${signal ?? code})`)));
  }

  fail(error: Error): void {
    this.failure ??= error;
    for (const { reject } of this.pending.values()) reject(this.failure);
    this.pending.clear();
  }

  notify(method: string, params: unknown): void {
    this.send({ method, params });
  }

  request(method: string, params: unknown): Promise<any> {
    if (this.failure) return Promise.reject(this.failure);
    const id = ++this.nextId;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.send({ id, method, params });
    });
  }

  private send(message: Record<string, unknown>): void {
    if (this.failure) return;
    const body = Buffer.from(JSON.stringify({ jsonrpc: '2.0', ...message }));
    this.child.stdin.write(Buffer.concat([Buffer.from(`Content-Length: ${body.length}\r\n\r\n`), body]));
  }

  private read(data: Buffer): void {
    this.chunks.push(data);
    let buffer = this.chunks.length === 1 ? data : Buffer.concat(this.chunks);
    for (;;) {
      const headerEnd = buffer.indexOf(HEADER_END);
      if (headerEnd === -1) break;
      const length = Number(/Content-Length: *(\d+)/i.exec(buffer.toString('ascii', 0, headerEnd))?.[1]);
      const start = headerEnd + HEADER_END.length;
      if (!(buffer.length >= start + length)) break;
      this.handle(JSON.parse(buffer.toString('utf8', start, start + length)));
      buffer = buffer.subarray(start + length);
    }
    this.chunks = buffer.length > 0 ? [buffer] : [];
  }

  private handle(message: any): void {
    if (message.method !== undefined) {
      if (message.id === undefined) return;
      // The server asks for its settings, and for things we don't need.
      const result =
        message.method === 'workspace/configuration'
          ? message.params.items.map((item: { section?: string }) => this.settings[item.section ?? ''] ?? {})
          : null;
      this.send({ id: message.id, result });
      return;
    }
    const waiting = this.pending.get(message.id);
    this.pending.delete(message.id);
    // One question Pyright can't answer is not a reason to stop: it simply has no definition.
    waiting?.resolve(message.result ?? null);
  }
}

/** Writes the files under `root`, refusing any path that would land outside it. */
async function writeProject(root: string, files: ReadonlyMap<string, string>): Promise<void> {
  const folders = new Set<string>();
  for (const [file, content] of files) {
    const target = path.resolve(root, file);
    if (!target.startsWith(root + path.sep)) throw new Error(`Unsafe path: ${file}`);
    const folder = path.dirname(target);
    if (!folders.has(folder)) {
      await fs.mkdir(folder, { recursive: true });
      folders.add(folder);
    }
    await fs.writeFile(target, content);
  }
}

export async function withPyright<T>(
  files: ReadonlyMap<string, string>,
  importRoots: readonly string[],
  limits: PyrightLimits,
  work: (session: PyrightSession) => Promise<T>,
): Promise<T> {
  // realpath: Pyright answers with resolved paths, and the temporary folder can be a link.
  const root = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'cortex-py-')));
  let child: ChildProcessWithoutNullStreams | undefined;
  let timer: NodeJS.Timeout | undefined;
  try {
    await writeProject(root, files);
    child = spawn(
      process.execPath,
      [`--max-old-space-size=${limits.heapMb}`, '-e', LAUNCHER],
      { cwd: root, env: { PATH: '', HOME: root, TMPDIR: root }, stdio: ['pipe', 'pipe', 'pipe'] },
    );
    const server = new LanguageServer(child, {
      python: { pythonPath: '' },
      'python.analysis': {
        typeCheckingMode: 'off',
        diagnosticMode: 'openFilesOnly',
        useLibraryCodeForTypes: false,
        autoSearchPaths: true,
        extraPaths: importRoots.map((dir) => path.join(root, dir)),
      },
    });
    timer = setTimeout(
      () => server.fail(new Error(`Pyright took longer than ${Math.round(limits.timeoutMs / 1000)} seconds`)),
      limits.timeoutMs,
    );
    // If memory runs out, the system should stop this process and not the server.
    if (child.pid) await fs.writeFile(`/proc/${child.pid}/oom_score_adj`, '1000').catch(() => {});

    const rootUri = pathToFileURL(root).href;
    await server.request('initialize', {
      processId: process.pid,
      rootUri,
      workspaceFolders: [{ uri: rootUri, name: 'repository' }],
      capabilities: { workspace: { configuration: true, workspaceFolders: true } },
    });
    server.notify('initialized', {});

    const toDefinition = (result: any): Definition => {
      const found: Location[] = [];
      const items = Array.isArray(result) ? result : result ? [result] : [];
      for (const item of items) {
        const uri: string = item.targetUri ?? item.uri ?? '';
        if (!uri.startsWith('file:')) continue;
        const relative = path.relative(root, fileURLToPath(uri));
        if (relative.startsWith('..') || path.isAbsolute(relative)) continue;
        const range = item.targetSelectionRange ?? item.range;
        found.push({ file: relative.split(path.sep).join('/'), line: range.start.line });
      }
      return { locations: found, known: items.length > 0 };
    };

    return await work({
      async define(file, positions) {
        const uri = pathToFileURL(path.join(root, file)).href;
        const text = files.get(file) ?? '';
        server.notify('textDocument/didOpen', { textDocument: { uri, languageId: 'python', version: 1, text } });
        const answers: Definition[] = [];
        for (let i = 0; i < positions.length; i += IN_FLIGHT) {
          const batch = positions.slice(i, i + IN_FLIGHT);
          const results = await Promise.all(
            batch.map(({ line, character }) =>
              server.request('textDocument/definition', { textDocument: { uri }, position: { line, character } }),
            ),
          );
          answers.push(...results.map(toDefinition));
        }
        server.notify('textDocument/didClose', { textDocument: { uri } });
        return answers;
      },
    });
  } finally {
    clearTimeout(timer);
    child?.kill('SIGKILL');
    await fs.rm(root, { recursive: true, force: true }).catch(() => {});
  }
}
