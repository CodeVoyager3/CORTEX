"use client";

import { ArrowUpRight, GitBranch, GitPullRequest, Layers, Terminal } from "lucide-react";
import { BentoGrid, BentoGridItem } from "@/components/ui/bento-grid";

const capabilities = [
  {
    icon: <Layers className="h-4 w-4 text-orange-500" />,
    title: "AST-Aware Indexing",
    description:
      "Parses TypeScript, JavaScript, Python, and C++ into discrete function and class chunks while filtering lockfiles and bundles.",
    className: "md:col-span-2",
    header: (
      <div className="flex flex-1 w-full h-full min-h-[6rem] rounded-lg bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 p-3 font-mono text-[11px] text-neutral-500 flex-col justify-between">
        <div className="flex items-center justify-between text-neutral-400">
          <span>tree-sitter · 4 languages</span>
          <span className="text-orange-500">TS · JS · Py · C++</span>
        </div>
        <div className="flex flex-wrap gap-1.5 mt-2">
          {["fn calculateBlastRadius()", "fn parseDiffHunks()", "fn buildTargetKeys()", "fn resolveImportSpecifier()"].map((fn) => (
            <span
              key={fn}
              className="px-2 py-0.5 rounded bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300"
            >
              {fn}
            </span>
          ))}
        </div>
      </div>
    ),
  },
  {
    icon: <GitBranch className="h-4 w-4 text-orange-500" />,
    title: "3-Hop Recursive Call Graph",
    description:
      "Queries GIN-indexed PostgreSQL call edges and pre-resolved imports via WITH RECURSIVE CTEs in milliseconds.",
    className: "md:col-span-1",
    header: (
      <div className="flex flex-1 w-full h-full min-h-[6rem] rounded-lg bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 p-3 font-mono text-[11px] flex-col justify-center gap-1.5">
        <div className="text-neutral-800 dark:text-neutral-200">calculateBlastRadius</div>
        <div className="pl-3 border-l border-orange-500/50 text-neutral-500 space-y-0.5">
          <div>→ buildTargetKeys</div>
          <div>→ $queryRaw CTE</div>
        </div>
      </div>
    ),
  },
  {
    icon: <GitPullRequest className="h-4 w-4 text-orange-500" />,
    title: "Automated PR Blast Radius",
    description:
      "GitHub App webhooks enqueue pg-boss PostgreSQL jobs to trace diff hunks, compute a 0–100 risk score, and post Mermaid PR graphs.",
    className: "md:col-span-1",
    header: (
      <div className="flex flex-1 w-full h-full min-h-[6rem] rounded-lg bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 p-3 font-mono text-[11px] flex-col justify-between">
        <span className="text-neutral-400">pg-boss · pull_request</span>
        <div className="flex items-center justify-between">
          <span className="text-neutral-800 dark:text-neutral-200">PR #42 · Risk 28/100</span>
          <span className="text-emerald-600 dark:text-emerald-400">Mermaid + Tests</span>
        </div>
      </div>
    ),
  },
  {
    icon: <Terminal className="h-4 w-4 text-orange-500" />,
    title: "Grounded Copilot & What-If",
    description:
      "Combines Pinecone semantic similarity with 3-hop SQL call-graph expansion so answers cite real files and refactor checklists.",
    className: "md:col-span-2",
    header: (
      <div className="flex flex-1 w-full h-full min-h-[6rem] rounded-lg bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 p-3 font-mono text-[11px] flex-col justify-between">
        <span className="text-neutral-400">hybrid-rag · pinecone + postgres</span>
        <p className="text-neutral-700 dark:text-neutral-300 truncate">
          &ldquo;What breaks if I change calculateBlastRadius() signature?&rdquo;
        </p>
      </div>
    ),
  },
];

export default function StatsSection() {
  return (
    <section
      id="stats"
      className="bg-neutral-50 dark:bg-neutral-950 w-full py-24 px-6 md:px-10 border-b border-neutral-200 dark:border-neutral-800/80"
    >
      <div className="mx-auto max-w-7xl space-y-12">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="space-y-4 max-w-xl">
            <div className="inline-flex items-center gap-2 rounded-md border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 px-3 py-1 text-xs font-mono text-neutral-600 dark:text-neutral-300">
              <span className="bg-orange-500 h-1.5 w-1.5 rounded-full" />
              Core Capabilities
            </div>

            <h2 className="text-3xl sm:text-4xl lg:text-5xl leading-[1.08] font-semibold tracking-tight text-neutral-950 dark:text-white">
              Built for real repositories, not toy snippets.
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-3">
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

        <BentoGrid className="md:auto-rows-[15rem]">
          {capabilities.map((item) => (
            <BentoGridItem
              key={item.title}
              title={item.title}
              description={item.description}
              header={item.header}
              icon={item.icon}
              className={cnBento(item.className)}
            />
          ))}
        </BentoGrid>
      </div>
    </section>
  );
}

function cnBento(extra?: string) {
  return `border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900/60 hover:border-orange-500/40 shadow-none hover:shadow-sm ${extra ?? ""}`;
}
