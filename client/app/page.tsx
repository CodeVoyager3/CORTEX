"use client";

import { CheckCircle2, GitBranch, GitPullRequest, Terminal } from "lucide-react";
import { SiteHeader } from "@/components/arc/blocks/site-header/site-header";
import { HeroSection } from "@/components/arc/blocks/hero-section/hero-section";
import { StatsBand, type Stat } from "@/components/arc/blocks/stats-band/stats-band";
import FeaturesSection from "@/components/ui/feature-2";
import { CtaSection } from "@/components/arc/blocks/cta-section/cta-section";
import { FaqSection, type FaqItem } from "@/components/arc/blocks/faq-section/faq-section";
import { SiteFooter } from "@/components/arc/blocks/site-footer/site-footer";

const cortexBrandMark = (
  <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-orange-500 text-white">
    <GitBranch className="h-4 w-4" />
  </span>
);

const headerItems = [
  { value: "architecture", label: "Architecture", href: "#features" },
  { value: "capabilities", label: "Capabilities", href: "#stats" },
  { value: "faq", label: "FAQ", href: "#faq" },
  { value: "github", label: "GitHub", href: "https://github.com/CodeVoyager3/CORTEX" },
];

const cortexStats: Stat[] = [
  {
    value: 96,
    label: "Chunks per embedding batch",
    context: "Global batching keeps repository ingestion fast",
    visual: { kind: "distribution", bins: [18, 32, 48, 64, 80, 96, 84, 72], max: 96, marker: 64 },
  },
  {
    value: 50,
    label: "Max graph edges per lookup",
    context: "Deterministic PostgreSQL call-edge & import resolution",
    visual: { kind: "trend", values: [12, 18, 26, 35, 42, 50] },
  },
  {
    value: 6,
    label: "Supported AST languages",
    context: "TypeScript, JavaScript, Python, Go, Java, Rust",
    visual: { kind: "map", points: [[-122.4, 37.7], [-74.0, 40.7], [0.1, 51.5], [77.6, 12.9], [139.7, 35.7]] },
  },
  {
    value: 100,
    suffix: "%",
    label: "AST-grounded edges",
    context: "Zero hallucinated callers in Dependency Explorer",
    visual: { kind: "uptime", days: Array.from({ length: 30 }, () => 100) },
  },
];

const cortexFaqs: FaqItem[] = [
  {
    question: "What is CORTEX and how does it work?",
    answer:
      "CORTEX combines Tree-sitter AST parsing, a PostgreSQL dependency graph, and Pinecone vector embeddings. It indexes repositories asynchronously via BullMQ so you can query architecture in Copilot Chat, trace symbol dependencies visually, and run automated PR blast-radius reviews.",
    category: "General",
  },
  {
    question: "How do I index a GitHub repository?",
    answer:
      "Open the Repositories tab in the dashboard and paste any GitHub repository URL or owner/name (for example, CodeVoyager3/portfolio). For private repositories or automated PR reviews, install the CORTEX GitHub App directly from the onboarding banner.",
    category: "General",
  },
  {
    question: "How does Dependency Explorer avoid LLM hallucinations?",
    answer:
      "Dependency Explorer queries the AST-populated CodeChunk table in PostgreSQL directly—resolving outgoing function calls (calledBy) and relative imports against files that exist in the indexed repository.",
    category: "Technical",
  },
  {
    question: "What happens when a Pull Request is opened?",
    answer:
      "When the CORTEX GitHub App is installed, pull request webhooks enqueue a review job. The worker inspects changed files, computes downstream blast radius across the dependency graph, and posts structured findings with severity levels directly to the PR.",
    category: "Technical",
  },
  {
    question: "How are build artifacts and generated files handled?",
    answer:
      "During ingestion, CORTEX automatically excludes lockfiles, minified bundles, source maps, type declarations (.d.ts), and build directories (.next, dist, out, node_modules), and batches embeddings globally.",
    category: "Technical",
  },
];

