'use client'

import React from 'react'
import { motion, AnimatePresence } from 'motion/react'
import { BarChart3, ShieldCheck, Lock, CheckCircle2, XCircle, AlertTriangle } from 'lucide-react'
import { CortexMark } from '@/components/brand/cortex-logo'

type ControlTabId = 'edges' | 'rules' | 'auth'

const tabs: Array<{
    id: ControlTabId
    label: string
    icon: React.ComponentType<{ className?: string }>
}> = [
    { id: 'edges', label: 'Strict symbol edges', icon: BarChart3 },
    { id: 'rules', label: 'Base-branch rules', icon: ShieldCheck },
    { id: 'auth', label: 'Fail-closed access', icon: Lock },
]

const edgeMetrics = [
    { label: 'Verified edges (example)', value: '237', accent: 'text-[#46fea5]' },
    { label: 'Bare-name fallbacks', value: '0', accent: 'text-[#f0f0f0]' },
    { label: 'tsconfig projects', value: '2', accent: 'text-[#70b8ff]' },
]

const edgeRows = [
    { symbol: 'calculateBlastRadius', target: 'review.service.ts:214', engine: 'ts-morph' },
    { symbol: 'calculateBlastRadius', target: 'dependencies.controller.ts:180', engine: 'ts-morph' },
    { symbol: 'parseDiffHunks', target: 'review.service.ts:96', engine: 'ts-morph' },
    { symbol: 'verifyRepoAccess', target: 'repos.controller.ts:44', engine: 'ts-morph' },
]

const rulesSnippet = `{
  "rules": [
    {
      "from": "app/api-service",
      "disallowImport": "worker-service",
      "severity": "high"
    },
    {
      "from": "services",
      "disallowImport": "controllers",
      "severity": "medium"
    }
  ]
}`

const ruleChecks = [
    {
        rule: 'app/api-service → worker-service',
        detail: 'Disallowed cross-service import matched from base branch',
        status: 'Blocked',
        tone: 'border-[#ff2047]/30 bg-[#ff2047]/12 text-[#ff2047]',
        icon: XCircle,
    },
    {
        rule: 'services → controllers',
        detail: 'No reverse architectural imports across PR diff',
        status: 'Passed',
        tone: 'border-[#46fea5]/30 bg-[#46fea5]/12 text-[#46fea5]',
        icon: CheckCircle2,
    },
    {
        rule: 'Built-in untested blast radius',
        detail: 'Automatic check warns when ≥ 3 callers change with 0 tests updated',
        status: 'Warned',
        tone: 'border-[#ffc53d]/30 bg-[#ffc53d]/12 text-[#ffc53d]',
        icon: AlertTriangle,
    },
]

const authEndpoints = [
    { method: 'GET', path: '/api/repos', check: 'Clerk ownerId match', badge: 'Enforced' },
    { method: 'POST', path: '/api/repos/index', check: 'GitHub repo permission', badge: 'Enforced' },
    { method: 'GET', path: '/api/reviews/:id', check: 'Owner-scoped review', badge: 'Enforced' },
    { method: 'DELETE', path: '/api/repos/:id', check: 'Fail-closed 403', badge: 'Enforced' },
]

