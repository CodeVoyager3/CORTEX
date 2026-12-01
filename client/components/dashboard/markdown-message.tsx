'use client';

import React from 'react';
import { CodeBlock } from '@/components/ui/code-block';

function renderInline(text: string): React.ReactNode[] {
  // Split on **bold** and `inline code`
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-neutral-950 dark:text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="font-mono text-[12px] px-1.5 py-0.5 rounded bg-neutral-100 dark:bg-neutral-800 text-orange-600 dark:text-orange-300"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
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

        const lines = segment.split('\n');
        return (
          <div key={idx} className="space-y-1.5">
            {lines.map((line, lIdx) => {
              const trimmed = line.trim();
              if (!trimmed) return null;
              if (trimmed.startsWith('### ')) {
                return (
                  <h4 key={lIdx} className="text-xs font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 pt-1">
                    {renderInline(trimmed.slice(4))}
                  </h4>
                );
              }
              if (trimmed.startsWith('## ')) {
                return (
                  <h3 key={lIdx} className="text-sm font-semibold text-neutral-900 dark:text-neutral-100 pt-1">
                    {renderInline(trimmed.slice(3))}
                  </h3>
                );
              }
              if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
                return (
                  <div key={lIdx} className="flex items-start gap-2 pl-1">
                    <span className="text-orange-500 mt-0.5">•</span>
                    <span className="flex-1">{renderInline(trimmed.slice(2))}</span>
                  </div>
                );
              }
              return <p key={lIdx}>{renderInline(line)}</p>;
            })}
          </div>
        );
      })}
    </div>
  );
}
