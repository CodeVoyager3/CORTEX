import { createHash } from 'node:crypto';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import AdmZip from 'adm-zip';
import { env } from '../config/env';
import { cppLibraryHeaders } from './cppLibrary';
import { SUPPORT_DIR, withLanguageServer, type LanguageSession } from './languageServer';

const VERSION = '22.1.1';
/**
 * clangd isn't on npm. These are the official builds from PyPI, 25 MB, fetched the first time a
 * repository with C or C++ is read. Each is checked against its hash before it is ever run.
 */
const BUILDS: Record<string, { url: string; sha256: string }> = {
  'darwin-x64': {
    url: 'https://files.pythonhosted.org/packages/d1/51/d475509496af0421c4625cd18182ed42759bd4d4386aef7a7d409efeef1b/clangd-22.1.1-py2.py3-none-macosx_10_13_x86_64.whl',
    sha256: '8ee579fb05ba39806d557c9466d1e87379429b1ca198c99d670ad03c74400011',
  },
  'darwin-arm64': {
    url: 'https://files.pythonhosted.org/packages/da/78/c231701a2a90c332608f792427aa6deddc1c7fcea2c7feba5fcab1bb2312/clangd-22.1.1-py2.py3-none-macosx_11_0_arm64.whl',
    sha256: '1e11c1797f57b74e834afbdb6b9b87695d4ef239109a94885d267d3596eafd67',
  },
  'linux-arm64': {
    url: 'https://files.pythonhosted.org/packages/ff/6e/bb87d4ebf958b63d0a1a1bc148c013d9b5471211eff75cc49681034b8842/clangd-22.1.1-py2.py3-none-manylinux_2_27_aarch64.manylinux_2_28_aarch64.whl',
    sha256: '672338afbbb5989b66cd0c1354eb2406f77fdc2a97d5b594ee8dd26c745b250f',
  },
  'linux-x64': {
    url: 'https://files.pythonhosted.org/packages/9d/90/7febb5da8fe7130772f2d881aa69b806fabb4655da384b9aff9735b20fd2/clangd-22.1.1-py2.py3-none-manylinux_2_27_x86_64.manylinux_2_28_x86_64.whl',
    sha256: '861ccf58c143bcfcb3afd23c1e6c5d09144d3d634152221065d84102dfc35d4a',
  },
  'linux-arm64-musl': {
    url: 'https://files.pythonhosted.org/packages/34/9b/6c3a8186df6f593f3230b8d32f2f39d37a1e7eed4133c24258a48728bad2/clangd-22.1.1-py2.py3-none-musllinux_1_2_aarch64.whl',
    sha256: '7b3fdb2db5a6e6e7c2abfe130a2652b78bf8ced4c5ea7c727489120342d64937',
  },
  'linux-x64-musl': {
    url: 'https://files.pythonhosted.org/packages/1b/56/fd1ef2cd81ee0782f6025741255ceb1a4ca2ebf7adb8858b37952158e42e/clangd-22.1.1-py2.py3-none-musllinux_1_2_x86_64.whl',
    sha256: '73b1fb277e1dc12057e859a874f2241d062e808bfff839cc18eb70517be6f4e2',
  },
};

/** The build for this machine. Alpine and other musl systems need their own. */
function buildName(): string {
  const { header } = process.report.getReport() as { header: { glibcVersionRuntime?: string } };
  const musl = process.platform === 'linux' && !header.glibcVersionRuntime;
  return `${process.platform}-${process.arch}${musl ? '-musl' : ''}`;
}

const exists = (file: string) => fs.access(file).then(() => true, () => false);
let ready: Promise<string> | undefined;

/** Path to a clangd that can be run, downloading it when needed. */
export function ensureClangd(): Promise<string> {
  if (env.clangdPath) return Promise.resolve(env.clangdPath);
  ready ??= install().catch((error) => {
    ready = undefined;
    throw error;
  });
  return ready;
}

async function install(): Promise<string> {
  const build = BUILDS[buildName()];
  if (!build) throw new Error(`there is no clangd build for ${buildName()}`);
  const home = path.join(os.homedir(), '.cache', 'cortex', `clangd-${VERSION}`);
  const program = path.join(home, 'bin', 'clangd');
  if (await exists(program)) return program;

  console.log(`[C++] Downloading clangd ${VERSION}`);
  const response = await fetch(build.url, { signal: AbortSignal.timeout(120_000) });
  if (!response.ok) throw new Error(`clangd could not be downloaded (${response.status})`);
  const data = Buffer.from(await response.arrayBuffer());
  if (createHash('sha256').update(data).digest('hex') !== build.sha256) {
    throw new Error('the clangd download does not match its hash');
  }

  // Unpacked next to its final place and moved there whole, so a half-written copy is never used.
  await fs.mkdir(path.dirname(home), { recursive: true });
  const staging = await fs.mkdtemp(`${home}-`);
  try {
    for (const entry of new AdmZip(data).getEntries()) {
      const name = /^clangd\/data\/((?:bin\/clangd|lib\/clang\/\d+\/include\/).*)$/.exec(entry.entryName)?.[1];
      if (!name || entry.isDirectory || name.includes('..')) continue;
      const target = path.join(staging, name);
      await fs.mkdir(path.dirname(target), { recursive: true });
      await fs.writeFile(target, entry.getData());
    }
    await fs.chmod(path.join(staging, 'bin', 'clangd'), 0o755);
    await fs.rename(staging, home);
  } catch (error) {
    await fs.rm(staging, { recursive: true, force: true });
    // Another process may have finished first.
    if (!(await exists(program))) throw error;
  }
  return program;
}

export interface CppProject {
  files: ReadonlyMap<string, string>;
  /** Folders headers are included from, most used first. */
  includeRoots: readonly string[];
  /** Files to read as C instead of C++. */
  isC(file: string): boolean;
}

export async function withClangd<T>(
  project: CppProject,
  limits: { timeoutMs: number; jobs: number },
  work: (session: LanguageSession) => Promise<T>,
): Promise<T> {
  const program = await ensureClangd();
  return withLanguageServer(
    project.files,
    {
      name: 'clangd',
      languageId: 'cpp',
      timeoutMs: limits.timeoutMs,
      checkGuesses: true,
      command: (root) => ({
        file: program,
        args: [
          `--compile-commands-dir=${path.join(root, SUPPORT_DIR)}`,
          `-j=${limits.jobs}`,
          // Settings and build commands come from here only, never from the repository.
          '--enable-config=false',
          '--background-index=false',
          '--clang-tidy=false',
          '--header-insertion=never',
          '--pch-storage=memory',
          '--log=error',
        ],
      }),
      support: (root) => {
        const library = path.join(root, SUPPORT_DIR, 'include');
        const shared = [
          '-nostdlibinc', '-nostdinc++', '-w', '-ftemplate-depth=200', '-fconstexpr-steps=100000',
          ...project.includeRoots.map((dir) => `-I${path.join(root, dir)}`),
          '-isystem', library,
        ];
        const commands = [...project.files.keys()].map((file) => ({
          directory: root,
          file: path.join(root, file),
          arguments: ['clang', ...(project.isC(file) ? ['-xc', '-std=gnu17'] : ['-xc++', '-std=gnu++20']), ...shared, path.join(root, file)],
        }));
        return new Map([
          [`${SUPPORT_DIR}/compile_commands.json`, JSON.stringify(commands)],
          ...[...cppLibraryHeaders()].map(([name, text]): [string, string] => [`${SUPPORT_DIR}/include/${name}`, text]),
        ]);
      },
    },
    work,
  );
}
