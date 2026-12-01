import { Button } from '@/components/tailark/ui/button'
import Link from 'next/link'

const DEMO_REPOS = [
    { label: 'CodeVoyager3/CORTEX', desc: 'AST GraphRAG & PR Review Engine' },
    { label: 'expressjs/express', desc: 'Node.js Web Framework' },
    { label: 'trpc/trpc', desc: 'End-to-End Typesafe APIs' },
]

export default function CallToAction() {
    return (
        <section className="py-16 md:py-20">
            <div className="mx-auto max-w-7xl px-6">
                <div className="mx-auto max-w-4xl text-center">
                    <h2 className="text-balance text-4xl font-semibold tracking-tight lg:text-5xl xl:text-6xl">
                        Ship pull requests with full blast-radius visibility
                    </h2>

                    <div className="mt-8 flex flex-wrap justify-center gap-3">
                        <Button
                            asChild
                            size="lg"
                        >
                            <Link href="/dashboard">Index a Repository</Link>
                        </Button>

                        <Button
                            asChild
                            size="lg"
                            variant="outline"
                        >
                            <Link href="/sandbox">Try Live Sandbox (No Login)</Link>
                        </Button>
                    </div>

                    <div className="mt-10">
                        <p className="mb-3 font-mono text-xs uppercase tracking-wider text-muted-foreground">
                            Or jump straight into a pre-indexed sandbox repository
                        </p>
                        <div className="flex flex-wrap justify-center gap-2.5">
                            {DEMO_REPOS.map((repo) => (
                                <Link
                                    key={repo.label}
                                    href={`/sandbox?repo=${encodeURIComponent(repo.label)}`}
                                    className="rounded-xl border border-border/70 bg-card/60 px-4 py-2 text-left transition-colors hover:border-orange-500/50 hover:bg-orange-500/5"
                                >
                                    <div className="font-mono text-xs font-semibold text-foreground">{repo.label}</div>
                                    <div className="text-[11px] text-muted-foreground">{repo.desc}</div>
                                </Link>
                            ))}
                        </div>
                    </div>
                </div>
            </div>
        </section>
    )
}
