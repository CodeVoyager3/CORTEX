'use client';

import React from 'react';
import {
  CircleCheckDuotone,
  CodeXmlDuotone,
  GitBranchDuotone,
  GitCommitHorizontalDuotone,
  MessageSquareTextDuotone,
  ServerCogDuotone,
  TerminalDuotone,
} from '@/components/ui/rune-icons';
import { DirectionAwareTabs } from '@/components/ui/direction-aware-tabs';
import { TextAnimate } from '@/components/ui/text-animate';
import {
  MinimalCard,
  MinimalCardContent,
  MinimalCardDescription,
  MinimalCardTitle,
} from '@/components/ui/minimal-card';
import {
  TerminalAnimationBlinkingCursor,
  TerminalAnimationCommandBar,
  TerminalAnimationContent,
  TerminalAnimationOutput,
  TerminalAnimationRoot,
  TerminalAnimationTabList,
  TerminalAnimationTabTrigger,
  TerminalAnimationTrailingPrompt,
  TerminalAnimationWindow,
  type TabContent,
} from '@/components/ui/terminal-animation';
import { CircuitBoard } from '@/components/ui/circuit-board';
import { SecurityCheckpoint } from '@/components/ui/security-checkpoint';

const workflowTabs = [
  {
    id: 0,
    label: 'AST Call Graph',
    content: (
      <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-4">
        <MinimalCard className="p-5 bg-neutral-50 dark:bg-neutral-900/70 border border-neutral-200 dark:border-neutral-800 shadow-none">
          <MinimalCardContent className="p-0 space-y-3">
            <div className="w-9 h-9 rounded-lg bg-orange-500/10 border border-orange-500/20 flex items-center justify-center text-orange-500">
              <CodeXmlDuotone className="w-4 h-4" />
            </div>
            <MinimalCardTitle className="mt-0 px-0 text-base text-neutral-950 dark:text-white">
              Functions &amp; Arrow Components
            </MinimalCardTitle>
            <MinimalCardDescription className="px-0 text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
              Extracts top-level declarations, React arrow components, class methods, and
              Python/C++ definitions with exact line ranges.
            </MinimalCardDescription>
          </MinimalCardContent>
        </MinimalCard>

        <MinimalCard className="p-5 bg-neutral-50 dark:bg-neutral-900/70 border border-neutral-200 dark:border-neutral-800 shadow-none">
          <MinimalCardContent className="p-0 space-y-3">
            <div className="w-9 h-9 rounded-lg bg-orange-500/10 border border-orange-500/20 flex items-center justify-center text-orange-500">
              <GitBranchDuotone className="w-4 h-4" />
            </div>
            <MinimalCardTitle className="mt-0 px-0 text-base text-neutral-950 dark:text-white">
              Relative &amp; @/ Alias Imports
            </MinimalCardTitle>
            <MinimalCardDescription className="px-0 text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
              Resolves <code className="font-mono text-orange-500">./</code>,{' '}
              <code className="font-mono text-orange-500">../</code>, and{' '}
              <code className="font-mono text-orange-500">@/</code> path aliases to indexed
              repository files without skipping real directories.
            </MinimalCardDescription>
          </MinimalCardContent>
        </MinimalCard>

        <MinimalCard className="p-5 bg-neutral-50 dark:bg-neutral-900/70 border border-neutral-200 dark:border-neutral-800 shadow-none">
          <MinimalCardContent className="p-0 space-y-3">
            <div className="w-9 h-9 rounded-lg bg-orange-500/10 border border-orange-500/20 flex items-center justify-center text-orange-500">
              <ServerCogDuotone className="w-4 h-4" />
            </div>
            <MinimalCardTitle className="mt-0 px-0 text-base text-neutral-950 dark:text-white">
              Bidirectional Explorer
            </MinimalCardTitle>
            <MinimalCardDescription className="px-0 text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
              Inspect both outgoing callees and incoming callers (&ldquo;who calls X&rdquo;)
              in an interactive SVG dependency graph.
            </MinimalCardDescription>
          </MinimalCardContent>
        </MinimalCard>
      </div>
    ),
  },
  {
    id: 1,
    label: 'PR Blast Radius',
    content: (
      <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-4">
        <MinimalCard className="p-5 bg-neutral-50 dark:bg-neutral-900/70 border border-neutral-200 dark:border-neutral-800 shadow-none">
          <MinimalCardContent className="p-0 space-y-3">
            <div className="w-9 h-9 rounded-lg bg-orange-500/10 border border-orange-500/20 flex items-center justify-center text-orange-500">
              <GitCommitHorizontalDuotone className="w-4 h-4" />
            </div>
            <MinimalCardTitle className="mt-0 px-0 text-base text-neutral-950 dark:text-white">
              Diff-Scoped Symbol Detection
            </MinimalCardTitle>
            <MinimalCardDescription className="px-0 text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
              Parses only added and removed diff lines across TypeScript, JavaScript, Python,
              and C++—ignoring unchanged context noise.
            </MinimalCardDescription>
          </MinimalCardContent>
        </MinimalCard>

        <MinimalCard className="p-5 bg-neutral-50 dark:bg-neutral-900/70 border border-neutral-200 dark:border-neutral-800 shadow-none">
          <MinimalCardContent className="p-0 space-y-3">
            <div className="w-9 h-9 rounded-lg bg-orange-500/10 border border-orange-500/20 flex items-center justify-center text-orange-500">
              <CircleCheckDuotone className="w-4 h-4" />
            </div>
            <MinimalCardTitle className="mt-0 px-0 text-base text-neutral-950 dark:text-white">
              Recommended Tests to Run
            </MinimalCardTitle>
            <MinimalCardDescription className="px-0 text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
              Identifies impacted <code className="font-mono text-orange-500">*.test.*</code>{' '}
              and <code className="font-mono text-orange-500">*.spec.*</code> suites so
              reviewers know which tests verify the change.
            </MinimalCardDescription>
          </MinimalCardContent>
        </MinimalCard>

        <MinimalCard className="p-5 bg-neutral-50 dark:bg-neutral-900/70 border border-neutral-200 dark:border-neutral-800 shadow-none">
          <MinimalCardContent className="p-0 space-y-3">
            <div className="w-9 h-9 rounded-lg bg-orange-500/10 border border-orange-500/20 flex items-center justify-center text-orange-500">
              <TerminalDuotone className="w-4 h-4" />
            </div>
            <MinimalCardTitle className="mt-0 px-0 text-base text-neutral-950 dark:text-white">
              In-Place PR Updates
            </MinimalCardTitle>
            <MinimalCardDescription className="px-0 text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
              Updates the existing CORTEX review comment on every{' '}
              <code className="font-mono text-orange-500">synchronize</code> push instead of
              spamming threads.
            </MinimalCardDescription>
          </MinimalCardContent>
        </MinimalCard>
      </div>
    ),
  },
  {
    id: 2,
    label: 'Graph Copilot',
    content: (
      <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-4">
        <MinimalCard className="p-5 bg-neutral-50 dark:bg-neutral-900/70 border border-neutral-200 dark:border-neutral-800 shadow-none">
          <MinimalCardContent className="p-0 space-y-3">
            <div className="w-9 h-9 rounded-lg bg-orange-500/10 border border-orange-500/20 flex items-center justify-center text-orange-500">
              <MessageSquareTextDuotone className="w-4 h-4" />
            </div>
            <MinimalCardTitle className="mt-0 px-0 text-base text-neutral-950 dark:text-white">
              1-Hop Graph Expansion
            </MinimalCardTitle>
            <MinimalCardDescription className="px-0 text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
              Enriches Pinecone top-K semantic hits with incoming callers and referenced
              callee definitions from PostgreSQL before prompting.
            </MinimalCardDescription>
          </MinimalCardContent>
        </MinimalCard>

        <MinimalCard className="p-5 bg-neutral-50 dark:bg-neutral-900/70 border border-neutral-200 dark:border-neutral-800 shadow-none">
          <MinimalCardContent className="p-0 space-y-3">
            <div className="w-9 h-9 rounded-lg bg-orange-500/10 border border-orange-500/20 flex items-center justify-center text-orange-500">
              <CodeXmlDuotone className="w-4 h-4" />
            </div>
            <MinimalCardTitle className="mt-0 px-0 text-base text-neutral-950 dark:text-white">
              File &amp; Line Citations
            </MinimalCardTitle>
            <MinimalCardDescription className="px-0 text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
              Every retrieved snippet carries its exact repository path, symbol name, and{' '}
              <code className="font-mono text-orange-500">startLine-endLine</code> span.
            </MinimalCardDescription>
          </MinimalCardContent>
        </MinimalCard>

        <MinimalCard className="p-5 bg-neutral-50 dark:bg-neutral-900/70 border border-neutral-200 dark:border-neutral-800 shadow-none">
          <MinimalCardContent className="p-0 space-y-3">
            <div className="w-9 h-9 rounded-lg bg-orange-500/10 border border-orange-500/20 flex items-center justify-center text-orange-500">
              <ServerCogDuotone className="w-4 h-4" />
            </div>
            <MinimalCardTitle className="mt-0 px-0 text-base text-neutral-950 dark:text-white">
              Async BullMQ Ingestion
            </MinimalCardTitle>
            <MinimalCardDescription className="px-0 text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
              Default-branch pushes incrementally re-index only changed files using the
              GitHub Compare API with automatic retries.
            </MinimalCardDescription>
          </MinimalCardContent>
        </MinimalCard>
      </div>
    ),
  },
];