function HeroAstPreview() {
  return (
    <div className="w-full rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/90 overflow-hidden shadow-lg">
      <div className="px-4 py-3 border-b border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950/70 flex items-center justify-between">
        <div className="flex items-center gap-2 text-xs font-mono text-neutral-500 dark:text-neutral-400">
          <Terminal className="w-3.5 h-3.5 text-orange-500" />
          <span>cortex-graph · dependency-trace</span>
        </div>
        <span className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded">
          AST Indexed
        </span>
      </div>

      <div className="p-5 space-y-4">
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

        <div className="pl-4 border-l border-neutral-200 dark:border-neutral-800 space-y-2">
          {[
            { name: "dbConnect()", file: "lib/mongodb.ts" },
            { name: "Project.find()", file: "models/Project.ts" },
            { name: "sort() -> lean() -> map()", file: "query pipeline" },
          ].map((edge) => (
            <div
              key={edge.name}
              className="flex items-center justify-between px-3 py-2 rounded-md bg-white dark:bg-neutral-950/70 border border-neutral-200 dark:border-neutral-800/80 text-xs font-mono"
            >
              <div className="flex items-center gap-2 text-neutral-800 dark:text-neutral-200">
                <span className="text-orange-500">→</span>
                <span>{edge.name}</span>
              </div>
              <span className="text-neutral-500 text-[11px]">{edge.file}</span>
            </div>
          ))}
        </div>

        <div className="p-3.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-1.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-medium text-neutral-800 dark:text-neutral-200">
              <GitPullRequest className="w-3.5 h-3.5 text-orange-500" />
              <span>PR #42 · Blast Radius Check</span>
            </div>
            <span className="inline-flex items-center gap-1 text-[11px] font-mono text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="w-3 h-3" />2 callers verified
            </span>
          </div>
          <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
            Modifying <code className="font-mono text-neutral-900 dark:text-neutral-200">getProjects</code>{" "}
            impacts <code className="font-mono text-neutral-900 dark:text-neutral-200">GitHubProjectsPage</code>{" "}
            and <code className="font-mono text-neutral-900 dark:text-neutral-200">GET /api/projects</code>.
          </p>
        </div>
      </div>
    </div>
  );
}

export default function LandingPage() {
  return (
    <div className="min-h-screen w-full bg-white dark:bg-neutral-950 text-neutral-950 dark:text-neutral-100">
      <SiteHeader
        variant="simple"
        brand={{ name: "CORTEX", href: "/", mark: cortexBrandMark }}
        items={headerItems}
        secondaryAction={{ label: "Sign in", href: "/login" }}
        primaryAction={{ label: "Open Dashboard", href: "/dashboard" }}
      />

      <main className="w-full">
        <HeroSection
          variant="split"
          announcement={{ label: "Tree-sitter AST · Hybrid GraphRAG · GitHub App", href: "#features" }}
          title="Codebase intelligence built on your AST call graph."
          description="CORTEX parses functions, imports, and call edges into a queryable dependency graph and vector index—powering grounded codebase Q&A and automated blast-radius PR reviews."
          primaryAction={{ label: "Index a repository", href: "/login" }}
          secondaryAction={{ label: "Architecture", href: "#features" }}
          meta={["Tree-sitter", "PostgreSQL + Prisma", "Pinecone", "BullMQ"]}
          media={<HeroAstPreview />}
        />

        <div id="stats">
          <StatsBand
            layout="divided"
            title="Built for real repositories, not toy snippets."
            description="Every component in CORTEX—from background BullMQ ingestion queues to Tree-sitter edge resolution—is engineered for production codebases."
            stats={cortexStats}
          />
        </div>

        <FeaturesSection />

        <CtaSection
          variant="split"
          title="Index a repository in minutes."
          description="Connect the CORTEX GitHub App or paste any public repository URL to build an AST dependency graph and start querying immediately."
          primaryAction={{ label: "Open Dashboard", href: "/dashboard" }}
          secondaryAction={{ label: "Sign in", href: "/login" }}
          points={[
            "Tree-sitter AST chunking across 6 languages",
            "Deterministic PostgreSQL call-edge traversal",
            "Automated PR blast-radius reviews via webhooks",
          ]}
        />

        <div id="faq">
          <FaqSection
            variant="search"
            title="Frequently asked questions"
            description="How indexing, AST graph traversal, and automated PR reviews work under the hood."
            items={cortexFaqs}
            contact={null}
          />
        </div>
      </main>

      <SiteFooter
        variant="columns"
        brand={{ name: "CORTEX", href: "/", mark: cortexBrandMark }}
        tagline="AST-aware codebase intelligence, dependency graph traversal, and automated pull request blast-radius reviews."
        columns={[
          {
            title: "Product",
            links: [
              { label: "Architecture", href: "#features" },
              { label: "Capabilities", href: "#stats" },
              { label: "FAQ", href: "#faq" },
              { label: "Dashboard", href: "/dashboard" },
            ],
          },
          {
            title: "Source",
            links: [
              { label: "GitHub Repository", href: "https://github.com/CodeVoyager3/CORTEX", external: true },
              { label: "Sign In", href: "/login" },
            ],
          },
        ]}
        legal={[]}
        socials={[
          { label: "GitHub", href: "https://github.com/CodeVoyager3/CORTEX", external: true },
        ]}
        newsletter={null}
        status={{ label: "Dashboard & API", tone: "success", href: "/dashboard" }}
      />
    </div>
  );
}
