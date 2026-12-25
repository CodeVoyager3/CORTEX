'use client'

import { ArrowUp, CheckCircle2, FileCode2, GitBranch, GitCommitHorizontal, GitPullRequest, Layers, Plus, Search, ShieldCheck, Sparkles, Terminal, type LucideIcon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/tailark/ui/button'

const features = [
    { id: 'ast-indexing', label: 'ts-morph edges' },
    { id: 'pr-reviews', label: 'Base + head diffs' },
    { id: 'graph-chat', label: '.cortexrc rules' },
    { id: 'impacted-tests', label: 'Test guardrails' },
] as const

type FeatureId = (typeof features)[number]['id']

const featureHighlights: Record<FeatureId, { icon: LucideIcon; label: string }[]> = {
    'ast-indexing': [
        { icon: FileCode2, label: 'One ts-morph Project per tsconfig.json' },
        { icon: GitBranch, label: 'Exact (file, symbol, line) call edges for TS/JS' },
        { icon: Layers, label: 'Python & C++ supported in basic AST mode' },
    ],
    'pr-reviews': [
        { icon: GitPullRequest, label: 'Parses PR base and head source snapshots' },
        { icon: GitCommitHorizontal, label: 'Zero stale line-number mismatches' },
        { icon: CheckCircle2, label: 'In-place PR comment updates with risk score' },
    ],
    'graph-chat': [
        { icon: Search, label: 'Loads rules from the trusted base branch' },
        { icon: GitBranch, label: 'Blocks disallowed cross-layer imports' },
        { icon: Sparkles, label: 'PR cannot delete the rule it breaks' },
    ],
    'impacted-tests': [
        { icon: ShieldCheck, label: 'Flags high-impact changes with 0 test edits' },
        { icon: Terminal, label: 'Links affected callers straight to GitHub' },
        { icon: Layers, label: 'Queued via pg-boss with singleton dedup' },
    ],
}

function FeatureList({ items }: { items: { icon: LucideIcon; label: string }[] }) {
    return (
        <ul className="text-muted-foreground mt-8 divide-y *:flex *:items-center *:gap-3 *:py-3">
            {items.map(({ icon: Icon, label }) => (
                <li key={label}>
                    <Icon className="size-4 text-orange-600 dark:text-orange-400" />
                    {label}
                </li>
            ))}
        </ul>
    )
}

export default function FeaturesSection() {
    const [activeId, setActiveId] = useState<FeatureId>('ast-indexing')
    const sectionRefs = useRef<Partial<Record<FeatureId, HTMLDivElement | null>>>({})

    const scrollToFeature = (id: FeatureId) => {
        sectionRefs.current[id]?.scrollIntoView({ behavior: 'smooth', block: 'start' })
        setActiveId(id)
    }

    useEffect(() => {
        const sections = features.map((feature) => sectionRefs.current[feature.id]).filter((section): section is HTMLDivElement => section != null)

        const observer = new IntersectionObserver(
            (entries) => {
                const visible = entries.filter((entry) => entry.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)

                const nextId = visible[0]?.target.id as FeatureId | undefined
                if (nextId) setActiveId(nextId)
            },
            { rootMargin: '-25% 0px -55% 0px', threshold: [0.15, 0.35, 0.55, 0.75] }
        )

        sections.forEach((section) => observer.observe(section))

        return () => observer.disconnect()
    }, [])

    return (
        <section id="features" className="py-16 md:py-20">
            <div className="mx-auto max-w-7xl px-6">
                <h2 className="text-muted-foreground max-w-4xl text-balance font-editorial text-4xl sm:text-5xl lg:text-6xl leading-[1.03] tracking-[-0.02em]">
                    <span className="text-foreground">Built for high-signal PR reviews.</span> <br /> From verified symbol edges to merge guardrails.
                </h2>

                {/* Mobile & tablet horizontal feature jumper */}
                <div className="lg:hidden sticky top-16 z-10 -mx-6 mt-6 flex gap-2 overflow-x-auto border-b border-border/50 bg-background/85 px-6 py-3 backdrop-blur-md">
                    {features.map((feature) => (
                        <button
                            key={feature.id}
                            type="button"
                            onClick={() => scrollToFeature(feature.id)}
                            className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                                activeId === feature.id
                                    ? 'border-orange-500/40 bg-orange-500/15 text-orange-600 dark:text-orange-400'
                                    : 'border-border/60 bg-background/60 text-muted-foreground hover:text-foreground'
                            }`}
                        >
                            {feature.label}
                        </button>
                    ))}
                </div>

                <div className="mt-10 grid gap-6 md:mt-24 lg:mt-32 lg:grid-cols-[auto_1fr]">
                    <div className="sticky top-24 h-fit w-56 max-lg:hidden">
                        <div className="text-muted-foreground text-sm">Capabilities</div>
                        <div className="-ml-4 mt-4 flex flex-col *:justify-start">
                            {features.map((feature) => (
                                <Button
                                    key={feature.id}
                                    type="button"
                                    variant="ghost"
                                    data-state={activeId === feature.id ? 'active' : undefined}
                                    onClick={() => scrollToFeature(feature.id)}
                                    className="not-data-[state=active]:text-muted-foreground hover:bg-transparent">
                                    {feature.label}
                                </Button>
                            ))}
                        </div>
                    </div>
                    <div className="flex flex-col gap-16 md:gap-32">
                        <div
                            ref={(element) => {
                                sectionRefs.current['ast-indexing'] = element
                            }}
                            id="ast-indexing"
                            className="grid scroll-mt-32 gap-6 sm:grid-cols-2 md:grid-cols-5 lg:gap-12">
                            <div className="flex flex-col justify-between pb-4 md:col-span-2">
                                <div className="md:pr-6 lg:pr-0">
                                    <h3 className="text-muted-foreground mb-4 font-mono text-xs uppercase tracking-wider">ts-morph symbol edges</h3>
                                    <p className="text-muted-foreground text-balance text-lg font-medium">
                                        <span className="text-foreground">No bare-name collisions.</span> One in-memory <span className="font-mono">ts-morph</span> project per <span className="font-mono">tsconfig.json</span> traces real callers and <span className="font-mono">@/</span> aliases directly into PostgreSQL.
                                    </p>
                                </div>
                                <FeatureList items={featureHighlights['ast-indexing']} />
                            </div>
                            <div className="border-border/50 bg-foreground/2 relative flex min-h-[220px] rounded-3xl border p-4 sm:p-6 md:col-span-3">
                                <AstChunkIllustration />
                            </div>
                        </div>

                        <div
                            ref={(element) => {
                                sectionRefs.current['pr-reviews'] = element
                            }}
                            id="pr-reviews"
                            className="grid scroll-mt-32 gap-6 sm:grid-cols-2 md:grid-cols-5 lg:gap-12">
                            <div className="flex flex-col justify-between pb-4 md:col-span-2">
                                <div className="md:pr-6 lg:pr-0">
                                    <h3 className="text-muted-foreground mb-4 font-mono text-xs uppercase tracking-wider">Base + head analysis</h3>
                                    <p className="text-muted-foreground text-balance text-lg font-medium">
                                        <span className="text-foreground">Catch ripple effects accurately.</span> Pull requests are matched against their own base and head commits — updating one clean comment with exact <span className="font-mono">file:line</span> references.
                                    </p>
                                </div>
                                <FeatureList items={featureHighlights['pr-reviews']} />
                            </div>
                            <div className="border-border/50 bg-foreground/2 relative flex min-h-[220px] rounded-3xl border p-4 sm:p-6 md:col-span-3">
                                <PrReviewIllustration />
                            </div>
                        </div>

                        <div
                            ref={(element) => {
                                sectionRefs.current['graph-chat'] = element
                            }}
                            id="graph-chat"
                            className="grid scroll-mt-32 gap-6 sm:grid-cols-2 md:grid-cols-5 lg:gap-12">
                            <div className="flex flex-col justify-between pb-4 md:col-span-2">
                                <div className="md:pr-6 lg:pr-0">
                                    <h3 className="text-muted-foreground mb-4 font-mono text-xs uppercase tracking-wider">.cortexrc.json guardrails</h3>
                                    <p className="text-muted-foreground text-balance text-lg font-medium">
                                        <span className="text-foreground">Enforce boundaries automatically.</span> Architecture rules load from the trusted <span className="rounded bg-emerald-500/10 px-1.5 font-mono text-emerald-600 dark:text-emerald-400">base branch</span> so a PR can never delete the rule it breaks.
                                    </p>
                                </div>
                                <FeatureList items={featureHighlights['graph-chat']} />
                            </div>
                            <div className="border-border/50 bg-foreground/2 relative flex min-h-[220px] rounded-3xl border p-4 sm:p-6 md:col-span-3">
                                <AIInputIllustration />
                            </div>
                        </div>

                        <div
                            ref={(element) => {
                                sectionRefs.current['impacted-tests'] = element
                            }}
                            id="impacted-tests"
                            className="grid scroll-mt-32 gap-6 sm:grid-cols-2 md:grid-cols-5 lg:gap-12">
                            <div className="flex flex-col justify-between pb-4 md:col-span-2">
                                <div className="md:pr-6 lg:pr-0">
                                    <h3 className="text-muted-foreground mb-6 text-sm font-medium">Impacted tests</h3>
                                    <p className="text-muted-foreground text-balance text-lg font-medium">
                                        <span className="text-foreground">Know what to run.</span> CORTEX maps changed symbols and upstream callers to test files likely affected by the PR.
                                    </p>
                                </div>
                                <FeatureList items={featureHighlights['impacted-tests']} />
                            </div>
                            <div className="border-border/50 bg-foreground/2 relative flex min-h-[220px] rounded-3xl border p-4 sm:p-6 md:col-span-3">
                                <ImpactedTestsIllustration />
                            </div>
                        </div>
                    </div>
                </div>

                {/* Naive AI Review vs CORTEX AST Blast Radius Comparison */}
                <div className="mt-20 rounded-2xl border border-border/70 bg-card/60 p-6 md:p-8">
                    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
                        <div>
                            <p className="font-mono text-xs uppercase tracking-wider text-orange-600 dark:text-orange-400">
                                Why AST + GraphRAG
                            </p>
                            <h3 className="mt-1 text-2xl font-medium tracking-tight text-foreground">
                                Naive AI Diff Review vs. CORTEX AST Blast Radius
                            </h3>
                        </div>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                            <thead>
                                <tr className="border-b border-border/70 font-mono text-xs text-muted-foreground">
                                    <th className="pb-3 pr-4">Capability</th>
                                    <th className="pb-3 pr-4">Naive AI PR Bot</th>
                                    <th className="pb-3 text-orange-600 dark:text-orange-400">CORTEX v2.0</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-border/50">
                                <tr>
                                    <td className="py-3.5 pr-4 font-medium text-foreground">Internal Function Edits</td>
                                    <td className="py-3.5 pr-4 text-muted-foreground">Only sees the raw diff hunk</td>
                                    <td className="py-3.5 text-foreground">Intersects diff line spans against indexed Tree-sitter AST chunks</td>
                                </tr>
                                <tr>
                                    <td className="py-3.5 pr-4 font-medium text-foreground">Downstream Callers</td>
                                    <td className="py-3.5 pr-4 text-muted-foreground">Guesses callers from memory</td>
                                    <td className="py-3.5 text-foreground">3-hop recursive PostgreSQL CTE over GIN-indexed calls &amp; imports</td>
                                </tr>
                                <tr>
                                    <td className="py-3.5 pr-4 font-medium text-foreground">PR Output</td>
                                    <td className="py-3.5 pr-4 text-muted-foreground">Generic prose comment</td>
                                    <td className="py-3.5 text-foreground">0–100 Risk Score, Mermaid graph, impacted tests &amp; inline suggestions</td>
                                </tr>
                                <tr>
                                    <td className="py-3.5 pr-4 font-medium text-foreground">Architecture Rules</td>
                                    <td className="py-3.5 pr-4 text-muted-foreground">No deterministic boundary checks</td>
                                    <td className="py-3.5 text-foreground">Enforces <code>.cortexrc.json</code> import invariants before calling LLM</td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        </section>
    )
}

function AstChunkIllustration() {
    return (
        <div
            aria-hidden
            className="m-auto w-full max-w-sm rounded-2xl border border-border/70 bg-card p-5 font-mono text-xs shadow-xl shadow-black/20">
            <div className="mb-3 flex items-center justify-between border-b border-border/60 pb-2 text-muted-foreground">
                <span>Tree-sitter AST Chunk</span>
                <span className="text-orange-600 dark:text-orange-400">TypeScript</span>
            </div>
            <pre className="overflow-x-auto leading-relaxed text-foreground/90">
{`{
  symbolName: "analyzeBlastRadius",
  nodeType: "function",
  filePath: "services/blastRadius.js",
  imports: ["@/lib/prisma", "./graph"],
  outgoingCalls: ["findCallers", "mapTests"]
}`}
            </pre>
        </div>
    )
}

function PrReviewIllustration() {
    return (
        <div
            aria-hidden
            className="m-auto w-full max-w-sm space-y-3 rounded-2xl border border-border/70 bg-card p-5 shadow-xl shadow-black/20">
            <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-sm font-medium text-foreground">
                    <GitPullRequest className="size-4 text-orange-600 dark:text-orange-400" />
                    CORTEX PR Summary
                </span>
                <span className="rounded-full bg-orange-500/15 px-2.5 py-0.5 font-mono text-[11px] text-orange-600 dark:text-orange-300">
                    Updated in-place
                </span>
            </div>
            <div className="space-y-2 rounded-xl border border-border/60 bg-background/60 p-3 font-mono text-xs">
                <div className="text-muted-foreground">Changed: <span className="text-foreground">verifyWebhookSignature</span></div>
                <div className="text-muted-foreground">Direct callers: <span className="text-orange-600 dark:text-orange-300">2 files</span></div>
                <div className="text-muted-foreground">Transitive depth: <span className="text-foreground">4 symbols</span></div>
            </div>
        </div>
    )
}

function AIInputIllustration() {
    return (
        <div
            aria-hidden
            className="z-1 m-auto w-full max-w-sm">
            <div className="bg-card ring-foreground/15 h-fit rounded-3xl p-4 shadow-xl shadow-black/15 ring">
                <div className="text-muted-foreground p-2 pb-4 text-sm">
                    Which routes call <span className="font-mono text-orange-600 dark:text-orange-400">analyzeBlastRadius()</span>?
                </div>
                <div className="flex justify-between gap-3">
                    <div className="flex items-center gap-1">
                        <div className="hover:bg-muted flex size-7 cursor-pointer rounded-full *:m-auto *:size-4">
                            <Plus />
                        </div>
                        <span className="rounded-full border border-border/60 px-2.5 py-0.5 font-mono text-[11px] text-muted-foreground">
                            Graph + Vector
                        </span>
                    </div>

                    <div className="bg-foreground text-background flex size-7 cursor-pointer rounded-full *:m-auto *:size-4 hover:brightness-110">
                        <ArrowUp />
                    </div>
                </div>
            </div>
        </div>
    )
}

function ImpactedTestsIllustration() {
    return (
        <div
            aria-hidden
            className="m-auto w-full max-w-sm space-y-2.5 rounded-2xl border border-border/70 bg-card p-5 shadow-xl shadow-black/20">
            <div className="text-xs font-mono uppercase tracking-wider text-muted-foreground">
                Impacted Test Suites
            </div>
            <div className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 font-mono text-xs">
                <span className="text-emerald-700 dark:text-emerald-300">server/test/core.test.js</span>
                <span className="text-emerald-600 dark:text-emerald-400">Direct match</span>
            </div>
            <div className="flex items-center justify-between rounded-xl border border-border/60 bg-background/60 px-3.5 py-2.5 font-mono text-xs">
                <span className="text-foreground">webhook.integration.test.ts</span>
                <span className="text-muted-foreground">1-hop caller</span>
            </div>
        </div>
    )
}
