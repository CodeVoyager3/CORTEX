"use client";

import { GitBranchDuotone } from "@/components/ui/rune-icons";
import { SiteHeader } from "@/components/arc/blocks/site-header/site-header";
import HeroSection from "@/components/ui/hero-13";
import { StatsBand, type Stat } from "@/components/arc/blocks/stats-band/stats-band";
import FeaturesSection from "@/components/ui/feature-2";
import { CtaSection } from "@/components/arc/blocks/cta-section/cta-section";
import { FaqSection, type FaqItem } from "@/components/arc/blocks/faq-section/faq-section";
import { SiteFooter } from "@/components/arc/blocks/site-footer/site-footer";
import { SectionReveal } from "@/components/ui/section-reveal";
import {
  CircuitArchitectureSection,
  InteractiveWorkflowsSection,
  LiveTerminalSection,
  SecurityGateSection,
} from "@/components/ui/cult-showcase";

const cortexBrandMark = (
  <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-orange-500 text-white">
    <GitBranchDuotone className="h-4 w-4" />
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
    value: 4,
    label: "Supported AST languages",
    context: "TypeScript, JavaScript, Python, C++",
    visual: { kind: "map", points: [[-122.4, 37.7], [-74.0, 40.7], [0.1, 51.5], [77.6, 12.9], [139.7, 35.7]] },
  },
  {
    value: 96,
    label: "Vector + AST retrieval",
    context: "Symbol-level chunking with call & import edges",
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

function SectionDivider() {
  return (
    <div className="relative w-full h-px bg-neutral-200 dark:bg-neutral-800/80">
      <div className="relative mx-auto max-w-6xl h-full">
        <span
          aria-hidden="true"
          className="hidden sm:flex items-center justify-center absolute -left-2 -top-2 w-4 h-4 text-[11px] font-mono text-neutral-400 dark:text-neutral-600 select-none bg-white dark:bg-neutral-950"
        >
          +
        </span>
        <span
          aria-hidden="true"
          className="hidden sm:flex items-center justify-center absolute -right-2 -top-2 w-4 h-4 text-[11px] font-mono text-neutral-400 dark:text-neutral-600 select-none bg-white dark:bg-neutral-950"
        >
          +
        </span>
      </div>
    </div>
  );
}

export default function LandingPage() {
  return (
    <div className="min-h-screen w-full bg-white dark:bg-neutral-950 text-neutral-950 dark:text-neutral-100 overflow-x-clip">
      <SiteHeader
        variant="simple"
        brand={{ name: "CORTEX", href: "/", mark: cortexBrandMark }}
        items={headerItems}
        secondaryAction={{ label: "Sign in", href: "/login" }}
        primaryAction={{ label: "Open Dashboard", href: "/dashboard" }}
      />

      {/* Full-bleed Hero (backdrop spans 100% width; rails overlay inside HeroSection) */}
      <main className="w-full">
        <HeroSection />

        <SectionDivider />

        <div className="px-4 sm:px-8 lg:px-14">
          <div
            id="stats"
            className="max-w-6xl mx-auto border-x border-neutral-200 dark:border-neutral-800/80 min-h-screen flex flex-col justify-center"
          >
            <SectionReveal>
              <StatsBand
                layout="divided"
                title="Built for real repositories, not toy snippets."
                description="Every component in CORTEX—from background BullMQ ingestion queues to Tree-sitter edge resolution—is engineered for production codebases."
                stats={cortexStats}
              />
            </SectionReveal>
          </div>
        </div>

        <SectionDivider />

        <div className="px-4 sm:px-8 lg:px-14">
          <div className="max-w-6xl mx-auto border-x border-neutral-200 dark:border-neutral-800/80">
            <FeaturesSection />
          </div>
        </div>

        <SectionDivider />

        <div className="px-4 sm:px-8 lg:px-14">
          <div className="max-w-6xl mx-auto border-x border-neutral-200 dark:border-neutral-800/80 min-h-screen flex flex-col justify-center">
            <SectionReveal>
              <InteractiveWorkflowsSection />
            </SectionReveal>
          </div>
        </div>

        <SectionDivider />

        <div className="px-4 sm:px-8 lg:px-14">
          <div className="max-w-6xl mx-auto border-x border-neutral-200 dark:border-neutral-800/80 min-h-screen flex flex-col justify-center">
            <SectionReveal>
              <LiveTerminalSection />
            </SectionReveal>
          </div>
        </div>

        <SectionDivider />

        <div className="px-4 sm:px-8 lg:px-14">
          <div className="max-w-6xl mx-auto border-x border-neutral-200 dark:border-neutral-800/80 min-h-screen flex flex-col justify-center">
            <SectionReveal>
              <CircuitArchitectureSection />
            </SectionReveal>
          </div>
        </div>

        <SectionDivider />

        <div className="px-4 sm:px-8 lg:px-14">
          <div className="max-w-6xl mx-auto border-x border-neutral-200 dark:border-neutral-800/80 min-h-screen flex flex-col justify-center">
            <SectionReveal>
              <SecurityGateSection />
            </SectionReveal>
          </div>
        </div>

        <SectionDivider />

        <div className="px-4 sm:px-8 lg:px-14">
          <div className="max-w-6xl mx-auto border-x border-neutral-200 dark:border-neutral-800/80 min-h-screen flex flex-col justify-center">
            <SectionReveal>
              <CtaSection
                variant="split"
                title="Index a repository in minutes."
                description="Connect the CORTEX GitHub App or paste any public repository URL to build an AST dependency graph and start querying immediately."
                primaryAction={{ label: "Open Dashboard", href: "/dashboard" }}
                secondaryAction={{ label: "Sign in", href: "/login" }}
                points={[
                  "Tree-sitter AST chunking across 4 languages",
                  "PostgreSQL call-edge & import resolution",
                  "Automated PR blast-radius reviews via webhooks",
                ]}
              />
            </SectionReveal>
          </div>
        </div>

        <SectionDivider />

        <div className="px-4 sm:px-8 lg:px-14">
          <div
            id="faq"
            className="max-w-6xl mx-auto border-x border-neutral-200 dark:border-neutral-800/80 min-h-screen flex flex-col justify-center"
          >
            <SectionReveal>
              <FaqSection
                variant="search"
                title="Frequently asked questions"
                description="How indexing, AST graph traversal, and automated PR reviews work under the hood."
                items={cortexFaqs}
                contact={null}
              />
            </SectionReveal>
          </div>
        </div>

        <SectionDivider />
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
