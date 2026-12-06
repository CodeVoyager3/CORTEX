'use client';

import React from 'react';
import { CodeBlock } from '@/components/ui/code-block';

function renderInline(text: string): React.ReactNode[] {
  // Handle <br>, <br/>, **bold**, __bold__, *italic*, `code`, and [label](url)
  const tokenRegex =
    /(<br\s*\/?>|\*\*[^*]+\*\*|__[^_]+__|`[^`]+`|\*[^*\n]+\*|\[[^\]]+\]\(https?:\/\/[^)\s]+\))/gi;
  const parts = text.split(tokenRegex);

  return parts.map((part, idx) => {
    if (!part) return null;

    if (/^<br\s*\/?>$/i.test(part)) {
      return <br key={idx} />;
    }
    if (
      (part.startsWith('**') && part.endsWith('**') && part.length > 4) ||
      (part.startsWith('__') && part.endsWith('__') && part.length > 4)
    ) {
      return (
        <strong key={idx} className="font-semibold text-neutral-950 dark:text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <em key={idx} className="italic text-neutral-700 dark:text-neutral-300">
          {part.slice(1, -1)}
        </em>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="font-mono text-[12px] px-1.5 py-0.5 rounded bg-neutral-100 dark:bg-neutral-800 text-orange-600 dark:text-orange-300 break-words"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    const linkMatch = part.match(/^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/);
    if (linkMatch) {
      return (
        <a
          key={idx}
          href={linkMatch[2]}
          target="_blank"
          rel="noopener noreferrer"
          className="text-orange-600 dark:text-orange-400 underline underline-offset-2 hover:text-orange-500"
        >
          {linkMatch[1]}
        </a>
      );
    }

    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.startsWith('|')) return false;
  const cells = trimmed
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|');
  return cells.length > 0 && cells.every((c) => /^\s*:?-{3,}:?\s*$/.test(c));
}

function parseTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());
}

function renderCellContent(cell: string): React.ReactNode {
  const subLines = cell.split(/<br\s*\/?>/gi).map((s) => s.trim()).filter(Boolean);
  if (subLines.length <= 1) {
    return renderInline(cell);
  }
  return (
    <div className="space-y-1">
      {subLines.map((sub, i) => (
        <div key={i}>{renderInline(sub)}</div>
      ))}
    </div>
  );
}

function renderTextSegment(segment: string, keyPrefix: string): React.ReactNode[] {
  const lines = segment.split('\n');
  const nodes: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i] ?? '';
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Markdown table: header row + separator row + 0..N body rows
    if (
      trimmed.startsWith('|') &&
      i + 1 < lines.length &&
      isTableSeparator(lines[i + 1] ?? '')
    ) {
      const headers = parseTableRow(trimmed);
      i += 2; // skip header and separator
      const rows: string[][] = [];
      while (i < lines.length && (lines[i] ?? '').trim().startsWith('|')) {
        rows.push(parseTableRow(lines[i] ?? ''));
        i += 1;
      }

      nodes.push(
        <div
          key={`${keyPrefix}-tbl-${i}`}
          className="my-2.5 overflow-x-auto rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950/50"
        >
          <table className="w-full text-left border-collapse text-xs sm:text-[13px]">
            <thead className="bg-neutral-50 dark:bg-neutral-800/70 border-b border-neutral-200 dark:border-neutral-800">
              <tr>
                {headers.map((h, hIdx) => (
                  <th
                    key={hIdx}
                    className="px-3 py-2.5 font-semibold text-neutral-900 dark:text-neutral-100 whitespace-nowrap"
                  >
                    {renderInline(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800/70">
              {rows.map((row, rIdx) => (
                <tr
                  key={rIdx}
                  className="hover:bg-neutral-50/70 dark:hover:bg-neutral-900/40 transition-colors align-top"
                >
                  {headers.map((_, cIdx) => (
                    <td
                      key={cIdx}
                      className="px-3 py-2.5 text-neutral-700 dark:text-neutral-300 leading-relaxed min-w-[140px]"
                    >
                      {renderCellContent(row[cIdx] ?? '')}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,})$/.test(trimmed)) {
      nodes.push(
        <hr key={`${keyPrefix}-hr-${i}`} className="my-2 border-neutral-200 dark:border-neutral-800" />,
      );
      i += 1;
      continue;
    }

    // Headings
    if (trimmed.startsWith('#### ')) {
      nodes.push(
        <h5
          key={`${keyPrefix}-h4-${i}`}
          className="text-xs font-semibold text-neutral-800 dark:text-neutral-200 pt-1.5"
        >
          {renderInline(trimmed.slice(5))}
        </h5>,
      );
      i += 1;
      continue;
    }
    if (trimmed.startsWith('### ')) {
      nodes.push(
        <h4
          key={`${keyPrefix}-h3-${i}`}
          className="text-xs font-semibold uppercase tracking-wider text-neutral-600 dark:text-neutral-300 pt-2"
        >
          {renderInline(trimmed.slice(4))}
        </h4>,
      );
      i += 1;
      continue;
    }
    if (trimmed.startsWith('## ')) {
      nodes.push(
        <h3
          key={`${keyPrefix}-h2-${i}`}
          className="text-sm font-semibold text-neutral-900 dark:text-neutral-100 pt-2"
        >
          {renderInline(trimmed.slice(3))}
        </h3>,
      );
      i += 1;
      continue;
    }
    if (trimmed.startsWith('# ')) {
      nodes.push(
        <h2
          key={`${keyPrefix}-h1-${i}`}
          className="text-base font-bold text-neutral-950 dark:text-white pt-1"
        >
          {renderInline(trimmed.slice(2))}
        </h2>,
      );
      i += 1;
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('> ')) {
      nodes.push(
        <blockquote
          key={`${keyPrefix}-bq-${i}`}
          className="border-l-2 border-orange-500/70 pl-3 py-0.5 text-neutral-700 dark:text-neutral-200 italic"
        >
          {renderInline(trimmed.slice(2))}
        </blockquote>,
      );
      i += 1;
      continue;
    }

    // Bullet lists (- , * , • )
    if (trimmed.startsWith('- ') || trimmed.startsWith('* ') || trimmed.startsWith('• ')) {
      nodes.push(
        <div key={`${keyPrefix}-ul-${i}`} className="flex items-start gap-2 pl-1">
          <span className="text-orange-500 mt-0.5 shrink-0">•</span>
          <span className="flex-1 min-w-0">{renderInline(trimmed.slice(2))}</span>
        </div>,
      );
      i += 1;
      continue;
    }

    // Ordered lists (1. , 2. , ...)
    const olMatch = trimmed.match(/^(\d+)\.\s+(.*)$/);
    if (olMatch) {
      nodes.push(
        <div key={`${keyPrefix}-ol-${i}`} className="flex items-start gap-2 pl-1">
          <span className="text-orange-500 font-mono text-xs mt-0.5 shrink-0">{olMatch[1]}.</span>
          <span className="flex-1 min-w-0">{renderInline(olMatch[2] ?? '')}</span>
        </div>,
      );
      i += 1;
      continue;
    }

    // Standalone bullet character emitted by some models on its own line
    if (trimmed === '•' && i + 1 < lines.length && (lines[i + 1] ?? '').trim()) {
      const nextText = (lines[i + 1] ?? '').trim();
      nodes.push(
        <div key={`${keyPrefix}-ul2-${i}`} className="flex items-start gap-2 pl-1">
          <span className="text-orange-500 mt-0.5 shrink-0">•</span>
          <span className="flex-1 min-w-0">{renderInline(nextText)}</span>
        </div>,
      );
      i += 2;
      continue;
    }

    // Default paragraph
    nodes.push(
      <p key={`${keyPrefix}-p-${i}`} className="text-neutral-700 dark:text-neutral-300">
        {renderInline(line)}
      </p>,
    );
    i += 1;
  }

  return nodes;
}

export function MarkdownMessage({ content }: { content: string }) {
  const segments = content.split(/(```[\w-]*\n[\s\S]*?```)/g);

  return (
    <div className="space-y-2.5 text-sm leading-relaxed">
      {segments.map((segment, idx) => {
        if (segment.startsWith('```') && segment.endsWith('```')) {
          const firstNl = segment.indexOf('\n');
          const lang = firstNl > 3 ? segment.slice(3, firstNl).trim() : 'typescript';
          const code = firstNl !== -1 ? segment.slice(firstNl + 1, -3).trimEnd() : segment.slice(3, -3);
          return (
            <div key={idx} className="my-2 overflow-hidden rounded-xl border border-neutral-200 dark:border-neutral-800">
              <CodeBlock language={lang || 'typescript'} filename={lang || 'snippet'} code={code} />
            </div>
          );
        }

        return (
          <div key={idx} className="space-y-1.5">
            {renderTextSegment(segment, `seg-${idx}`)}
          </div>
        );
      })}
    </div>
  );
}
