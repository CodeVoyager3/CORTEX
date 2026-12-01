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
