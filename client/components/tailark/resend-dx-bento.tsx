'use client'

import React from 'react'
import Link from 'next/link'
import { motion, AnimatePresence } from 'motion/react'
import {
    FlaskConical,
    Webhook,
    AlertCircle,
    AlertTriangle,
    CheckCircle2,
    Clock,
    Play,
} from 'lucide-react'

const INITIAL_LOGS = [
    { id: '1', text: 'EDGE 200: { "symbol": "calculateBlastRadius", "site": "review.service.ts:214" }' },
    { id: '2', text: 'EDGE 200: { "symbol": "calculateBlastRadius", "site": "dependencies.controller.ts:180" }' },
    { id: '3', text: 'EDGE 200: { "symbol": "parseDiffHunks", "site": "review.service.ts:96" }' },
    { id: '4', text: 'RULE 200: { "source": "main:.cortexrc.json", "status": "trusted" }' },
]

const SAMPLE_MODES = [
    { label: 'base → head · PR #41', badge: 'Verified', symbol: 'calculateBlastRadius', site: 'review.service.ts:214' },
    { label: 'base → head · PR #39', badge: 'Rule hit', symbol: 'repoController', site: 'repos.controller.ts:84' },
    { label: 'push · main@304c410', badge: 'Synced', symbol: 'SymbolEdge', site: 'blastRadius.service.ts:42' },
]

const WEBHOOK_STREAM = [
    {
        id: 'w1',
        status: 'Warned',
        icon: 'warn',
        time: 'Dec 25 20:07:21',
        target: 'calculateBlastRadius',
        meta: '4 callers',
        extra: '0 tests touched',
        source: 'ts-morph',
        pillTone: 'bg-[#ffc53d]/15 text-[#ffc53d] border-[#ffc53d]/25',
        iconTone: 'border-[#ffc53d]/40 text-[#ffc53d] bg-[#ffc53d]/10',
    },
    {
        id: 'w2',
        status: 'Blocked',
        icon: 'alert',
        time: 'Dec 25 20:07:17',
        target: 'controllers/repos.ts',
        meta: 'layer rule',
        extra: 'imports prisma',
        source: 'base-branch',
        pillTone: 'bg-[#ff2047]/15 text-[#ff2047] border-[#ff2047]/25',
        iconTone: 'border-[#ff2047]/40 text-[#ff2047] bg-[#ff2047]/10',
    },
    {
        id: 'w3',
        status: 'Verified',
        icon: 'ok',
        time: 'Dec 25 20:06:54',
        target: 'parseDiffHunks',
        meta: '0 breaking',
        extra: 'tests updated',
        source: 'pg-boss',
        pillTone: 'bg-[#46fea5]/12 text-[#46fea5] border-[#46fea5]/25',
        iconTone: 'border-[#46fea5]/40 text-[#46fea5] bg-[#46fea5]/10',
    },
]

