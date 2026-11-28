"use client";

import { motion } from "motion/react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { CodeBlock } from "@/components/ui/code-block";
import { TracingBeam } from "@/components/ui/tracing-beam";
import {
  ArrowRightDuotone,
  CodeXmlDuotone,
  GitBranchDuotone,
  ServerCogDuotone,
} from "@/components/ui/rune-icons";

const astSampleCode = `// Persisted in PostgreSQL via Prisma
model CodeChunk {
  id           String   @id
  repositoryId String
  filePath     String
  symbolName   String
  nodeType     String   // function | class | method
  imports      String[] // resolved relative imports
  calledBy     String[] // outgoing call edges
}`;

const querySampleCode = `// GET /api/dependencies?symbol=getProjects
const matches = await prisma.codeChunk.findMany({
  where: { symbolName: "getProjects" },
  select: { filePath: true, imports: true, calledBy: true },
});
// -> ["dbConnect", "find", "sort", "lean", "map"]`;

export default function FeaturesSection() {
  return (
    <section
      id="features"
      className="bg-white dark:bg-neutral-950 w-full min-h-screen flex items-center py-20 lg:py-24"
    >
      <div className="mx-auto grid max-w-7xl items-start gap-12 px-6 md:px-10 lg:grid-cols-12">
        <div className="lg:col-span-6 space-y-6">
          <div className="inline-flex items-center gap-2 rounded-md border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 px-3 py-1 text-xs font-mono text-neutral-600 dark:text-neutral-300">
            <span className="bg-orange-500 h-1.5 w-1.5 rounded-full" />
            Hybrid GraphRAG Architecture
          </div>

          <h2 className="text-3xl sm:text-4xl lg:text-[42px] leading-[1.12] font-semibold tracking-tight text-neutral-950 dark:text-white">
            Structure-first retrieval, not blind text chunks.
          </h2>

          <p className="text-neutral-600 dark:text-neutral-400 text-base leading-relaxed max-w-lg">
            Standard RAG splits files by arbitrary token counts and loses module boundaries.
            CORTEX parses your AST with Tree-sitter, preserves symbol scopes, and links every
            call edge and relative import.
          </p>

          <Accordion type="single" collapsible className="flex flex-col gap-2 w-full">
            <AccordionItem
              value="item-1"
              className="bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-lg px-4"
            >
              <AccordionTrigger className="text-sm font-medium text-neutral-900 dark:text-neutral-100 hover:no-underline">
                What happens when you index a repository?
              </AccordionTrigger>
              <AccordionContent className="text-neutral-600 dark:text-neutral-400 pb-3 text-sm leading-relaxed">
                BullMQ workers fetch the repository tree, skip generated artifacts and build
                directories, extract functions/classes via Tree-sitter, batch-embed chunks into
                Pinecone, and persist call edges in PostgreSQL.
              </AccordionContent>
            </AccordionItem>

            <AccordionItem
              value="item-2"
              className="bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-lg px-4"
            >
              <AccordionTrigger className="text-sm font-medium text-neutral-900 dark:text-neutral-100 hover:no-underline">
                How does Dependency Explorer trace callers?
              </AccordionTrigger>
              <AccordionContent className="text-neutral-600 dark:text-neutral-400 pb-3 text-sm leading-relaxed">
                Every indexed <code className="font-mono text-xs text-orange-600 dark:text-orange-400">CodeChunk</code> stores
                outgoing <code className="font-mono text-xs text-orange-600 dark:text-orange-400">calledBy</code> symbols and
                resolved file imports—allowing deterministic graph traversal without LLM guessing.
              </AccordionContent>
            </AccordionItem>
          </Accordion>

          <div className="pt-1">
            <a
              href="/dashboard"
              className="inline-flex items-center gap-2 bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 hover:bg-neutral-800 dark:hover:bg-neutral-200 text-sm font-semibold px-5 py-2.5 rounded-lg transition-colors"
            >
              Open Workspace
              <ArrowRightDuotone className="w-4 h-4" />
            </a>
          </div>

          <div className="pt-2">
            <CodeBlock
              language="typescript"
              filename="schema.prisma"
              tabs={[
                { name: "CodeChunk Model", code: astSampleCode, language: "prisma" },
                { name: "Graph Lookup", code: querySampleCode, language: "typescript" },
              ]}
            />
          </div>
        </div>

        {/* Right: TracingBeam 3-stage ingestion pipeline */}
        <div className="lg:col-span-6 lg:pl-8">
          <TracingBeam className="px-4 sm:px-6">
            <div className="space-y-5 py-2">
              {[
                {
                  step: "01",
                  icon: CodeXmlDuotone,
                  title: "Tree-sitter AST Extraction",
                  detail:
                    "Splits source files by function, method, and class boundaries with exact startLine..endLine ranges, skipping lockfiles and compiled bundles.",
                  meta: "symbolName · nodeType · startLine..endLine",
                },
                {
                  step: "02",
                  icon: GitBranchDuotone,
                  title: "Call & Import Edge Resolution",
                  detail:
                    "Resolves relative import specifiers to indexed repository file paths and records outgoing function calls in PostgreSQL.",
                  meta: "imports[] · calledBy[] -> PostgreSQL",
                },
                {
                  step: "03",
                  icon: ServerCogDuotone,
                  title: "Global Batched Vector Embedding",
                  detail:
                    "Batches enriched AST chunks (96 per request) into Pinecone so hybrid retrieval combines semantic similarity with structural edges.",
                  meta: "Pinecone Index · Hybrid Retrieval",
                },
              ].map((item, idx) => {
                const Icon = item.icon;
                return (
                  <motion.div
                    key={item.step}
                    initial={{ opacity: 0, y: 14 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.25 }}
                    transition={{
                      duration: 0.4,
                      delay: idx * 0.08,
                      ease: [0.16, 1, 0.3, 1],
                    }}
                    className="p-5 rounded-xl bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 flex items-start gap-3.5"
                  >
                    <div className="w-8 h-8 rounded-md bg-orange-500/10 border border-orange-500/20 flex items-center justify-center shrink-0 mt-0.5">
                      <Icon className="w-4 h-4 text-orange-500" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                          {item.title}
                        </h3>
                        <span className="text-[11px] font-mono text-neutral-400">
                          {item.step}
                        </span>
                      </div>
                      <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-1.5 leading-relaxed">
                        {item.detail}
                      </p>
                      <code className="inline-block mt-2.5 text-[11px] font-mono text-neutral-500 dark:text-neutral-400 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 px-2 py-0.5 rounded">
                        {item.meta}
                      </code>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          </TracingBeam>
        </div>
      </div>
    </section>
  );
}
