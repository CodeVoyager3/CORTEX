import { Database, GitBranch, GitPullRequest, Layers, ShieldCheck, FileCode2 } from 'lucide-react'
import { Button } from '@/components/tailark/ui/button'
import Link from 'next/link'

export default function IntegrationsSection() {
    return (
        <section id="integrations" className="py-20 md:py-28">
            <div className="mx-auto max-w-6xl px-6">
                <div className="grid gap-12 md:grid-cols-2 lg:gap-16 items-start">
                    <div className="space-y-5">
                        <p className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                            Architecture
                        </p>
                        <h2 className="font-editorial text-4xl sm:text-5xl lg:text-6xl leading-[1.02] tracking-[-0.025em] text-foreground">
                            Lean stack.
                            <br />
                            Zero wasted calls.
                        </h2>
                        <p className="text-muted-foreground max-w-md text-sm sm:text-base leading-relaxed">
                            The PR review path runs purely on PostgreSQL, <span className="font-mono text-foreground/85">ts-morph</span>, and Tree-sitter — no Pinecone lookup on pull requests, and the LLM summary is strictly optional.
                        </p>
                        <div className="pt-2">
                            <Button
                                variant="outline"
                                asChild
                                className="rounded-full border-border hover:bg-muted text-sm"
                            >
                                <Link href="/dashboard">Open Dashboard</Link>
                            </Button>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <Integration
                            icon={<FileCode2 className="size-4 text-[#70b8ff]" />}
                            name="ts-morph Projects"
                            description="Resolves @/ aliases and same-name collisions with one project per tsconfig.json."
                        />
                        <Integration
                            icon={<GitBranch className="size-4 text-[#46fea5]" />}
                            name="Tree-sitter AST"
                            description="Base/head diff hunk parsing for TS/JS plus basic indexing for Python &amp; C++."
                        />
                        <Integration
                            icon={<Database className="size-4 text-[#00a3ff]" />}
                            name="PostgreSQL + Prisma"
                            description="Stores SymbolEdge graphs, PRReview verdicts, risk scores, and blast-radius JSON."
                        />
                        <Integration
                            icon={<Layers className="size-4 text-[#46fea5]" />}
                            name="pg-boss Queues"
                            description="Postgres-backed SKIP LOCKED job queues with singleton dedup — no Redis required."
                        />
                        <Integration
                            icon={<GitPullRequest className="size-4 text-[#70b8ff]" />}
                            name="GitHub App"
                            description="HMAC-verified webhooks, base-branch .cortexrc.json loading, and in-place PR comments."
                        />
                        <Integration
                            icon={<ShieldCheck className="size-4 text-[#46fea5]" />}
                            name="Fail-Closed Auth"
                            description="Clerk JWT checks linked to GitHub account IDs isolate every user&apos;s repositories."
                        />
                    </div>
                </div>
            </div>
        </section>
    )
}

const Integration = ({ icon, name, description }: { icon: React.ReactNode; name: string; description: string }) => {
    return (
        <div className="resend-hairline-card rounded-xl p-5 space-y-2.5 transition-colors hover:border-foreground/20">
            <div className="flex size-8 items-center justify-center rounded-lg border border-border/80 bg-background">
                {icon}
            </div>
            <h3 className="text-sm font-medium text-foreground">{name}</h3>
            <p className="text-muted-foreground text-xs leading-relaxed">{description}</p>
        </div>
    )
}