export function InteractiveWorkflowsSection() {
  return (
    <section className="w-full py-20 px-5 sm:px-8">
      <div className="max-w-5xl mx-auto space-y-10">
        <div className="text-center space-y-3 max-w-2xl mx-auto">
          <div className="inline-flex items-center gap-2 rounded-md border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 px-3 py-1 text-xs font-mono text-neutral-600 dark:text-neutral-300">
            <span className="bg-orange-500 h-1.5 w-1.5 rounded-full" />
            Interactive Walkthrough
          </div>
          <TextAnimate
            text="Three engines working in lockstep."
            type="calmInUp"
            className="text-3xl sm:text-4xl font-semibold tracking-tight text-neutral-950 dark:text-white justify-center"
          />
          <p className="text-sm sm:text-base text-neutral-600 dark:text-neutral-400">
            Switch between AST indexing, PR blast-radius analysis, and graph-expanded Copilot
            retrieval.
          </p>
        </div>

        <DirectionAwareTabs tabs={workflowTabs} />
      </div>
    </section>
  );
}

const terminalTabs: TabContent[] = [
  {
    label: 'index',
    command: 'cortex index CodeVoyager3/portfolio --branch main',
    lines: [
      { text: '', delay: 100 },
      { text: '  [RAG Worker] Downloading zipball CodeVoyager3/portfolio@bdda576', delay: 220 },
      { text: '  [Tree-sitter] Parsed 92 source files -> 195 symbol chunks', color: 'info', delay: 280 },
      { text: '  [Postgres] Persisted 1,883 outgoing call & import edges', color: 'success', delay: 260 },
      { text: '  [Pinecone] Upserted 3 global batches (96 chunks/req)', color: 'success', delay: 240 },
      { text: '  ✓ Ready for Copilot Chat & Dependency Explorer', color: 'success', delay: 180 },
    ],
  },
  {
    label: 'blast-radius',
    command: 'cortex review CodeVoyager3/portfolio --pr 42',
    lines: [
      { text: '', delay: 100 },
      { text: '  [Diff] Modified: app/(admin)/admin/github/page.tsx (getProjects)', delay: 240 },
      { text: '  [Graph] Direct callers: GitHubProjectsPage, GET /api/projects', color: 'info', delay: 280 },
      { text: '  [Tests] Recommended: __tests__/github-projects.spec.ts', color: 'warning', delay: 260 },
      { text: '  [GitHub] Updated comment <!-- cortex-review:pr-42 --> in place', color: 'success', delay: 220 },
    ],
  },
  {
    label: 'graph-chat',
    command: 'cortex ask "What depends on getProjects?"',
    lines: [
      { text: '', delay: 100 },
      { text: '  [Pinecone] Retrieved top 5 semantic matches', delay: 220 },
      { text: '  [Graph Expansion] Attached 2 incoming callers + 5 callee defs', color: 'info', delay: 280 },
      { text: '  → getProjects() in app/(admin)/admin/github/page.tsx:14-31', color: 'success', delay: 240 },
      { text: '    calls dbConnect, find, sort, lean, map', delay: 180 },
    ],
  },
];

