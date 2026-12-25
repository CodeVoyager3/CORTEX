export default function StatsSection() {
    return (
        <section id="stats" className="py-20 md:py-28">
            <div className="mx-auto max-w-6xl px-6">
                <p className="max-w-3xl text-balance font-editorial text-4xl sm:text-5xl lg:text-6xl leading-[1.04] tracking-[-0.025em] text-muted-foreground">
                    <span className="text-foreground">Static analysis, not guesswork.</span> Verified call edges for pull requests that ship to production.
                </p>

                <div className="mt-16 grid gap-10 md:grid-cols-3 md:mt-20">
                    <div className="space-y-3 border-t border-border/80 pt-6">
                        <div className="font-editorial text-4xl tracking-[-0.02em] text-foreground">
                            ts-morph edges
                        </div>
                        <p className="text-sm text-muted-foreground leading-relaxed">
                            One in-memory project per <span className="font-mono text-foreground/85">tsconfig.json</span> traces TypeScript &amp; JavaScript calls to exact <span className="font-mono text-foreground/85">file:line</span> declarations. Python &amp; C++ stay labelled <span className="font-mono">basic</span>.
                        </p>
                    </div>
                    <div className="space-y-3 border-t border-border/80 pt-6">
                        <div className="font-editorial text-4xl tracking-[-0.02em] text-foreground">
                            Base + head diffs
                        </div>
                        <p className="text-sm text-muted-foreground leading-relaxed">
                            PR diffs are parsed against both the base and head commits so moved or deleted symbols are never matched against stale line numbers.
                        </p>
                    </div>
                    <div className="space-y-3 border-t border-border/80 pt-6">
                        <div className="font-editorial text-4xl tracking-[-0.02em] text-foreground">
                            Trusted rules
                        </div>
                        <p className="text-sm text-muted-foreground leading-relaxed">
                            <span className="font-mono text-foreground/85">.cortexrc.json</span> layer rules always load from the PR&apos;s base branch, preventing a pull request from deleting the rule it violates.
                        </p>
                    </div>
                </div>
            </div>
        </section>
    )
}
