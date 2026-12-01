import React from 'react'
import Link from 'next/link'
import { ArrowRight, ChevronRight, GitBranch, GitCommitHorizontal, GitPullRequest, ShieldCheck, Terminal } from 'lucide-react'
import { Button } from '@/components/tailark/ui/button'
import { HeroHeader } from '@/components/tailark/hero-section-1-header'

const stackItems = [
    'TypeScript',
    'JavaScript',
    'Python',
    'C++',
    'Tree-sitter',
    'PostgreSQL',
    'Pinecone',
    'BullMQ',
]

export default function HeroSection() {
    return (
        <>
            <HeroHeader />
            <main className="overflow-hidden">
                <section>
                    <div className="relative pt-24 md:pt-36">
                        <div className="mx-auto max-w-7xl">
                            <div className="px-6 text-center sm:mx-auto lg:mr-auto lg:mt-0">
                                <Link
                                    href="#features"
                                    className="group mx-auto flex w-fit items-center gap-3 rounded-full border border-border/60 bg-foreground/5 p-1 pl-4 transition-colors duration-300 hover:border-border">
                                    <span className="text-sm font-medium text-orange-400">AST-Aware</span>
                                    <span className="text-muted-foreground text-sm">GraphRAG &amp; PR Blast-Radius Review</span>

                                    <div className="size-6 overflow-hidden rounded-full duration-500">
                                        <div className="flex w-12 -translate-x-1/2 duration-500 ease-in-out group-hover:translate-x-0">
                                            <span className="flex size-6">
                                                <ArrowRight className="m-auto size-3" />
                                            </span>
                                            <span className="flex size-6">
                                                <ArrowRight className="m-auto size-3" />
                                            </span>
                                        </div>
                                    </div>
                                </Link>

                                <h1 className="mx-auto mt-8 max-w-4xl text-balance text-5xl font-medium tracking-tight md:text-6xl lg:mt-12 xl:text-7xl">
                                    Ship safer changes with your AST call graph
                                </h1>
                                <p className="text-muted-foreground mx-auto mt-4 max-w-2xl text-balance md:text-lg">
                                    Trace symbol dependencies across TypeScript, JavaScript, Python, and C++. Query architecture in plain English and catch breaking PR blast radius before merge.
                                </p>

                                <div className="mt-6 flex flex-col items-center justify-center gap-2 md:flex-row">
                                    <Button
                                        key={1}
                                        asChild>
                                        <Link href="/dashboard">
                                            <span className="text-nowrap">Index a Repository</span>
                                        </Link>
                                    </Button>

                                    <Button
                                        key={2}
                                        asChild
                                        variant="ghost">
                                        <Link href="#features">
                                            <span className="text-nowrap">See how it works</span>
                                        </Link>
                                    </Button>
                                </div>
                            </div>

                            <div className="relative mt-8 overflow-hidden p-6 max-sm:-mr-56 sm:mt-16">
                                <div className="rounded-4xl mask-t-from-25% mask-t-to-65% bg-linear-to-b absolute inset-0 border to-zinc-600"></div>
                                <div className="bg-background ring-foreground/6.5 before:mask-radial-at-top-left before:mask-radial-from-65% before:mask-radial-[100%_60%] before:ring-foreground before:border-foreground/10 relative rounded-2xl p-2 shadow-xl shadow-black/50 ring before:absolute before:-inset-px before:z-10 before:size-56 before:rounded-tl-2xl before:border-l before:border-t">
                                    <div className="bg-foreground/2 z-1 pointer-events-none absolute inset-0 rounded-2xl"></div>
                                    <div className="bg-background relative flex aspect-15/8 flex-col justify-between overflow-hidden rounded-2xl border border-border/60 p-5 md:p-8">
                                        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border/60 pb-4">
                                            <div className="flex items-center gap-2.5 text-xs font-mono text-muted-foreground">
                                                <span className="size-2.5 rounded-full bg-red-500/70" />
                                                <span className="size-2.5 rounded-full bg-amber-500/70" />
                                                <span className="size-2.5 rounded-full bg-emerald-500/70" />
                                                <Terminal className="ml-2 size-3.5 text-orange-400" />
                                                <span className="text-foreground font-medium">CodeVoyager3/CORTEX</span>
                                                <span className="text-muted-foreground/60">· PR #42 blast radius</span>
                                            </div>
                                            <div className="flex items-center gap-2 text-xs font-mono">
                                                <span className="rounded-md border border-orange-500/30 bg-orange-500/10 px-2.5 py-1 text-orange-300">
                                                    AST Call Graph
                                                </span>
                                                <span className="rounded-md border border-border/60 bg-foreground/5 px-2.5 py-1 text-muted-foreground">
                                                    4 Languages
                                                </span>
                                            </div>
                                        </div>

                                        <div className="my-auto grid gap-4 py-6 md:grid-cols-3 md:items-center">
                                            <div className="space-y-3">
                                                <div className="text-xs font-mono uppercase tracking-wider text-muted-foreground">
                                                    Incoming Callers
                                                </div>
                                                <div className="rounded-xl border border-border/70 bg-card/70 p-3.5">
                                                    <div className="flex items-center gap-2 text-sm font-medium text-foreground">
                                                        <GitPullRequest className="size-4 text-orange-400" />
                                                        handlePullRequestWebhook()
                                                    </div>
                                                    <div className="mt-1 font-mono text-xs text-muted-foreground">
                                                        server/routes/webhook.js
                                                    </div>
                                                </div>
                                                <div className="rounded-xl border border-border/70 bg-card/70 p-3.5">
                                                    <div className="flex items-center gap-2 text-sm font-medium text-foreground">
                                                        <GitCommitHorizontal className="size-4 text-orange-400" />
                                                        POST /api/chat/query
                                                    </div>
                                                    <div className="mt-1 font-mono text-xs text-muted-foreground">
                                                        server/routes/chat.js
                                                    </div>
                                                </div>
                                            </div>

                                            <div className="flex flex-col items-center justify-center">
                                                <div className="w-full rounded-2xl border border-orange-500/50 bg-orange-500/10 p-5 text-center shadow-lg shadow-orange-500/10">
                                                    <div className="inline-flex items-center gap-1.5 rounded-full bg-orange-500/20 px-2.5 py-0.5 font-mono text-[11px] font-medium text-orange-300">
                                                        <GitBranch className="size-3" />
                                                        Modified Symbol
                                                    </div>
                                                    <div className="mt-3 font-mono text-base font-semibold text-foreground">
                                                        analyzeBlastRadius()
                                                    </div>
                                                    <div className="mt-1 font-mono text-xs text-muted-foreground">
                                                        server/services/blastRadius.js
                                                    </div>
                                                    <div className="mt-4 flex items-center justify-center gap-3 border-t border-orange-500/20 pt-3 text-xs text-muted-foreground">
                                                        <span>2 callers</span>
                                                        <span>·</span>
                                                        <span>3 callees</span>
                                                    </div>
                                                </div>
                                            </div>

                                            <div className="space-y-3">
                                                <div className="text-xs font-mono uppercase tracking-wider text-muted-foreground">
                                                    Impacted Dependencies &amp; Tests
                                                </div>
                                                <div className="rounded-xl border border-border/70 bg-card/70 p-3.5">
                                                    <div className="font-mono text-sm font-medium text-foreground">
                                                        resolveImportPath()
                                                    </div>
                                                    <div className="mt-1 font-mono text-xs text-muted-foreground">
                                                        Supports relative &amp; @/ aliases
                                                    </div>
                                                </div>
                                                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3.5">
                                                    <div className="flex items-center gap-2 font-mono text-sm font-medium text-emerald-400">
                                                        <ShieldCheck className="size-4" />
                                                        server/test/core.test.js
                                                    </div>
                                                    <div className="mt-1 font-mono text-xs text-muted-foreground">
                                                        Recommended test target
                                                    </div>
                                                </div>
                                            </div>
                                        </div>

                                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-4 font-mono text-xs text-muted-foreground">
                                            <span>Tree-sitter AST · PostgreSQL Call Graph · Pinecone Vector Index</span>
                                            <span className="text-orange-400">In-place GitHub PR summary</span>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </section>

                <section className="bg-background pb-16 pt-6 md:pb-32">
                    <div className="group relative m-auto max-w-5xl px-6">
                        <div className="absolute inset-0 z-10 flex scale-95 items-center justify-center opacity-0 duration-500 group-hover:scale-100 group-hover:opacity-100">
                            <Link
                                href="#integrations"
                                className="block text-sm duration-150 hover:opacity-75">
                                <span>Explore the stack</span>

                                <ChevronRight className="ml-1 inline-block size-3" />
                            </Link>
                        </div>
                        <div className="group-hover:blur-xs mx-auto mt-12 grid max-w-3xl grid-cols-2 gap-x-10 gap-y-8 transition-all duration-500 group-hover:opacity-50 sm:grid-cols-4 sm:gap-x-14 sm:gap-y-12">
                            {stackItems.map((item) => (
                                <div key={item} className="flex items-center justify-center">
                                    <span className="font-mono text-sm font-semibold tracking-tight text-foreground/80">
                                        {item}
                                    </span>
                                </div>
                            ))}
                        </div>
                    </div>
                </section>
            </main>
        </>
    )
}
