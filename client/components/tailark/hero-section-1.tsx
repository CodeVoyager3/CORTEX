'use client'

import React from 'react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { motion } from 'motion/react'
import { Check, ChevronRight, Copy } from 'lucide-react'
import { HeroHeader } from '@/components/tailark/hero-section-1-header'

const AGENT_PROMPT = `Review this pull request with CORTEX rules: check every changed exported symbol against its ts-morph callers, verify base-branch .cortexrc.json layer rules, and flag high-impact changes with 0 updated test files.`

// Dynamically load Three.js only on the client so SSR HTML and initial JS stay lightweight
const CortexMark3D = dynamic(() => import('@/components/tailark/cortex-mark-3d'), {
    ssr: false,
    loading: () => (
        <div
            aria-hidden="true"
            className="mx-auto flex aspect-square w-full max-w-[520px] items-center justify-center"
        >
            <div className="size-48 rotate-45 rounded-3xl border border-white/10 bg-[radial-gradient(circle_at_35%_30%,rgba(255,255,255,0.08),rgba(10,11,14,0.9)_70%)] shadow-[0_32px_80px_rgba(0,0,0,0.85)]" />
        </div>
    ),
})

export default function HeroSection() {
    const [copied, setCopied] = React.useState(false)

    const handleCopy = async () => {
        try {
            await navigator.clipboard.writeText(AGENT_PROMPT)
            setCopied(true)
            setTimeout(() => setCopied(false), 1800)
        } catch {
            // Clipboard unavailable
        }
    }

    return (
        <>
            <HeroHeader />
            <main className="relative overflow-hidden bg-black text-[#f0f0f0]">
                {/* Diagonal volumetric light beams matching Resend hero */}
                <div
                    aria-hidden
                    className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_55%_45%_at_72%_32%,rgba(255,255,255,0.065),transparent_70%)]"
                />
                <div
                    aria-hidden
                    className="pointer-events-none absolute -bottom-24 left-1/2 h-[320px] w-[140%] -translate-x-1/2 rotate-[-10deg] bg-[linear-gradient(180deg,transparent_0%,rgba(255,255,255,0.035)_48%,transparent_54%)]"
                />

                <section className="relative z-10 mx-auto grid min-h-[90dvh] w-full max-w-6xl grid-cols-1 items-center gap-12 px-6 pt-28 pb-20 lg:grid-cols-12 lg:gap-8">
                    {/* Left editorial column */}
                    <div className="lg:col-span-6 text-left">
                        <h1 className="animate-resend-hero font-editorial text-[3.5rem] leading-[0.96] font-normal tracking-[-0.015em] bg-gradient-to-b from-white via-[#f0f2f5] to-[#9fa3a8] bg-clip-text text-transparent sm:text-[4.8rem] lg:text-[5.5rem] lg:whitespace-nowrap">
                            Impact guard
                            <br />
                            for developers
                        </h1>

                        <p
                            className="animate-resend-hero mt-6 max-w-md text-[15.5px] leading-relaxed text-[#a1a4a5]"
                            style={{ animationDelay: '80ms' }}
                        >
                            The best way to catch breaking pull requests before merge.
                            Verified <span className="font-mono text-[#f0f0f0]/90">ts-morph</span> symbol edges,
                            base/head diffs, and trusted repository rules.
                        </p>

                        <div
                            className="animate-resend-hero mt-8 flex flex-wrap items-center gap-3"
                            style={{ animationDelay: '150ms' }}
                        >
                            <Link
                                href="/dashboard"
                                className="inline-flex h-10 items-center justify-center rounded-xl border border-white/15 bg-[linear-gradient(180deg,rgba(255,255,255,0.12)_0%,rgba(255,255,255,0.04)_100%)] px-5 text-sm font-medium text-[#f0f0f0] shadow-[inset_0_1px_0_rgba(255,255,255,0.22)] transition-all duration-200 hover:bg-white hover:text-black hover:shadow-[0_0_28px_rgba(255,255,255,0.22)] active:scale-[0.98]"
                            >
                                Get started
                            </Link>

                            <button
                                type="button"
                                onClick={handleCopy}
                                className="inline-flex h-10 items-center gap-2 rounded-xl px-4 text-sm text-[#a1a4a5] transition-all duration-150 hover:text-[#f0f0f0] active:scale-[0.97] cursor-pointer"
                            >
                                {copied ? (
                                    <>
                                        <Check className="size-3.5 text-[#46fea5]" />
                                        <span className="text-[#46fea5]">Copied prompt</span>
                                    </>
                                ) : (
                                    <>
                                        <Copy className="size-3.5" />
                                        <span>Copy agent prompt</span>
                                    </>
                                )}
                            </button>
                        </div>

                        <div
                            className="animate-resend-hero mt-8 inline-flex items-center gap-2 text-xs text-[#a1a4a5]/80"
                            style={{ animationDelay: '210ms' }}
                        >
                            <Link href="#integrate" className="inline-flex items-center gap-1 hover:text-[#f0f0f0] transition-colors">
                                <span>See how it integrates</span>
                                <ChevronRight className="size-3.5" />
                            </Link>
                        </div>
                    </div>

                    {/* Right interactive Three.js obsidian cube (lazy-loaded with scale-in-fade) */}
                    <motion.div
                        className="lg:col-span-6"
                        initial={{ opacity: 0, scale: 0.92 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ duration: 0.95, ease: [0.22, 1, 0.36, 1] }}
                    >
                        <CortexMark3D />
                    </motion.div>
                </section>
            </main>
        </>
    )
}
