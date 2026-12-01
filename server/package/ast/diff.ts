/**
 * Unified diff hunk parser.
 *
 * Extracts changed line spans per file directly from `@@ -oldStart,oldCount +newStart,newCount @@`
 * headers so CORTEX can intersect PR diffs against indexed CodeChunk `[startLine, endLine]`
 * spans even when edits occur deep inside an existing function body.
 */

export interface DiffHunk {
  startLine: number;
  endLine: number;
}

export interface FileDiffHunks {
  filePath: string;
  hunks: DiffHunk[];
}

const FILE_HEADER_RE = /^diff --git a\/([^\s]+) b\/([^\s]+)$/;
const HUNK_HEADER_RE = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/;

export function parseDiffHunks(diffText: string): FileDiffHunks[] {
  const byFile = new Map<string, DiffHunk[]>();
  let currentFile: string | null = null;

  for (const line of diffText.split('\n')) {
    const fileMatch = FILE_HEADER_RE.exec(line);
    if (fileMatch) {
      const candidate = (fileMatch[2] || fileMatch[1] || '').trim();
      currentFile = candidate && !candidate.startsWith('"') ? candidate : null;
      if (currentFile && !byFile.has(currentFile)) {
        byFile.set(currentFile, []);
      }
      continue;
    }

    if (!currentFile) continue;

    const hunkMatch = HUNK_HEADER_RE.exec(line);
    if (hunkMatch) {
      const start = Number(hunkMatch[1]);
      const count = hunkMatch[2] !== undefined ? Number(hunkMatch[2]) : 1;
      const startLine = Math.max(1, start);
      const endLine = count > 0 ? startLine + count - 1 : startLine;
      byFile.get(currentFile)!.push({ startLine, endLine });
    }
  }

  return Array.from(byFile.entries()).map(([filePath, hunks]) => ({
    filePath,
    hunks,
  }));
}

const IGNORED_DIFF_PATTERNS = [
  /(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|bun\.lockb?)$/i,
  /\.(min\.js|min\.css|map|svg|png|jpe?g|gif|webp|ico|woff2?|ttf|eot|pdf)$/i,
  /(^|\/)(dist|build|\.next|out|coverage|migrations)\//i,
];

export function shouldSkipDiffFile(filePath: string): boolean {
  const normalized = filePath.replace(/\\/g, '/').replace(/^\/+/, '');
  return IGNORED_DIFF_PATTERNS.some((re) => re.test(normalized));
}

export function isNonLogicFile(filePath: string): boolean {
  return /\.(md|mdx|txt|json|ya?ml|toml|ini|css|scss|less)$/i.test(filePath);
}

/**
 * Strips lockfiles/generated assets and trims long unchanged context runs
 * to keep at most ±5 context lines around actual `+`/`-` edits.
 */
export function pruneDiffText(diffText: string): {
  prunedDiff: string;
  keptFiles: string[];
  skippedFiles: string[];
} {
  const sections = diffText.split(/(?=^diff --git )/m).filter((s) => s.trim().length > 0);
  const keptSections: string[] = [];
  const keptFiles: string[] = [];
  const skippedFiles: string[] = [];

  for (const section of sections) {
    const firstLine = section.split('\n', 1)[0] ?? '';
    const m = FILE_HEADER_RE.exec(firstLine);
    const filePath = (m?.[2] || m?.[1] || '').trim();

    if (filePath && shouldSkipDiffFile(filePath)) {
      skippedFiles.push(filePath);
      continue;
    }

    if (filePath) keptFiles.push(filePath);

    const lines = section.split('\n');
    const isChanged = lines.map(
      (l) =>
        l.startsWith('diff --git ') ||
        l.startsWith('--- ') ||
        l.startsWith('+++ ') ||
        l.startsWith('@@ ') ||
        ((l.startsWith('+') || l.startsWith('-')) && !l.startsWith('+++') && !l.startsWith('---')),
    );

    const keepLine = new Array<boolean>(lines.length).fill(false);
    for (let i = 0; i < lines.length; i++) {
      if (!isChanged[i]) continue;
      const start = Math.max(0, i - 5);
      const end = Math.min(lines.length - 1, i + 5);
      for (let j = start; j <= end; j++) {
        keepLine[j] = true;
      }
    }

    const prunedLines = lines.filter((_l, i) => keepLine[i]);
    keptSections.push(prunedLines.join('\n'));
  }

  return {
    prunedDiff: keptSections.join('\n'),
    keptFiles: [...new Set(keptFiles)],
    skippedFiles: [...new Set(skippedFiles)],
  };
}
