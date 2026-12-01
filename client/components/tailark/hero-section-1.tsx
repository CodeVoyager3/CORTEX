import React from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { ArrowRight, ChevronRight } from 'lucide-react'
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
    'pg-boss',
]

export default function HeroSection() {
    return (
        <>
            <HeroHeader />
            <main className="overflow-hidden">
                <section className="relative flex min-h-dvh flex-col justify-center overflow-hidden pt-20 pb-6 md:pt-24 md:pb-8">
                    <div aria-hidden className="pointer-events-none absolute inset-0 z-0">
                        <Image
                            src="/background.jpg"
                            alt=""
                            fill
                            priority
                            className="object-cover object-center opacity-35 dark:opacity-45"
                        />
                        <div className="absolute inset-0 bg-gradient-to-b from-background/75 via-background/50 to-background" />
                        <div
                            className="absolute inset-0"
                            style={{
                                background:
                                    'radial-gradient(ellipse 65% 48% at 50% 34%, color-mix(in oklab, var(--background) 84%, transparent) 0%, transparent 100%)',
                            }}
                        />
                    </div>
                    <div className="relative z-10 mx-auto w-full max-w-7xl px-6">
                        <div className="text-center sm:mx-auto">
                            <Link
                                href="#features"
                                className="group mx-auto flex w-fit items-center gap-3 rounded-full border border-border/80 bg-background/80 p-1 pl-4 shadow-sm backdrop-blur-md transition-colors duration-300 hover:border-border hover:bg-background/95">
                                <span className="text-xs font-semibold text-orange-600 dark:text-orange-400 sm:text-sm">AST-Aware</span>
                                <span className="text-foreground/85 text-xs sm:text-sm">GraphRAG &amp; PR Blast-Radius Review</span>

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

                            <h1 className="mx-auto mt-5 max-w-4xl text-balance text-4xl font-medium tracking-tight drop-shadow-sm sm:text-5xl lg:text-6xl">
                                Ship safer changes with your AST call graph
                            </h1>
                            <p className="text-foreground/85 mx-auto mt-3 max-w-2xl text-balance text-sm font-normal drop-shadow-sm sm:text-base md:text-lg">
                                Trace symbol dependencies across TypeScript, JavaScript, Python, and C++. Query architecture in plain English and catch breaking PR blast radius before merge.
                            </p>

                            <div className="mt-5 flex flex-col items-center justify-center gap-2 sm:flex-row">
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
                                    variant="outline"
                                    className="bg-background/75 backdrop-blur-md hover:bg-background/95">
                                    <Link href="/sandbox">
                                        <span className="text-nowrap">Try Live Sandbox</span>
                                    </Link>
                                </Button>
                            </div>
                        </div>

                        <div className="relative mx-auto mt-6 w-full max-w-[min(100%,calc(45vh*1.756))] sm:mt-8">
                            <div className="bg-background ring-foreground/10 relative rounded-2xl p-1.5 shadow-2xl shadow-black/20 ring dark:shadow-black/60 sm:p-2">
                                <Image
                                    src="/dashboard-preview.png"
                                    alt="CORTEX dashboard in dark mode"
                                    width={1440}
                                    height={820}
                                    priority
                                    className="hidden h-auto w-full rounded-xl border border-border/60 object-contain dark:block"
                                />
                                <Image
                                    src="/dashboard-preview-light.png"
                                    alt="CORTEX dashboard in light mode"
                                    width={1440}
                                    height={820}
                                    priority
                                    className="block h-auto w-full rounded-xl border border-border/60 object-contain dark:hidden"
                                />
                            </div>
                        </div>
                    </div>
                </section>

                <section className="bg-background py-12 md:py-20">
                    <div className="group relative m-auto max-w-5xl px-6">
                        <div className="absolute inset-0 z-10 flex scale-95 items-center justify-center opacity-0 duration-500 group-hover:scale-100 group-hover:opacity-100">
                            <Link
                                href="#integrations"
                                className="block text-sm duration-150 hover:opacity-75">
                                <span>Explore the stack</span>

                                <ChevronRight className="ml-1 inline-block size-3" />
                            </Link>
                        </div>
                        <div className="group-hover:blur-xs mx-auto grid max-w-3xl grid-cols-2 gap-x-10 gap-y-8 transition-all duration-500 group-hover:opacity-50 sm:grid-cols-4 sm:gap-x-14 sm:gap-y-12">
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
