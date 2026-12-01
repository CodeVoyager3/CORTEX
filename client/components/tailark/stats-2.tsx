export default function StatsSection() {
    return (
        <section id="stats" className="py-16 md:py-20">
            <div className="mx-auto max-w-7xl px-6">
                <p className="text-muted-foreground max-w-4xl text-balance text-4xl font-medium tracking-tight lg:text-5xl">
                    <span className="text-foreground">AST-grounded codebase intelligence.</span> Built for real repositories, not toy demos.
                </p>

                <div className="mt-24 grid gap-12 md:grid-cols-3 xl:mt-32">
                    <div className="space-y-3 border-t pt-6">
                        <div className="text-5xl font-semibold tracking-tight">4 Languages</div>
                        <p className="text-muted-foreground">TypeScript, JavaScript, Python, and C++ parsed with Tree-sitter</p>
                    </div>
                    <div className="space-y-3 border-t pt-6">
                        <div className="text-5xl font-semibold tracking-tight">Graph + Vector</div>
                        <p className="text-muted-foreground">PostgreSQL call-graph edges paired with Pinecone semantic chunks</p>
                    </div>
                    <div className="space-y-3 border-t pt-6">
                        <div className="text-5xl font-semibold tracking-tight">In-Place PRs</div>
                        <p className="text-muted-foreground">Automated blast-radius reviews &amp; impacted test recommendations</p>
                    </div>
                </div>
            </div>
        </section>
    )
}