export function LiveTerminalSection() {
  return (
    <section className="w-full py-20 px-5 sm:px-8">
      <div className="max-w-5xl mx-auto space-y-8">
        <div className="text-center space-y-3 max-w-2xl mx-auto">
          <div className="inline-flex items-center gap-2 rounded-md border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 px-3 py-1 text-xs font-mono text-neutral-600 dark:text-neutral-300">
            <span className="bg-orange-500 h-1.5 w-1.5 rounded-full" />
            Worker Telemetry
          </div>
          <TextAnimate
            text="See what happens on every push and PR."
            type="calmInUp"
            className="text-3xl sm:text-4xl font-semibold tracking-tight text-neutral-950 dark:text-white justify-center"
          />
          <p className="text-sm sm:text-base text-neutral-600 dark:text-neutral-400">
            Watch the background BullMQ pipeline index symbols, trace blast radius, and answer
            architecture queries.
          </p>
        </div>

        <TerminalAnimationRoot
          tabs={terminalTabs}
          alwaysDark
          className="relative rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-neutral-950 overflow-hidden shadow-xl"
        >
          <TerminalAnimationWindow
            minHeight="20rem"
            animateOnVisible={false}
            backgroundColor="#0a0a0a"
            className="rounded-none"
          >
            {/* Header bar */}
            <div className="px-4 py-3 border-b border-neutral-800 bg-neutral-900/70 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-mono text-neutral-400">
                <TerminalDuotone className="w-3.5 h-3.5 text-orange-500" />
                <span>cortex-worker</span>
              </div>

              <TerminalAnimationTabList className="flex items-center gap-1 rounded-lg bg-neutral-950 p-1 border border-neutral-800">
                {terminalTabs.map((tab, idx) => (
                  <TerminalAnimationTabTrigger
                    key={tab.label}
                    index={idx}
                    className="px-2.5 py-1 rounded-md text-xs font-mono text-neutral-400 data-[state=active]:bg-orange-500 data-[state=active]:text-white transition-colors"
                  >
                    {tab.label}
                  </TerminalAnimationTabTrigger>
                ))}
              </TerminalAnimationTabList>
            </div>

            <TerminalAnimationContent className="font-mono text-xs sm:text-sm text-neutral-200 space-y-3">
              <div className="flex items-center gap-2 text-neutral-100">
                <span className="text-orange-500">$</span>
                <TerminalAnimationCommandBar cursor={<TerminalAnimationBlinkingCursor className="bg-orange-500" />} />
              </div>

              <TerminalAnimationOutput
                className="space-y-1.5 text-xs sm:text-[13px] leading-relaxed"
                renderLine={(line, _idx, visible) => {
                  if (!visible) return null;
                  const cls =
                    line.color === 'success'
                      ? 'text-emerald-400'
                      : line.color === 'info'
                        ? 'text-orange-400'
                        : line.color === 'warning'
                          ? 'text-amber-300'
                          : 'text-neutral-400';
                  return <div className={cls}>{line.text || '\u00A0'}</div>;
                }}
              />

              <TerminalAnimationTrailingPrompt className="flex items-center gap-2 text-neutral-400 pt-2">
                <span className="text-orange-500">$</span>
                <TerminalAnimationBlinkingCursor className="bg-orange-500" />
              </TerminalAnimationTrailingPrompt>
            </TerminalAnimationContent>
          </TerminalAnimationWindow>
        </TerminalAnimationRoot>
      </div>
    </section>
  );
}

