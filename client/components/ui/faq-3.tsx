"use client";

import { useState } from "react";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/motion/collapsible";

export interface FAQItem {
  question: string;
  answer: string;
}

const defaultFaqs: FAQItem[] = [
  {
    question: "What is CORTEX and how does it work?",
    answer:
      "CORTEX is a codebase intelligence platform combining Tree-sitter AST parsing, a PostgreSQL dependency graph, and Pinecone vector embeddings. It indexes your repositories asynchronously via BullMQ so you can query architecture in Copilot Chat, trace symbol dependencies visually, and run automated PR blast-radius reviews.",
  },
  {
    question: "How do I index a GitHub repository?",
    answer:
      "Open the Repositories tab in the dashboard and paste any GitHub repository URL or owner/name (for example, CodeVoyager3/portfolio). For private repositories or automated PR reviews on every pull request, install the CORTEX GitHub App directly from the onboarding banner.",
  },
  {
    question: "How does Dependency Explorer avoid LLM hallucinations?",
    answer:
      "Dependency Explorer does not ask an LLM to guess relationships. It queries the AST-populated CodeChunk table in PostgreSQL directly—resolving outgoing function calls (calledBy) and relative imports against files that exist in the indexed repository.",
  },
  {
    question: "What happens when a Pull Request is opened?",
    answer:
      "When the CORTEX GitHub App is installed, pull request webhooks enqueue a review job. The worker inspects changed files, computes downstream blast radius across the dependency graph, and posts structured findings with severity levels directly to the PR.",
  },
  {
    question: "How are build artifacts and large generated files handled?",
    answer:
      "During ingestion, CORTEX automatically excludes lockfiles, minified bundles, source maps, type declarations (.d.ts), and build directories (.next, dist, out, node_modules), and batches embeddings globally to keep indexing fast.",
  },
];

export default function FAQSection({
  heading = "Frequently asked questions",
  subheading = "How indexing, AST graph traversal, and automated PR reviews work under the hood.",
  items = defaultFaqs,
}: {
  heading?: string;
  subheading?: string;
  items?: FAQItem[];
}) {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <section
      id="faq"
      className="bg-white dark:bg-neutral-950 w-full py-24 px-6 md:px-10 border-b border-neutral-200 dark:border-neutral-800/80"
    >
      <div className="mx-auto max-w-3xl">
        <div className="mb-12 text-center space-y-3">
          <div className="inline-flex items-center gap-2 rounded-md border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 px-3 py-1 text-xs font-mono text-neutral-600 dark:text-neutral-300">
            <span className="bg-orange-500 h-1.5 w-1.5 rounded-full" />
            FAQ
          </div>
          <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight text-neutral-950 dark:text-white">
            {heading}
          </h2>
          <p className="text-neutral-600 dark:text-neutral-400 text-sm sm:text-base max-w-lg mx-auto">
            {subheading}
          </p>
        </div>

        <div className="divide-y divide-neutral-200 dark:divide-neutral-800 border border-neutral-200 dark:border-neutral-800 rounded-xl overflow-hidden bg-white dark:bg-neutral-900/40">
          {items.map((item, i) => {
            const num = String(i + 1).padStart(2, "0");
            const isOpen = openIndex === i;
            return (
              <Collapsible
                key={i}
                open={isOpen}
                onOpenChange={(next) => setOpenIndex(next ? i : null)}
                className={`transition-colors ${
                  isOpen
                    ? "bg-neutral-50 dark:bg-neutral-900/80 border-l-2 border-l-orange-500"
                    : "hover:bg-neutral-50/60 dark:hover:bg-neutral-900/40"
                }`}
              >
                <CollapsibleTrigger className="flex w-full items-center gap-4 px-5 py-4 sm:px-6 sm:py-5 text-left rounded-none hover:bg-transparent">
                  <span
                    className={`w-7 shrink-0 text-xs font-mono tabular-nums ${
                      isOpen
                        ? "text-orange-500 font-semibold"
                        : "text-neutral-400 dark:text-neutral-500"
                    }`}
                  >
                    {num}
                  </span>

                  <span className="flex-1 text-sm sm:text-base font-medium text-neutral-900 dark:text-neutral-100">
                    {item.question}
                  </span>

                  <span className="flex h-6 w-6 shrink-0 items-center justify-center text-neutral-400 dark:text-neutral-500">
                    <svg
                      className={`h-3.5 w-3.5 transition-transform duration-200 ${
                        isOpen ? "rotate-45 text-orange-500" : ""
                      }`}
                      fill="none"
                      viewBox="0 0 12 12"
                      stroke="currentColor"
                      strokeWidth={2}
                    >
                      <path strokeLinecap="round" d="M6 1v10M1 6h10" />
                    </svg>
                  </span>
                </CollapsibleTrigger>

                <CollapsibleContent>
                  <div className="px-5 pb-5 pl-16 sm:px-6 sm:pb-6 sm:pl-[4.25rem]">
                    <p className="text-sm leading-relaxed text-neutral-600 dark:text-neutral-400">
                      {item.answer}
                    </p>
                  </div>
                </CollapsibleContent>
              </Collapsible>
            );
          })}
        </div>
      </div>
    </section>
  );
}
