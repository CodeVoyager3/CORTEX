import { Database, GitBranch, GitPullRequest, Layers, Search, ShieldCheck } from 'lucide-react'
import { Button } from '@/components/tailark/ui/button'
import Link from 'next/link'

export default function IntegrationsSection() {
    return (
        <section id="integrations">
            <div className="mx-auto max-w-7xl px-6 py-16 md:py-20">
                <div className="grid gap-4 md:grid-cols-2 md:gap-6 lg:gap-12">
                    <div className="flex flex-col justify-between gap-12 pb-6 max-lg:order-last md:mt-6">
                        <div>
                            <h2 className="text-balance text-4xl font-medium tracking-tight lg:text-5xl">Built on a battle-tested graph &amp; queue stack</h2>
                            <p className="text-muted-foreground mb-6 mt-4 text-balance text-lg">
                                CORTEX combines deterministic AST parsing, relational call edges, semantic vector search, and asynchronous workers.
                            </p>
                            <Button
                                variant="outline"
                                asChild
                            >
                                <Link href="/dashboard">Open Dashboard</Link>
                            </Button>
                        </div>

                        <p className="text-muted-foreground max-w-sm text-balance text-lg">
                            Indexes <span className="text-foreground font-medium">TypeScript, JavaScript, Python, and C++</span> repositories from GitHub.
                        </p>
                    </div>

                    <div className="mask-radial-at-top-left mask-radial-from-65% mask-radial-[100%_80%] -mx-6 px-6 sm:mx-auto sm:max-w-md md:-mx-6 md:ml-auto md:mr-0">
                        <div className="bg-card rounded-2xl border p-3 shadow-lg md:pb-12">
                            <div className="grid grid-cols-2 gap-2">
                                <Integration
                                    icon={<GitBranch className="size-5 text-orange-600 dark:text-orange-400" />}
                                    name="Tree-sitter AST"
                                    description="Parses functions, methods, classes, and arrow functions into symbol chunks."
                                />
                                <Integration
                                    icon={<Database className="size-5 text-orange-600 dark:text-orange-400" />}
                                    name="PostgreSQL + Prisma"
                                    description="Stores repository files, symbol nodes, and incoming/outgoing call edges."
                                />
                                <Integration
                                    icon={<Search className="size-5 text-orange-600 dark:text-orange-400" />}
                                    name="Pinecone"
                                    description="Semantic vector embeddings for natural-language GraphRAG code search."
                                />
                                <Integration
                                    icon={<Layers className="size-5 text-orange-600 dark:text-orange-400" />}
                                    name="BullMQ + Redis"
                                    description="Rate-limited, retryable background queues for repo indexing &amp; PR jobs."
                                />
                                <Integration
                                    icon={<GitPullRequest className="size-5 text-orange-600 dark:text-orange-400" />}
                                    name="GitHub App"
                                    description="Signed webhook ingestion and in-place pull request blast-radius comments."
                                />
                                <Integration
                                    icon={<ShieldCheck className="size-5 text-orange-600 dark:text-orange-400" />}
                                    name="Clerk Auth"
                                    description="JWT-authenticated API routes and protected workspace dashboards."
                                />
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </section>
    )
}

const Integration = ({ icon, name, description }: { icon: React.ReactNode; name: string; description: string }) => {
    return (
        <div className="hover:bg-foreground/5 cursor-pointer space-y-4 rounded-lg border p-4 transition-colors">
            <div className="flex size-fit items-center justify-center">{icon}</div>
            <div className="space-y-1">
                <h3 className="text-sm font-medium">{name}</h3>
                <p className="text-muted-foreground line-clamp-2 text-sm">{description}</p>
            </div>
        </div>
    )
}
