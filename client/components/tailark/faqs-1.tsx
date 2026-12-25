'use client'

import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/tailark/ui/accordion'
import Link from 'next/link'

export default function FAQs() {
    const faqItems = [
        {
            id: 'item-1',
            question: 'How does Cortex trace TypeScript and JavaScript calls accurately?',
            answer: 'Cortex creates one in-memory ts-morph Project per tsconfig.json discovered in your repository. It resolves @/ path aliases, unwraps imported symbols, and records exact (filePath, symbolName, line) edges in PostgreSQL SymbolEdge rows so same-name functions in different files do not collide.',
        },
        {
            id: 'item-2',
            question: 'How are Python and C++ repositories handled?',
            answer: 'Python and C++ files are parsed with Tree-sitter and explicitly labelled "basic" mode. Verified declaration-level symbol tracing currently covers TypeScript and JavaScript.',
        },
        {
            id: 'item-3',
            question: 'Why does .cortexrc.json load from the base branch?',
            answer: 'Reading architecture rules from the PR head branch would let a pull request delete or weaken the exact rule it violates. Cortex always loads .cortexrc.json from the PR base commit.',
        },
        {
            id: 'item-4',
            question: 'Does PR review depend on Pinecone or an LLM?',
            answer: 'No. Blast-radius traversal, .cortexrc.json rule checks, missing-test guardrails, and the 0–100 risk score run deterministically against PostgreSQL and the PR base/head source snapshots. The LLM summary is strictly optional.',
        },
        {
            id: 'item-5',
            question: 'How is repository access isolated between users?',
            answer: 'With Clerk enabled, API and review routes fail closed: signed-in users can only view, index, review, or delete their own repositories (including GitHub App installations matched to their linked GitHub account ID) or explicit public demo repos.',
        },
    ]

    return (
        <section id="faq" className="py-16 md:py-24">
            <div className="mx-auto max-w-7xl px-6">
                <div className="grid gap-12 md:grid-cols-2 md:gap-8">
                    <div>
                        <p className="font-mono text-xs uppercase tracking-wider text-muted-foreground mb-3">
                            FAQ
                        </p>
                        <h2 className="font-editorial text-4xl sm:text-5xl tracking-[-0.02em] leading-[1.05] text-foreground max-w-sm">
                            Frequently asked questions
                        </h2>
                    </div>

                    <div>
                        <Accordion type="single" collapsible className="w-full">
                            {faqItems.map((item) => (
                                <AccordionItem key={item.id} value={item.id} className="border-dashed">
                                    <AccordionTrigger className="cursor-pointer text-base hover:no-underline">
                                        {item.question}
                                    </AccordionTrigger>
                                    <AccordionContent>
                                        <p className="text-muted-foreground text-sm sm:text-base leading-relaxed">
                                            {item.answer}
                                        </p>
                                    </AccordionContent>
                                </AccordionItem>
                            ))}
                        </Accordion>

                        <p className="text-muted-foreground mt-6 text-sm">
                            Inspect the source or open an issue on the{' '}
                            <Link
                                href="https://github.com/CodeVoyager3/CORTEX"
                                target="_blank"
                                rel="noreferrer"
                                className="text-foreground font-medium underline underline-offset-4 hover:text-muted-foreground"
                            >
                                Cortex GitHub repository
                            </Link>
                            .
                        </p>
                    </div>
                </div>
            </div>
        </section>
    )
}
