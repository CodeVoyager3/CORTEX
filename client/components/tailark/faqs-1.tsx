'use client'

import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/tailark/ui/accordion'
import Link from 'next/link'

export default function FAQs() {
    const faqItems = [
        {
            id: 'item-1',
            question: 'Which programming languages does CORTEX parse?',
            answer: 'CORTEX uses Tree-sitter AST grammars to index TypeScript (including TSX), JavaScript, Python, and C++. Functions, classes, methods, and arrow functions are extracted into structured symbol chunks.',
        },
        {
            id: 'item-2',
            question: 'How does PR blast-radius analysis work?',
            answer: 'When a pull request is opened or updated, the GitHub webhook enqueues a BullMQ job. CORTEX inspects the diff, finds changed symbols, walks incoming callers and transitive dependents in PostgreSQL, and posts an in-place PR summary with impacted tests.',
        },
        {
            id: 'item-3',
            question: 'How does GraphRAG code chat differ from standard RAG?',
            answer: 'Standard vector search only retrieves textually similar snippets. CORTEX retrieves semantic matches from Pinecone and expands them using AST call-graph edges in PostgreSQL so answers include callers, callees, and cross-file dependencies.',
        },
        {
            id: 'item-4',
            question: 'Does CORTEX support path aliases like @/ in TypeScript?',
            answer: 'Yes. CORTEX resolves relative imports as well as tsconfig path aliases such as @/ so modern Next.js and monorepo imports stay connected in the dependency graph.',
        },
        {
            id: 'item-5',
            question: 'How is repository access secured?',
            answer: 'Dashboard routes and API endpoints are authenticated with Clerk JWTs, GitHub webhooks are verified using raw-body HMAC signatures, and background ingestion runs through rate-limited BullMQ queues.',
        },
    ]

    return (
        <section id="faq" className="py-16 md:py-24">
            <div className="mx-auto max-w-7xl px-6">
                <div className="grid gap-12 md:grid-cols-2 md:gap-6">
                    <h2 className="text-foreground max-w-sm text-balance text-4xl font-medium tracking-tight">Frequently Asked Questions</h2>

                    <div>
                        <Accordion
                            type="single"
                            collapsible
                            className="w-full"
                        >
                            {faqItems.map((item) => (
                                <AccordionItem
                                    key={item.id}
                                    value={item.id}
                                    className="border-dashed"
                                >
                                    <AccordionTrigger className="cursor-pointer text-base hover:no-underline">{item.question}</AccordionTrigger>
                                    <AccordionContent>
                                        <p className="text-muted-foreground text-base">{item.answer}</p>
                                    </AccordionContent>
                                </AccordionItem>
                            ))}
                        </Accordion>

                        <p className="text-muted-foreground mt-6">
                            Want to inspect the source or open an issue? Visit the{' '}
                            <Link
                                href="https://github.com/CodeVoyager3/CORTEX"
                                target="_blank"
                                rel="noreferrer"
                                className="text-primary font-medium hover:underline"
                            >
                                CORTEX GitHub repository
                            </Link>
                            .
                        </p>
                    </div>
                </div>
            </div>
        </section>
    )
}
