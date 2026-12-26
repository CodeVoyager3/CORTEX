'use client'

import React from 'react'
import Link from 'next/link'
import { Check, ChevronRight, Copy, Terminal, ShieldAlert } from 'lucide-react'
import { CortexMark } from '@/components/brand/cortex-logo'

const ENDPOINT = 'https://cortex.app/api/webhook'

const reviews = [
    { pr: 'PR #41', name: 'calculateBlastRadius', detail: '4 callers · 0 tests', status: 'High', tone: 'bg-[#ff2047]/14 text-[#ff2047] border-[#ff2047]/25', tab: 'open' },
    { pr: 'PR #39', name: 'controllers/repos.ts', detail: 'Layer rule broken', status: 'Pending', tone: 'bg-[#ffc53d]/14 text-[#ffc53d] border-[#ffc53d]/25', tab: 'open' },
    { pr: 'PR #37', name: 'loadArchitectureRules', detail: 'Base branch loaded', status: 'Verified', tone: 'bg-[#46fea5]/12 text-[#46fea5] border-[#46fea5]/25', tab: 'resolved' },
]

export default function ResendControlSection() {
    const [copied, setCopied] = React.useState(false)
    const [tab, setTab] = React.useState<'all' | 'open' | 'resolved'>('all')

    const visible = tab === 'all' ? reviews : reviews.filter((r) => r.tab === tab)

    const handleCopy = async () => {
        try {
            await navigator.clipboard.writeText(ENDPOINT)
            setCopied(true)
            setTimeout(() => setCopied(false), 1600)
        } catch {
            // Clipboard unavailable
        }
    }

    return (
        <section id="engine" className="bg-black py-28 sm:py-36 px-6">
            <div className="mx-auto max-w-6xl text-center">
                <h2 className="font-sans text-4xl sm:text-[3.5rem] font-normal tracking-[-0.03em] leading-[1.12] text-[#f0f0f0]">
                    Full impact control
                    <br />
                    on every pull request
                </h2>
                <p className="mx-auto mt-5 max-w-lg text-[16px] leading-[1.6] text-[#a1a4a5]">
                    No Pinecone lookup on the PR path. Pure PostgreSQL symbol edges, base-branch rules, and persisted verdicts.
                </p>

                <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
                    <Link
                        href="/dashboard"
                        className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/[0.14] bg-[linear-gradient(180deg,rgba(255,255,255,0.09)_0%,rgba(255,255,255,0.03)_100%)] px-5 text-sm font-medium text-[#f0f0f0] shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] transition-all duration-200 hover:bg-white/90 hover:text-black"
                    >
                        <span>Open dashboard</span>
                        <ChevronRight className="size-4" />
                    </Link>

                    <button
                        type="button"
                        onClick={handleCopy}
                        className="inline-flex h-10 items-center gap-2.5 rounded-xl border border-white/[0.1] bg-[#060709] px-4 font-mono text-xs text-[#a1a4a5] transition-colors hover:border-white/[0.22] hover:text-[#f0f0f0] active:scale-[0.97] cursor-pointer"
                    >
                        <span>{ENDPOINT}</span>
                        {copied ? <Check className="size-3.5 text-[#46fea5]" /> : <Copy className="size-3.5" />}
                    </button>
                </div>

                {/* Dual window diagram matching Resend MCP split */}
                <div className="relative mx-auto mt-16 grid max-w-5xl grid-cols-1 items-stretch gap-6 lg:grid-cols-2 lg:gap-12">
                    {/* Horizontal hairline connector behind center mark */}
                    <div
                        aria-hidden
                        className="hidden lg:block absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 h-px w-20 bg-gradient-to-r from-white/[0.04] via-white/[0.2] to-white/[0.04]"
                    />
                    {/* Connecting center mark */}
                    <div
                        aria-hidden
                        className="hidden lg:flex absolute left-1/2 top-1/2 z-20 -translate-x-1/2 -translate-y-1/2 size-11 items-center justify-center rounded-xl border border-white/[0.14] bg-[#08090c] shadow-[0_0_40px_rgba(0,0,0,0.95),inset_0_1px_0_rgba(255,255,255,0.12)]"
                    >
                        <CortexMark className="size-5 text-[#a1a4a5]" />
                    </div>

                    {/* Left: Minimal bottom-fade agent / CLI window */}
                    <div className="relative flex min-h-[340px] flex-col justify-between overflow-hidden rounded-t-[20px] border-t border-x border-white/[0.09] bg-[radial-gradient(ellipse_80%_55%_at_50%_0%,rgba(255,255,255,0.045),transparent_72%)] p-6 text-left">
                        <div>
                            <div className="flex items-center gap-1.5 pb-6">
                                <span className="size-2 rounded-full bg-white/[0.14]" />
                                <span className="size-2 rounded-full bg-white/[0.14]" />
                                <span className="size-2 rounded-full bg-white/[0.14]" />
                            </div>

                            <div className="flex items-center gap-3 text-sm text-[#a1a4a5]">
                                <span className="flex size-8 items-center justify-center rounded-lg border border-white/[0.1] bg-white/[0.04] text-[#d4d8dd]">
                                    <Terminal className="size-4" />
                                </span>
                                <span className="font-mono text-xs text-[#a1a4a5]">review.worker.ts</span>
                            </div>

                            <div className="mt-6 space-y-3 font-mono text-[13px]">
                                <p className="text-[#f0f0f0]">
                                    <span className="text-[#a1a4a5]">$ </span>
                                    Why is PR #41 flagged high risk?
                                </p>
                                <p className="text-xs text-[#8d9299]">
                                    <span className="text-[#46fea5]">◎</span> trace-callers <span className="text-[#a1a4a5]/60">(ts-morph · strict)</span>
                                </p>
                                <p className="text-xs text-[#8d9299]">
                                    <span className="text-[#ffc53d]">◎</span> load-rules <span className="text-[#a1a4a5]/60">(main:.cortexrc.json)</span>
                                </p>
                            </div>
                        </div>

                        <div className="relative z-10 mt-8 flex items-center justify-between rounded-xl border border-white/[0.1] bg-[#0a0b0d]/90 px-4 py-3 font-mono text-xs text-[#a1a4a5]">
                            <span>
                                $ cortex guard --pr 41
                                <span className="ml-0.5 inline-block h-3.5 w-[2px] bg-[#f0f0f0] align-middle animate-pulse" />
                            </span>
                            <span className="text-[#d4d8dd]">↑</span>
                        </div>

                        <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black to-transparent" />
                    </div>

                    {/* Right: Glossy header + compact status table matching Resend Domain card */}
                    <div className="relative flex min-h-[340px] flex-col overflow-hidden rounded-t-[20px] border-t border-x border-white/[0.09] bg-[radial-gradient(ellipse_80%_55%_at_50%_0%,rgba(255,197,61,0.06),transparent_70%)] p-6 text-left">
                        <div className="flex items-center justify-between pb-5">
                            <div className="flex items-center gap-1.5">
                                <span className="size-2 rounded-full bg-white/[0.14]" />
                                <span className="size-2 rounded-full bg-white/[0.14]" />
                                <span className="size-2 rounded-full bg-white/[0.14]" />
                            </div>
                            <div className="flex items-center gap-0.5 rounded-lg border border-white/[0.08] bg-black/50 p-0.5 text-[10px]">
                                {(['all', 'open', 'resolved'] as const).map((key) => (
                                    <button
                                        key={key}
                                        type="button"
                                        onClick={() => setTab(key)}
                                        className={`rounded-md px-2 py-0.5 capitalize transition-colors cursor-pointer ${
                                            tab === key ? 'bg-white/[0.12] text-[#f0f0f0]' : 'text-[#a1a4a5] hover:text-[#f0f0f0]'
                                        }`}
                                    >
                                        {key}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Glossy amber/slate header matching Resend Domain badge */}
                        <div className="flex items-center gap-4">
                            <div className="flex size-14 shrink-0 items-center justify-center rounded-2xl border border-[#ffc53d]/30 bg-[radial-gradient(circle_at_35%_25%,rgba(255,197,61,0.3),rgba(20,16,8,0.95)_70%)] shadow-[0_12px_30px_rgba(0,0,0,0.7),inset_0_1px_0_rgba(255,255,255,0.2)]">
                                <ShieldAlert className="size-6 text-[#ffd873]" strokeWidth={1.6} />
                            </div>
                            <div className="min-w-0">
                                <p className="text-[11px] text-[#a1a4a5]">Example repository</p>
                                <p className="truncate text-lg font-medium text-[#f0f0f0]">example/web-platform</p>
                            </div>
                        </div>

                        <div className="mt-5 grid grid-cols-3 gap-3 border-b border-white/[0.07] pb-4 text-[11px]">
                            <div>
                                <p className="text-[9.5px] uppercase tracking-wider text-[#a1a4a5]/70">Risk</p>
                                <p className="mt-1 font-medium text-[#f0f0f0]">64 · Moderate</p>
                            </div>
                            <div>
                                <p className="text-[9.5px] uppercase tracking-wider text-[#a1a4a5]/70">Status</p>
                                <p className="mt-1 inline-flex rounded border border-[#ffc53d]/25 bg-[#ffc53d]/12 px-1.5 py-0.5 text-[10px] font-medium text-[#ffc53d]">
                                    Pending
                                </p>
                            </div>
                            <div>
                                <p className="text-[9.5px] uppercase tracking-wider text-[#a1a4a5]/70">Engine</p>
                                <p className="mt-1 font-mono text-[#d4d8dd]">ts-morph</p>
                            </div>
                        </div>

                        <div className="mt-3 divide-y divide-white/[0.06] font-mono text-[11px]">
                            {visible.map((row) => (
                                <div key={row.pr} className="grid grid-cols-[54px_1fr_auto] items-center gap-3 py-2.5">
                                    <span className="text-[#d4d8dd]">{row.pr}</span>
                                    <span className="truncate text-[#a1a4a5]">{row.name}</span>
                                    <span className={`inline-flex rounded border px-1.5 py-0.5 text-[10px] font-sans font-medium ${row.tone}`}>
                                        {row.status}
                                    </span>
                                </div>
                            ))}
                        </div>

                        <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black to-transparent" />
                    </div>
                </div>
            </div>
        </section>
    )
}
