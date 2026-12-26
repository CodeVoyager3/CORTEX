import Link from 'next/link'
import { ShieldCheck, TrendingUp } from 'lucide-react'

export default function ResendAnalyticsBento() {
    return (
        <section className="bg-black py-28 sm:py-36 px-6">
            <div className="mx-auto max-w-6xl">
                <div className="max-w-2xl text-left">
                    <h2 className="font-sans text-4xl sm:text-[3.5rem] font-normal tracking-[-0.03em] leading-[1.15] text-[#f0f0f0]">
                        Go beyond diff reviews
                    </h2>
                    <p className="mt-4 text-[16px] leading-[1.6] text-[#a1a4a5]">
                        Track trusted architecture rules and verified edge coverage on every repository.
                        <br className="hidden sm:block" />
                        Straightforward impact visibility designed to prevent silent regressions.
                    </p>
                </div>

                <div className="mt-14 grid grid-cols-1 gap-8 md:grid-cols-2">
                    {/* Left card: Glossy emerald Policy Rules card */}
                    <div className="flex flex-col">
                        <div className="relative h-[280px] overflow-hidden rounded-t-[20px] border-t border-x border-white/[0.08] bg-[radial-gradient(ellipse_80%_60%_at_50%_0%,rgba(70,254,165,0.06),transparent_70%)] p-8">
                            <div className="rounded-2xl border border-white/[0.08] bg-[#060807]/85 p-5 shadow-[0_24px_60px_rgba(0,0,0,0.8)]">
                                <div className="flex items-center gap-4">
                                    <div className="flex size-16 shrink-0 items-center justify-center rounded-2xl border border-[#46fea5]/30 bg-[radial-gradient(circle_at_35%_25%,rgba(70,254,165,0.28),rgba(8,18,12,0.95)_72%)] shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]">
                                        <ShieldCheck className="size-7 text-[#75ffb8]" strokeWidth={1.5} />
                                    </div>
                                    <div>
                                        <p className="text-xs text-[#a1a4a5]">Policy file</p>
                                        <p className="text-xl font-medium text-[#f0f0f0]">.cortexrc.json</p>
                                    </div>
                                </div>

                                <div className="mt-7 grid grid-cols-3 gap-4 border-t border-white/[0.07] pt-5 text-xs">
                                    <div>
                                        <p className="text-[10px] uppercase tracking-wider text-[#a1a4a5]/70">Layer rules</p>
                                        <p className="mt-1.5 text-base font-medium text-[#f0f0f0]">4 active</p>
                                    </div>
                                    <div>
                                        <p className="text-[10px] uppercase tracking-wider text-[#a1a4a5]/70">Source</p>
                                        <p className="mt-1.5 font-mono text-sm text-[#46fea5]">main</p>
                                    </div>
                                    <div>
                                        <p className="text-[10px] uppercase tracking-wider text-[#a1a4a5]/70">Severity</p>
                                        <p className="mt-1.5 text-base font-medium text-[#f0f0f0]">High / Med</p>
                                    </div>
                                </div>
                            </div>

                            <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black via-black/75 to-transparent" />
                        </div>

                        <div className="pt-2 px-1">
                            <ShieldCheck className="size-5 text-[#a1a4a5]" strokeWidth={1.6} />
                            <h3 className="mt-4 text-[17px] font-medium text-[#f0f0f0]">Trusted policy enforcement</h3>
                            <p className="mt-2 max-w-sm text-[13.5px] leading-relaxed text-[#a1a4a5]">
                                Load layer rules strictly from the base branch so pull requests can never bypass or delete the rule they violate.
                            </p>
                            <Link href="/dashboard" className="mt-4 inline-block text-[13px] font-medium text-[#f0f0f0] hover:opacity-75 transition-opacity">
                                Learn more
                            </Link>
                        </div>
                    </div>

                    {/* Right card: Volumetric emerald glow analytics card matching Resend Broadcast analytics */}
                    <div className="flex flex-col">
                        <div className="relative h-[280px] overflow-hidden rounded-t-[20px] border-t border-x border-white/[0.08] bg-[radial-gradient(ellipse_70%_55%_at_55%_10%,rgba(16,185,129,0.16),transparent_70%)] p-8">
                            <div className="flex gap-4">
                                <div className="relative w-full max-w-[300px] overflow-hidden rounded-2xl border border-white/[0.09] bg-[#060908] p-5 shadow-[0_24px_60px_rgba(0,0,0,0.85)]">
                                    {/* Iconic volumetric green spotlight */}
                                    <div
                                        aria-hidden
                                        className="pointer-events-none absolute -right-6 -top-10 h-44 w-44 rounded-full bg-[radial-gradient(circle,rgba(52,211,153,0.42)_0%,rgba(16,185,129,0.14)_45%,transparent_72%)] blur-xl"
                                    />
                                    <p className="relative text-[10px] uppercase tracking-wider text-[#a1a4a5]">Verified edges (example)</p>
                                    <p className="relative mt-2 text-4xl font-normal tracking-tight text-[#f0f0f0]">100%</p>

                                    <div className="relative mt-6 space-y-2.5 text-xs">
                                        <div className="flex items-center justify-between">
                                            <span className="inline-flex items-center gap-2 text-[#d4d8dd]">
                                                <span className="size-1.5 rounded-full bg-[#46fea5]" />
                                                ts-morph resolved
                                            </span>
                                            <span className="font-mono text-[#a1a4a5]">237</span>
                                        </div>
                                        <div className="flex items-center justify-between">
                                            <span className="inline-flex items-center gap-2 text-[#a1a4a5]">
                                                <span className="size-1.5 rounded-full bg-[#ff2047]" />
                                                Bare-name fallback
                                            </span>
                                            <span className="font-mono text-[#a1a4a5]">0</span>
                                        </div>
                                    </div>
                                </div>

                                {/* Fading peek card matching Resend Engagement card */}
                                <div className="hidden sm:block w-44 shrink-0 rounded-2xl border border-white/[0.06] bg-[#060709]/60 p-5 opacity-45">
                                    <p className="text-[10px] uppercase tracking-wider text-[#a1a4a5]">Coverage (example)</p>
                                    <p className="mt-2 text-4xl font-normal tracking-tight text-[#f0f0f0]">64</p>
                                    <div className="mt-6 space-y-2.5 text-xs text-[#a1a4a5]">
                                        <div className="flex items-center gap-2">
                                            <span className="size-1.5 rounded-full bg-[#70b8ff]" />
                                            Risk score
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <span className="size-1.5 rounded-full bg-[#c4b5fd]" />
                                            3-hop trace
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black via-black/75 to-transparent" />
                        </div>

                        <div className="pt-2 px-1">
                            <TrendingUp className="size-5 text-[#a1a4a5]" strokeWidth={1.6} />
                            <h3 className="mt-4 text-[17px] font-medium text-[#f0f0f0]">Deterministic edge quality</h3>
                            <p className="mt-2 max-w-sm text-[13.5px] leading-relaxed text-[#a1a4a5]">
                                Once TypeScript and JavaScript symbol edges are indexed per tsconfig, Cortex drops bare-name fallback completely.
                            </p>
                            <Link href="/dashboard" className="mt-4 inline-block text-[13px] font-medium text-[#f0f0f0] hover:opacity-75 transition-opacity">
                                Learn more
                            </Link>
                        </div>
                    </div>
                </div>
            </div>
        </section>
    )
}
