'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowRightDuotone,
  CircleCheckDuotone,
  GitBranchDuotone,
  GitCommitHorizontalDuotone,
  TerminalDuotone,
} from '@/components/ui/rune-icons';
import { motion } from 'motion/react';
import { AnimatedBadge } from '@/components/motion/animated-badge';
import { ExpandingArrowButton } from '@/components/motion/expanding-arrow-button';
import { Tabs, TabsList, TabsTrigger } from '@/components/motion/tabs';
import { Spotlight } from '@/components/ui/spotlight';
import { CodeBlock } from '@/components/ui/code-block';

type PreviewTab = 'graph' | 'pr' | 'ast';

const astPreviewCode = `// Extracted by Tree-sitter AST worker
{
  symbolName: "getProjects",
  nodeType: "function",
  filePath: "app/(admin)/admin/github/page.tsx",
  calledBy: ["dbConnect", "find", "sort", "lean", "map"],
  imports: ["@/lib/mongodb", "@/models/Project"]
}`;

export default function HeroSection() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<PreviewTab>('graph');

  return (
    <section
      id="hero"
      className="relative w-full bg-white dark:bg-neutral-950 text-neutral-950 dark:text-neutral-100 overflow-hidden border-b border-neutral-200 dark:border-neutral-800/80 transition-colors"
    >
      {/* Subtle developer dot-grid background */}
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.3] dark:opacity-[0.16]"
        style={{
          backgroundImage: 'radial-gradient(currentColor 1px, transparent 1px)',
          backgroundSize: '24px 24px',
          color: 'var(--border-strong)',
        }}
      />

      {/* Subtle warm Spotlight */}
      <Spotlight
        className="-top-40 left-0 md:-top-24 md:left-48"
        fill="rgba(249, 115, 22, 0.14)"
      />

      {/* Split Hero: 40% Copy (Left) / 60% Interactive Product Visual (Right) */}
      <div className="relative z-10 mx-auto max-w-7xl px-5 sm:px-6 md:px-10 py-10 sm:py-16 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
        {/* Left 40% (5 cols): Outcome Headline + Benefit + CTAs + Proof */}
        <motion.div
          className="lg:col-span-5 space-y-5 sm:space-y-6"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: 'easeOut' }}
        >
          <AnimatedBadge
            status="info"
            size="sm"
            className="bg-neutral-100 dark:bg-neutral-900 border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300 font-mono rounded-md"
          >
            AST-Aware GraphRAG &amp; PR Review
          </AnimatedBadge>

          {/* <= 10 words, outcome-focused */}
          <h1 className="text-neutral-950 dark:text-white text-4xl sm:text-5xl font-semibold leading-[1.08] tracking-tight">
            Ship safer changes with your{' '}
            <span className="text-orange-500">AST call graph.</span>
          </h1>

          {/* Specific benefit */}
          <p className="text-neutral-600 dark:text-neutral-400 text-base sm:text-lg leading-relaxed max-w-md">
            Trace symbol dependencies, query architecture in plain English, and catch
            breaking PR blast radius before merge.
          </p>

          {/* Primary + Secondary CTAs — visible above fold on 375px mobile */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-1">
            <ExpandingArrowButton
              onClick={() => router.push('/login')}
              className="h-12 min-w-52 bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold rounded-full justify-center"
              accentClassName="bg-neutral-950/20 text-white"
            >
              Index a Repository
            </ExpandingArrowButton>
            <a
              href="#features"
              className="inline-flex items-center justify-center gap-2 bg-neutral-100 dark:bg-neutral-900 hover:bg-neutral-200/80 dark:hover:bg-neutral-800 border border-neutral-200 dark:border-neutral-800 text-neutral-800 dark:text-neutral-200 text-sm font-medium px-5 h-12 rounded-full transition-colors"
            >
              See How It Works
              <ArrowRightDuotone className="w-4 h-4" />
            </a>
          </div>

          {/* Grounded technical proof bar */}
          <div className="pt-4 border-t border-neutral-200 dark:border-neutral-800/80 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-mono text-neutral-500 dark:text-neutral-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              Tree-sitter AST
            </span>
            <span>·</span>
            <span>PostgreSQL + Prisma</span>
            <span>·</span>
            <span>Pinecone</span>
            <span>·</span>
            <span>BullMQ</span>
          </div>
        </motion.div>

        {/* Right 60% (7 cols): Interactive Product Visual */}
        <motion.div
          className="lg:col-span-7"
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.08, ease: 'easeOut' }}
        >
          <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/90 overflow-hidden shadow-lg">
            {/* Window Header + beUI Segment Tabs */}
            <div className="px-4 py-3 border-b border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950/80 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-mono text-neutral-600 dark:text-neutral-400">
                <TerminalDuotone className="w-3.5 h-3.5 text-orange-500" />
                <span>CodeVoyager3/portfolio</span>
              </div>

              <Tabs
                value={activeTab}
                onValueChange={(v) => setActiveTab(v as PreviewTab)}
                variant="segment"
              >
                <TabsList className="bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800">
                  <TabsTrigger value="graph" className="text-xs px-2.5 py-1">
                    Call Graph
                  </TabsTrigger>
                  <TabsTrigger value="pr" className="text-xs px-2.5 py-1">
                    PR Review
                  </TabsTrigger>
                  <TabsTrigger value="ast" className="text-xs px-2.5 py-1">
                    AST Chunk
                  </TabsTrigger>
                </TabsList>
              </Tabs>
            </div>

            {/* Interactive Tab Surface */}
            <div className="p-5 min-h-[300px] flex flex-col justify-between">
              {activeTab === 'graph' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between p-3.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded bg-orange-500/10 text-orange-600 dark:text-orange-400 border border-orange-500/25">
                          function
                        </span>
                        <code className="text-sm font-mono font-semibold text-neutral-950 dark:text-white">
                          getProjects()
                        </code>
                      </div>
                      <p className="text-xs font-mono text-neutral-500 mt-1 truncate">
                        app/(admin)/admin/github/page.tsx
                      </p>
                    </div>
                    <span className="text-xs font-mono text-neutral-500 dark:text-neutral-400 shrink-0">
                      5 edges
                    </span>
                  </div>

                  <div className="pl-4 border-l-2 border-orange-500/40 space-y-2">
                    {[
                      { name: 'dbConnect()', file: 'lib/mongodb.ts' },
                      { name: 'Project.find()', file: 'models/Project.ts' },
                      { name: 'sort()', file: 'mongoose query' },
                      { name: 'lean() -> map()', file: 'serialization' },
                    ].map((edge) => (
                      <div
                        key={edge.name}
                        className="flex items-center justify-between px-3 py-2 rounded-md bg-white dark:bg-neutral-950/80 border border-neutral-200 dark:border-neutral-800 text-xs font-mono"
                      >
                        <div className="flex items-center gap-2 text-neutral-800 dark:text-neutral-200">
                          <GitBranchDuotone className="w-3.5 h-3.5 text-orange-500 shrink-0" />
                          <span>{edge.name}</span>
                        </div>
                        <span className="text-neutral-500 text-[11px]">{edge.file}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {activeTab === 'pr' && (
                <div className="space-y-4">
                  <div className="p-4 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                        <GitCommitHorizontalDuotone className="w-4 h-4 text-orange-500" />
                        <span>PR #42 · Automated Blast Radius</span>
                      </div>
                      <span className="inline-flex items-center gap-1 text-xs font-mono text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded">
                        <CircleCheckDuotone className="w-3.5 h-3.5" />
                        2 callers checked
                      </span>
                    </div>
                    <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
                      BullMQ review worker traced downstream impact of{' '}
                      <code className="font-mono text-neutral-900 dark:text-neutral-200">
                        getProjects()
                      </code>{' '}
                      across indexed files:
                    </p>
                    <div className="space-y-1.5 font-mono text-xs">
                      <div className="px-3 py-2 rounded bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300">
                        • app/(admin)/admin/github/page.tsx — GitHubProjectsPage
                      </div>
                      <div className="px-3 py-2 rounded bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300">
                        • app/api/projects/route.ts — GET handler
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'ast' && (
                <CodeBlock
                  language="typescript"
                  filename="CodeChunk · PostgreSQL"
                  code={astPreviewCode}
                />
              )}

              {/* Footer telemetry strip */}
              <div className="mt-5 pt-3 border-t border-neutral-200 dark:border-neutral-800 flex items-center justify-between text-[11px] font-mono text-neutral-500 dark:text-neutral-400">
                <span>Indexed: 92 files · 195 chunks · 1,883 edges</span>
                <span className="text-orange-500">Live AST Index</span>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