export default function ResendDxBento() {
    const [modeIdx, setModeIdx] = React.useState(0)
    const [logs, setLogs] = React.useState(INITIAL_LOGS)
    const [activeEventIdx, setActiveEventIdx] = React.useState(0)

    const currentMode = SAMPLE_MODES[modeIdx]

    const triggerCheck = () => {
        const next = SAMPLE_MODES[(modeIdx + 1) % SAMPLE_MODES.length]
        setModeIdx((i) => (i + 1) % SAMPLE_MODES.length)
        const id = `${Date.now()}`
        setLogs((prev) => [
            { id, text: `EDGE 200: { "symbol": "${next.symbol}", "site": "${next.site}" }` },
            ...prev.slice(0, 4),
        ])
    }

    // Subtle live stream rotation matching Resend's webhook timeline
    React.useEffect(() => {
        const media = window.matchMedia('(prefers-reduced-motion: reduce)')
        if (media.matches) return
        const id = window.setInterval(() => {
            setActiveEventIdx((i) => (i + 1) % WEBHOOK_STREAM.length)
        }, 4200)
        return () => window.clearInterval(id)
    }, [])

    const orderedEvents = [
        WEBHOOK_STREAM[activeEventIdx],
        WEBHOOK_STREAM[(activeEventIdx + 1) % WEBHOOK_STREAM.length],
        WEBHOOK_STREAM[(activeEventIdx + 2) % WEBHOOK_STREAM.length],
    ]

    return (
        <section id="features" className="bg-black py-28 sm:py-36 px-6">
            <div className="mx-auto max-w-6xl">
                <div className="max-w-2xl text-left">
                    <h2 className="font-sans text-4xl sm:text-[3.5rem] font-normal tracking-[-0.03em] leading-[1.15] text-[#f0f0f0]">
                        First-class
                        <br />
                        developer experience
                    </h2>
                    <p className="mt-5 text-[16px] leading-[1.6] text-[#a1a4a5]">
                        Built for engineers who are tired of noisy AST guesswork.
                        <br className="hidden sm:block" />
                        Real caller evidence, straight from the PR&apos;s own commits — one that{' '}
                        <em className="italic text-[#f0f0f0]">just works</em>.
                    </p>
                </div>

                <div className="mt-14 grid grid-cols-1 gap-8 md:grid-cols-2">
                    {/* Card 1: Borderless bottom-fading Resend surface — Base & head analysis */}
                    <div className="group flex flex-col">
                        <div className="relative h-[290px] overflow-hidden rounded-t-[20px] border-t border-x border-white/[0.08] bg-[radial-gradient(ellipse_80%_60%_at_50%_0%,rgba(255,255,255,0.055),transparent_70%)] pt-12 px-6">
                            {/* Floating interactive control pill (matching Resend Send bar) */}
                            <div className="relative z-10 mx-auto flex w-full max-w-[390px] items-center justify-between gap-2 rounded-xl border border-white/[0.12] bg-[#0a0b0d]/90 px-2.5 py-2 shadow-[0_18px_50px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.08)] backdrop-blur-md">
                                <div className="flex min-w-0 items-center gap-2">
                                    <span className="shrink-0 rounded-md border border-[#46fea5]/30 bg-[#46fea5]/12 px-2 py-0.5 text-[11px] font-medium text-[#46fea5]">
                                        {currentMode.badge}
                                    </span>
                                    <span className="truncate font-mono text-[12px] text-[#e5e7eb]">
                                        {currentMode.label}
                                    </span>
                                </div>
                                <button
                                    type="button"
                                    onClick={triggerCheck}
                                    className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-white/[0.12] bg-white/[0.04] px-2.5 py-1 text-[11px] font-medium text-[#f0f0f0] transition-all duration-150 hover:bg-white/[0.12] active:scale-[0.96] cursor-pointer"
                                >
                                    <Play className="size-3" />
                                    <span>Run</span>
                                </button>
                            </div>

                            {/* Live animated log stream */}
                            <div className="mt-6 space-y-2.5 font-mono text-[11.5px] leading-5">
                                <AnimatePresence initial={false} mode="popLayout">
                                    {logs.slice(0, 4).map((row, i) => (
                                        <motion.div
                                            key={row.id}
                                            layout
                                            initial={{ opacity: 0, y: -10 }}
                                            animate={{ opacity: 1 - i * 0.22, y: 0 }}
                                            exit={{ opacity: 0, y: 12 }}
                                            transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
                                            className="truncate text-[#d1d5db]"
                                        >
                                            {row.text}
                                        </motion.div>
                                    ))}
                                </AnimatePresence>
                            </div>

                            {/* Smooth pitch-black bottom dissolve mask */}
                            <div
                                aria-hidden
                                className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black via-black/80 to-transparent"
                            />
                        </div>

                        <div className="pt-2 px-1">
                            <FlaskConical className="size-5 text-[#a1a4a5]" strokeWidth={1.6} />
                            <h3 className="mt-4 text-[17px] font-medium text-[#f0f0f0]">Base &amp; head analysis</h3>
                            <p className="mt-2 max-w-sm text-[13.5px] leading-relaxed text-[#a1a4a5]">
                                Match PR diff hunks against the actual base and head commits instead of a stale
                                default-branch index. Every caller links to an exact file and line.
                            </p>
                            <Link
                                href="/dashboard"
                                className="mt-4 inline-block text-[13px] font-medium text-[#f0f0f0] transition-opacity hover:opacity-75"
                            >
                                Learn more
                            </Link>
                        </div>
                    </div>

                    {/* Card 2: Vertical timeline rail with smooth animated webhook stream */}
                    <div className="group flex flex-col">
                        <div className="relative h-[290px] overflow-hidden rounded-t-[20px] border-t border-x border-white/[0.08] bg-[radial-gradient(ellipse_80%_60%_at_50%_0%,rgba(255,255,255,0.055),transparent_70%)] pt-8 px-6">
                            {/* Vertical timeline rail */}
                            <div
                                aria-hidden
                                className="pointer-events-none absolute left-[38px] top-12 bottom-0 w-px bg-gradient-to-b from-white/[0.14] via-white/[0.08] to-transparent"
                            />

                            <div className="relative space-y-6">
                                <AnimatePresence initial={false} mode="popLayout">
                                    {orderedEvents.slice(0, 2).map((ev, i) => (
                                        <motion.div
                                            key={ev.id}
                                            layout
                                            initial={{ opacity: 0, y: -16 }}
                                            animate={{ opacity: i === 0 ? 1 : 0.72, y: 0 }}
                                            exit={{ opacity: 0, y: 18 }}
                                            transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
                                            className="flex items-start gap-4"
                                        >
                                            <span
                                                className={`relative z-10 mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg border ${ev.iconTone}`}
                                            >
                                                {ev.icon === 'warn' && <AlertCircle className="size-3.5" />}
                                                {ev.icon === 'alert' && <AlertTriangle className="size-3.5" />}
                                                {ev.icon === 'ok' && <CheckCircle2 className="size-3.5" />}
                                            </span>

                                            <div className="min-w-0 flex-1 space-y-2.5 text-[12px]">
                                                <div className="flex flex-wrap items-center gap-3">
                                                    <span className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${ev.pillTone}`}>
                                                        {ev.status}
                                                    </span>
                                                    <span className="inline-flex items-center gap-1 text-[11.5px] text-[#a1a4a5]">
                                                        <Clock className="size-3" />
                                                        {ev.time}
                                                    </span>
                                                </div>

                                                <div className="flex flex-wrap items-center gap-1.5 text-[#8d9299]">
                                                    <span>on</span>
                                                    <span className="rounded-md border border-white/[0.1] bg-[#0e0f12] px-2 py-0.5 font-mono text-[11px] text-[#e5e7eb]">
                                                        {ev.target}
                                                    </span>
                                                    <span>with</span>
                                                    <span className="rounded-md border border-white/[0.1] bg-[#0e0f12] px-2 py-0.5 text-[11px] text-[#e5e7eb]">
                                                        {ev.meta}
                                                    </span>
                                                </div>

                                                <div className="flex flex-wrap items-center gap-1.5 text-[#8d9299]">
                                                    <span>source</span>
                                                    <span className="rounded-md border border-white/[0.1] bg-[#0e0f12] px-2 py-0.5 font-mono text-[11px] text-[#e5e7eb]">
                                                        {ev.source}
                                                    </span>
                                                    <span>state</span>
                                                    <span className="rounded-md border border-white/[0.1] bg-[#0e0f12] px-2 py-0.5 text-[11px] text-[#e5e7eb]">
                                                        {ev.extra}
                                                    </span>
                                                </div>
                                            </div>
                                        </motion.div>
                                    ))}
                                </AnimatePresence>
                            </div>

                            {/* Smooth pitch-black bottom dissolve mask */}
                            <div
                                aria-hidden
                                className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black via-black/80 to-transparent"
                            />
                        </div>

                        <div className="pt-2 px-1">
                            <Webhook className="size-5 text-[#a1a4a5]" strokeWidth={1.6} />
                            <h3 className="mt-4 text-[17px] font-medium text-[#f0f0f0]">Idempotent PR webhooks</h3>
                            <p className="mt-2 max-w-sm text-[13.5px] leading-relaxed text-[#a1a4a5]">
                                Queued via <span className="font-mono text-[#d4d8dd]">pg-boss</span> with singleton deduplication.
                                Rules load strictly from the base branch so a PR can never delete the rule it breaks.
                            </p>
                            <Link
                                href="/dashboard"
                                className="mt-4 inline-block text-[13px] font-medium text-[#f0f0f0] transition-opacity hover:opacity-75"
                            >
                                Learn more
                            </Link>
                        </div>
                    </div>
                </div>
            </div>
        </section>
    )
}
