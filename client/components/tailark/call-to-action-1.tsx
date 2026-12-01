import { Button } from '@/components/tailark/ui/button'
import Link from 'next/link'

export default function CallToAction() {
    return (
        <section className="py-16 md:py-20">
            <div className="mx-auto max-w-7xl px-6">
                <div className="mx-auto max-w-4xl text-center">
                    <h2 className="text-balance text-4xl font-semibold tracking-tight lg:text-5xl xl:text-6xl">Ship pull requests with full blast-radius visibility</h2>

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
                            <Link href="https://github.com/CodeVoyager3/CORTEX" target="_blank" rel="noreferrer">View on GitHub</Link>
                        </Button>
                    </div>
                </div>
            </div>
        </section>
    )
}