export function CircuitArchitectureSection() {
  return (
    <section className="w-full py-20 px-5 sm:px-8">
      <div className="max-w-5xl mx-auto space-y-10">
        <div className="text-center space-y-3 max-w-2xl mx-auto">
          <div className="inline-flex items-center gap-2 rounded-md border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 px-3 py-1 text-xs font-mono text-neutral-600 dark:text-neutral-300">
            <span className="bg-orange-500 h-1.5 w-1.5 rounded-full" />
            Unified AST Fabric
          </div>
          <TextAnimate
            text="Every file, import, and call edge connected."
            type="calmInUp"
            className="text-3xl sm:text-4xl font-semibold tracking-tight text-neutral-950 dark:text-white justify-center"
          />
          <p className="text-sm sm:text-base text-neutral-600 dark:text-neutral-400">
            Tree-sitter parses TypeScript, JavaScript, Python, and C++ into a single queryable
            dependency fabric backed by PostgreSQL and Pinecone.
          </p>
        </div>

        <CircuitBoard />
      </div>
    </section>
  );
}

export function SecurityGateSection() {
  return (
    <section className="w-full py-20 px-5 sm:px-8">
      <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
        <div className="lg:col-span-5 space-y-5">
          <div className="inline-flex items-center gap-2 rounded-md border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 px-3 py-1 text-xs font-mono text-neutral-600 dark:text-neutral-300">
            <span className="bg-orange-500 h-1.5 w-1.5 rounded-full" />
            Verified &amp; Scoped
          </div>
          <TextAnimate
            text="Built to guard every pull request."
            type="calmInUp"
            className="text-3xl sm:text-4xl font-semibold tracking-tight text-neutral-950 dark:text-white"
          />
          <p className="text-sm sm:text-base text-neutral-600 dark:text-neutral-400 leading-relaxed">
            Webhook payloads are HMAC-SHA256 verified on raw bytes, API routes enforce Clerk
            JWTs and rate limits, and feature-branch pushes never overwrite your default index.
          </p>
        </div>

        <div className="lg:col-span-7">
          <SecurityCheckpoint
            title="CORTEX PR Gate"
            subtitle="HMAC · Clerk JWT · AST Check"
            message="Verified webhook signature, isolated default-branch index, and mapped 2 impacted callers + test suites."
            className="mx-auto"
          />
        </div>
      </div>
    </section>
  );
}