export default function ResendControlBand() {
    const [active, setActive] = React.useState<ControlTabId>('edges')

    return (
        <section id="security" className="bg-black py-28 sm:py-36 px-6">
            <div className="mx-auto max-w-6xl text-center">
                {/* Glossy emerald dark square badge matching Resend "Everything in your control" */}
                <div
                    aria-hidden
                    className="mx-auto mb-8 flex size-24 items-center justify-center rounded-[26px] border border-white/12 bg-[radial-gradient(circle_at_50%_70%,rgba(70,254,165,0.22),rgba(17,19,23,0.96)_68%)] shadow-[0_24px_60px_rgba(0,0,0,0.8),inset_0_1px_0_rgba(255,255,255,0.18)]"
                >
                    <ShieldCheck className="size-10 text-[#46fea5]/90" strokeWidth={1.5} />
                </div>

                <h2 className="font-sans text-4xl sm:text-[3.5rem] font-normal tracking-[-0.03em] leading-[1.12] bg-gradient-to-b from-white via-[#f0f2f5] to-[#9fa3a8] bg-clip-text text-transparent">
                    Everything in your control
                </h2>
                <p className="mx-auto mt-4 max-w-xl text-[15.5px] leading-relaxed text-[#a1a4a5]">
                    All the guardrails you need to review pull requests with real AST evidence, protect repository access, and ship without surprises.
                </p>

                {/* 3 horizontal hairline tabs */}
                <div
                    role="tablist"
                    aria-label="Security and accuracy guardrails"
                    className="mx-auto mt-10 grid max-w-4xl grid-cols-1 gap-3.5 sm:grid-cols-3 text-left"
                >
                    {tabs.map((tab) => {
                        const Icon = tab.icon
                        const isActive = tab.id === active
                        return (
                            <button
                                key={tab.id}
                                role="tab"
                                type="button"
                                aria-selected={isActive}
                                onClick={() => setActive(tab.id)}
                                className={`flex items-center gap-3 rounded-2xl border px-5 py-4 text-sm font-medium transition-all duration-200 cursor-pointer ${
                                    isActive
                                        ? 'border-[#46fea5]/45 bg-[radial-gradient(ellipse_80%_70%_at_50%_0%,rgba(70,254,165,0.12),rgba(6,7,9,0.95)_75%)] text-white shadow-[0_0_30px_rgba(70,254,165,0.08)]'
                                        : 'border-white/[0.09] bg-[#060709] text-[#a1a4a5] hover:border-white/[0.2] hover:text-[#f0f0f0]'
                                }`}
                            >
                                <span
                                    className={`flex size-9 shrink-0 items-center justify-center rounded-xl border transition-colors ${
                                        isActive
                                            ? 'border-[#46fea5]/40 bg-[#46fea5]/12 text-[#46fea5]'
                                            : 'border-white/[0.09] bg-black text-[#a1a4a5]'
                                    }`}
                                >
                                    <Icon className="size-4" />
                                </span>
                                <span>{tab.label}</span>
                            </button>
                        )
                    })}
                </div>

                {/* Full Resend-style obsidian app window preview with bottom pitch-black fade */}
                <div className="relative mx-auto mt-8 max-w-5xl overflow-hidden rounded-t-[22px] border-t border-x border-white/[0.1] bg-[#050608] text-left shadow-[0_32px_90px_rgba(0,0,0,0.9)]">
                    {/* App window chrome */}
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] bg-[#08090c]/90 px-5 py-3.5">
                        <div className="flex items-center gap-2.5">
                            <CortexMark className="size-4 text-[#f0f0f0]" />
                            <span className="font-editorial text-[19px] leading-none text-[#f0f0f0]">Cortex</span>
                            <span className="rounded-md border border-white/[0.1] bg-white/[0.04] px-2 py-0.5 font-mono text-[10px] text-[#a1a4a5]">
                                PR Impact Guard
                            </span>
                        </div>
                        <div className="flex items-center gap-2.5">
                            <span className="rounded-lg border border-white/[0.09] bg-black px-2.5 py-1 font-mono text-[11px] text-[#d4d8dd]">
                                example/web-platform (example)
                            </span>
                            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#46fea5]/25 bg-[#46fea5]/10 px-2.5 py-1 font-mono text-[10px] text-[#46fea5]">
                                <span className="size-1.5 rounded-full bg-[#46fea5]" />
                                Synced
                            </span>
                        </div>
                    </div>

                    {/* Animated tab content */}
                    <div className="relative min-h-[290px] p-5 sm:p-7 pb-14">
                        <AnimatePresence mode="wait">
                            {active === 'edges' && (
                                <motion.div
                                    key="edges"
                                    initial={{ opacity: 0, y: 8 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    exit={{ opacity: 0, y: -6 }}
                                    transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                                    className="space-y-6"
                                >
                                    <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
                                        {edgeMetrics.map((m) => (
                                            <div
                                                key={m.label}
                                                className="rounded-xl border border-white/[0.08] bg-[#080a0d] p-4"
                                            >
                                                <p className="font-mono text-[10px] uppercase tracking-wider text-[#a1a4a5]">
                                                    {m.label}
                                                </p>
                                                <p className={`mt-2 font-mono text-3xl font-normal tracking-tight ${m.accent}`}>
                                                    {m.value}
                                                </p>
                                            </div>
                                        ))}
                                    </div>

                                    <div className="overflow-x-auto rounded-xl border border-white/[0.08] bg-black/60">
                                        <div className="grid grid-cols-[1.1fr_1.4fr_auto] gap-4 border-b border-white/[0.06] px-4 py-2.5 font-mono text-[10px] uppercase tracking-wider text-[#a1a4a5] min-w-[480px]">
                                            <span>Changed symbol</span>
                                            <span>Cross-file caller</span>
                                            <span>Resolver</span>
                                        </div>
                                        <div className="divide-y divide-white/[0.05] min-w-[480px]">
                                            {edgeRows.map((row, idx) => (
                                                <div
                                                    key={`${row.symbol}-${row.target}-${idx}`}
                                                    className="grid grid-cols-[1.1fr_1.4fr_auto] items-center gap-4 px-4 py-3 font-mono text-xs"
                                                >
                                                    <span className="truncate text-[#f0f0f0]">{row.symbol}</span>
                                                    <span className="truncate text-[#70b8ff]">{row.target}</span>
                                                    <span className="rounded-md border border-[#46fea5]/30 bg-[#46fea5]/10 px-2 py-0.5 text-[10px] text-[#46fea5]">
                                                        {row.engine}
                                                    </span>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                </motion.div>
                            )}

                            {active === 'rules' && (
                                <motion.div
                                    key="rules"
                                    initial={{ opacity: 0, y: 8 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    exit={{ opacity: 0, y: -6 }}
                                    transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                                    className="grid grid-cols-1 gap-5 lg:grid-cols-12"
                                >
                                    <div className="lg:col-span-6 overflow-hidden rounded-xl border border-white/[0.08] bg-black/80">
                                        <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-2.5 font-mono text-[11px] text-[#a1a4a5]">
                                            <span>.cortexrc.json</span>
                                            <span className="rounded border border-[#46fea5]/25 bg-[#46fea5]/10 px-1.5 py-0.5 text-[10px] text-[#46fea5]">
                                                main
                                            </span>
                                        </div>
                                        <pre className="overflow-x-auto p-4 font-mono text-[11.5px] leading-6 text-[#d4d8dd]">
                                            {rulesSnippet}
                                        </pre>
                                    </div>

                                    <div className="lg:col-span-6 flex flex-col justify-between gap-3">
                                        {ruleChecks.map((check) => {
                                            const Icon = check.icon
                                            return (
                                                <div
                                                    key={check.rule}
                                                    className="flex items-start justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#080a0d] p-4"
                                                >
                                                    <div className="flex items-start gap-3 min-w-0">
                                                        <Icon className="mt-0.5 size-4 shrink-0 text-[#a1a4a5]" />
                                                        <div className="min-w-0 space-y-1">
                                                            <p className="font-mono text-xs text-[#f0f0f0] truncate">
                                                                {check.rule}
                                                            </p>
                                                            <p className="text-[11.5px] leading-relaxed text-[#a1a4a5]">
                                                                {check.detail}
                                                            </p>
                                                        </div>
                                                    </div>
                                                    <span
                                                        className={`shrink-0 rounded-md border px-2 py-0.5 font-mono text-[10px] font-medium ${check.tone}`}
                                                    >
                                                        {check.status}
                                                    </span>
                                                </div>
                                            )
                                        })}
                                    </div>
                                </motion.div>
                            )}

                            {active === 'auth' && (
                                <motion.div
                                    key="auth"
                                    initial={{ opacity: 0, y: 8 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    exit={{ opacity: 0, y: -6 }}
                                    transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                                    className="overflow-x-auto rounded-xl border border-white/[0.08] bg-black/60"
                                >
                                    <div className="grid grid-cols-[76px_1.2fr_1.4fr_auto] gap-4 border-b border-white/[0.06] px-4 py-2.5 font-mono text-[10px] uppercase tracking-wider text-[#a1a4a5] min-w-[520px]">
                                        <span>Method</span>
                                        <span>Endpoint</span>
                                        <span>Authorization check</span>
                                        <span>Status</span>
                                    </div>
                                    <div className="divide-y divide-white/[0.05] min-w-[520px]">
                                        {authEndpoints.map((ep) => (
                                            <div
                                                key={`${ep.method}-${ep.path}`}
                                                className="grid grid-cols-[76px_1.2fr_1.4fr_auto] items-center gap-4 px-4 py-3.5 font-mono text-xs"
                                            >
                                                <span className="w-fit rounded border border-white/[0.12] bg-white/[0.05] px-1.5 py-0.5 text-[10px] text-[#70b8ff]">
                                                    {ep.method}
                                                </span>
                                                <span className="truncate text-[#f0f0f0]">{ep.path}</span>
                                                <span className="truncate font-sans text-xs text-[#a1a4a5]">
                                                    {ep.check}
                                                </span>
                                                <span className="inline-flex items-center gap-1.5 rounded-md border border-[#46fea5]/30 bg-[#46fea5]/10 px-2 py-0.5 text-[10px] text-[#46fea5]">
                                                    <CheckCircle2 className="size-3" />
                                                    {ep.badge}
                                                </span>
                                            </div>
                                        ))}
                                    </div>
                                </motion.div>
                            )}
                        </AnimatePresence>

                        {/* Smooth pitch-black bottom dissolve mask */}
                        <div
                            aria-hidden
                            className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black via-black/80 to-transparent"
                        />
                    </div>
                </div>
            </div>
        </section>
    )
}
