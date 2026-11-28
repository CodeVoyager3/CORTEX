"use client";

import { ArrowUpRight, GitBranch, GitPullRequest, Layers, Terminal } from "lucide-react";

const capabilities = [
  {
    icon: Layers,
    label: "AST-Aware Indexing",
    metric: "Symbol-level",
    description:
      "Parses TypeScript, JavaScript, Python, Go, Java, and Rust into discrete function and class chunks while filtering out lockfiles, build artifacts, and bundles.",
  },
  {
    icon: GitBranch,
    label: "Deterministic Call Graph",
    metric: "Zero hallucination",
    description:
      "Dependency lookups query persisted PostgreSQL call edges and resolved relative imports directly—so every caller and callee trace is backed by your actual AST.",
  },
  {
    icon: GitPullRequest,
    label: "Automated PR Blast Radius",
    metric: "GitHub App",
    description:
      "Webhook-triggered BullMQ workers inspect pull request diffs, compute downstream impact across indexed files, and post severity-ranked review comments.",
  },
  {
    icon: Terminal,
    label: "Grounded Copilot Chat",
    metric: "Hybrid RAG",
    description:
      "Combines Pinecone semantic similarity with structural dependency context so architectural questions return exact file paths and symbol references.",
  },
];

export default function StatsSection() {
  return (
    <section
      id="stats"
      className="bg-neutral-50 dark:bg-neutral-950 w-full py-24 px-6 md:px-10 border-b border-neutral-200 dark:border-neutral-800/80"
    >
      <div className="mx-auto max-w-7xl">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 items-start">
          {/* Left Header */}
          <div className="lg:col-span-5 space-y-6">
            <div className="inline-flex items-center gap-2 rounded-md border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 px-3 py-1 text-xs font-mono text-neutral-600 dark:text-neutral-300">
              <span className="bg-orange-500 h-1.5 w-1.5 rounded-full" />
              Core Capabilities
            </div>

            <h2 className="text-3xl sm:text-4xl lg:text-5xl leading-[1.08] font-semibold tracking-tight text-neutral-950 dark:text-white">
              Built for real repositories, not toy snippets.
            </h2>

            <p className="text-neutral-600 dark:text-neutral-400 text-base leading-relaxed max-w-md">
              Every component in CORTEX—from background BullMQ ingestion queues to Tree-sitter
              edge resolution—is engineered for production codebases.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <a
                href="/login"
                className="inline-flex items-center gap-2 bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold px-5 py-2.5 rounded-lg transition-colors"
              >
                Get Started
              </a>
              <a
                href="#faq"
                className="inline-flex items-center gap-1.5 border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-sm font-medium px-5 py-2.5 rounded-lg transition-colors"
              >
                Read FAQ
                <ArrowUpRight className="w-4 h-4" />
              </a>
            </div>
          </div>

          {/* Right 2x2 Architectural Grid */}
          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
            {capabilities.map((cap) => {
              const Icon = cap.icon;
              return (
                <div
                  key={cap.label}
                  className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900/60 p-6 flex flex-col justify-between gap-4 hover:border-orange-500/40 transition-colors"
                >
                  <div>
                    <div className="flex items-center justify-between mb-5">
                      <div className="w-9 h-9 rounded-lg bg-orange-500/10 border border-orange-500/20 flex items-center justify-center">
                        <Icon className="w-4 h-4 text-orange-500" />
                      </div>
                      <span className="text-[11px] font-mono text-neutral-500 dark:text-neutral-400 border border-neutral-200 dark:border-neutral-800 px-2 py-0.5 rounded">
                        {cap.metric}
                      </span>
                    </div>
                    <h3 className="text-base font-semibold text-neutral-950 dark:text-white mb-2">
                      {cap.label}
                    </h3>
                    <p className="text-sm text-neutral-600 dark:text-neutral-400 leading-relaxed">
                      {cap.description}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
