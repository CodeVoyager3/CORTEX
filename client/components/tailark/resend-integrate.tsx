'use client'

import React from 'react'
import Link from 'next/link'
import { Check, Copy, ExternalLink } from 'lucide-react'

function GithubIcon({ className = 'size-3.5' }: { className?: string }) {
    return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
            <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.1.79-.25.79-.56 0-.28-.01-1.02-.02-2-3.2.7-3.88-1.54-3.88-1.54-.52-1.33-1.28-1.69-1.28-1.69-1.04-.71.08-.7.08-.7 1.15.08 1.76 1.18 1.76 1.18 1.02 1.75 2.69 1.25 3.34.95.1-.74.4-1.25.73-1.53-2.55-.29-5.24-1.28-5.24-5.68 0-1.26.45-2.28 1.18-3.09-.12-.29-.51-1.46.11-3.04 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.76 0c2.2-1.49 3.17-1.18 3.17-1.18.62 1.58.23 2.75.11 3.04.74.81 1.18 1.83 1.18 3.09 0 4.41-2.69 5.39-5.25 5.67.41.35.78 1.05.78 2.12 0 1.53-.01 2.77-.01 3.14 0 .31.21.67.8.56A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
        </svg>
    )
}

const integrations = [
    {
        id: 'ts',
        label: 'TypeScript',
        badge: 'TS',
        file: '.cortexrc.json',
        code: `{
  "rules": {
    "layers": {
      "controllers": { "cannotImport": ["prisma", "workers"] },
      "services": { "cannotImport": ["controllers"] }
    },
    "requireTestsForBlastRadius": 3,
    "blockHighRiskWithoutTests": true
  },
  "typescript": {
    "mode": "ts-morph",
    "projects": ["server/tsconfig.json", "client/tsconfig.json"]
  }
}`,
    },
    {
        id: 'nextjs',
        label: 'Next.js',
        badge: 'NX',
        file: 'client/tsconfig.json',
        code: `{
  "compilerOptions": {
    "target": "ES2022",
    "moduleResolution": "bundler",
    "paths": {
      "@/*": ["./*"]
    }
  },
  "include": ["**/*.ts", "**/*.tsx"]
}
// CORTEX resolves @/* aliases automatically per tsconfig
// and tracks cross-file call edges into Postgres.`,
    },
    {
        id: 'node',
        label: 'Node.js',
        badge: 'ND',
        file: 'server/review.ts',
        code: `import { analyzePullRequest } from './services/review.service'

const impact = await analyzePullRequest({
  repositoryId: repo.id,
  prNumber: 41,
  baseSha: pr.base.sha,
  headSha: pr.head.sha,
  // Trusted rules loaded strictly from base branch
  rulesBranch: pr.base.ref,
})

console.log({ riskScore: impact.riskScore, callers: impact.blastRadius.length })`,
    },
    {
        id: 'python',
        label: 'Python',
        badge: 'PY',
        file: 'analysis-scope.json',
        code: `{
  "language": "python",
  "engine": "tree-sitter",
  "tier": "basic",
  "notes": [
    "Extracts function, class, and import definitions.",
    "Cross-file call edges are symbol-name scoped.",
    "TypeScript and JavaScript use strict ts-morph resolution."
  ]
}`,
    },
    {
        id: 'cpp',
        label: 'C++',
        badge: 'C+',
        file: 'analysis-scope.json',
        code: `{
  "language": "cpp",
  "engine": "tree-sitter",
  "tier": "basic",
  "notes": [
    "Captures function declarations and call sites.",
    "Stored cleanly alongside TS/JS chunks in PostgreSQL.",
    "Zero Pinecone lookup on the PR review path."
  ]
}`,
    },
    {
        id: 'github',
        label: 'GitHub App',
        badge: 'GH',
        file: 'webhook-event.json',
        code: `{
  "event": "pull_request.synchronize",
  "repository": "acme/web-platform",
  "number": 41,
  "queue": "pg-boss",
  "singletonKey": "review:acme/web-platform:41",
  "action": "Enqueued idempotent PR impact analysis"
}`,
    },
    {
        id: 'prisma',
        label: 'PostgreSQL',
        badge: 'PG',
        file: 'prisma/schema.prisma',
        code: `model PRReview {
  id             String   @id @default(cuid())
  repositoryId   String
  prNumber       Int
  riskScore      Int?
  changedSymbols String[] @default([])
  blastRadius    Json?
  status         String   @default("pending")
}`,
    },
]

export default function ResendIntegrateSection() {
    const [activeId, setActiveId] = React.useState(integrations[0].id)
    const [copied, setCopied] = React.useState(false)

    const active = integrations.find((i) => i.id === activeId) ?? integrations[0]

    const handleCopy = async () => {
        try {
            await navigator.clipboard.writeText(active.code)
            setCopied(true)
            setTimeout(() => setCopied(false), 1600)
        } catch {
            // Clipboard unavailable
        }
    }

    return (
        <section id="integrate" className="relative bg-black py-28 sm:py-36 px-6">
            <div className="mx-auto max-w-6xl text-center">
                {/* Glossy 3D dark square icon badge (matching Resend Integrate tonight) */}
                <div
                    aria-hidden
                    className="mx-auto mb-8 flex size-24 items-center justify-center rounded-[26px] border border-white/12 bg-[radial-gradient(circle_at_50%_30%,rgba(167,139,250,0.22),rgba(17,19,23,0.95)_68%)] shadow-[0_24px_60px_rgba(0,0,0,0.8),inset_0_1px_0_rgba(255,255,255,0.2)]"
                >
                    <svg viewBox="0 0 48 48" className="size-11" fill="none">
                        <rect x="6" y="10" width="36" height="28" rx="6" stroke="rgba(196,181,253,0.85)" strokeWidth="1.7" />
                        <path d="M16 20l-5 4 5 4M32 20l5 4-5 4M26 17l-4 14" stroke="rgba(240,240,240,0.9)" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                </div>

                <h2 className="font-editorial text-4xl sm:text-5xl lg:text-[3.5rem] font-normal tracking-[-0.02em] text-foreground">
                    Integrate <span className="text-[#c4b5fd]">tonight</span>
                </h2>
                <p className="mx-auto mt-4 max-w-xl text-[15px] leading-relaxed text-[#a1a4a5]">
                    Connect your GitHub repository once and drop in a{' '}
                    <span className="font-mono text-foreground/90">.cortexrc.json</span> rule file.
                    Strict <span className="font-mono text-foreground/90">ts-morph</span> edges for TypeScript &amp; JavaScript,
                    basic Tree-sitter for Python &amp; C++.
                </p>

                {/* Interactive rounded-square icon tiles (Tabs 1 pattern) */}
                <div
                    role="tablist"
                    aria-label="Integrations"
                    className="mt-10 flex flex-wrap items-center justify-center gap-3"
                >
                    {integrations.map((item) => {
                        const isActive = item.id === activeId
                        return (
                            <button
                                key={item.id}
                                role="tab"
                                type="button"
                                aria-selected={isActive}
                                onClick={() => setActiveId(item.id)}
                                className={`group flex flex-col items-center gap-2 cursor-pointer transition-colors duration-200 ${
                                    isActive ? 'text-foreground' : 'text-[#a1a4a5] hover:text-foreground'
                                }`}
                            >
                                <span
                                    className={`flex size-14 items-center justify-center rounded-2xl border font-mono text-xs font-medium transition-all duration-200 ${
                                        isActive
                                            ? 'border-[#c4b5fd]/60 bg-[#c4b5fd]/10 text-[#e4dcff] shadow-[0_0_24px_rgba(196,181,253,0.16)]'
                                            : 'border-border bg-[#060709] text-[#a1a4a5] group-hover:border-white/25 group-hover:text-foreground'
                                    }`}
                                >
                                    {item.badge}
                                </span>
                                <span className="text-[11px] font-medium">{item.label}</span>
                            </button>
                        )
                    })}
                </div>

                {/* Tabbed code window */}
                <div className="resend-hairline-card mx-auto mt-10 max-w-4xl overflow-hidden rounded-[20px] text-left">
                    {/* Tab bar */}
                    <div className="flex items-center justify-between border-b border-border/70 px-4 py-2.5 bg-[#060709]/80">
                        <div className="flex items-center gap-1 overflow-x-auto">
                            {integrations.slice(0, 6).map((item) => {
                                const isActive = item.id === activeId
                                return (
                                    <button
                                        key={item.id}
                                        type="button"
                                        onClick={() => setActiveId(item.id)}
                                        className={`shrink-0 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                                            isActive
                                                ? 'bg-white/10 text-foreground border border-white/12'
                                                : 'text-[#a1a4a5] hover:text-foreground border border-transparent'
                                        }`}
                                    >
                                        {item.label}
                                    </button>
                                )
                            })}
                        </div>
                        <button
                            type="button"
                            onClick={handleCopy}
                            aria-label="Copy code snippet"
                            className="flex size-7 items-center justify-center rounded-lg border border-border/70 text-[#a1a4a5] transition-all duration-150 hover:bg-[rgba(176,199,217,0.145)] hover:text-foreground active:scale-[0.97] cursor-pointer"
                        >
                            {copied ? <Check className="size-3.5 text-[#46fea5]" /> : <Copy className="size-3.5" />}
                        </button>
                    </div>

                    {/* Code body */}
                    <div className="overflow-x-auto bg-[#020304] p-5 sm:p-6">
                        <pre className="font-mono text-[12.5px] leading-6 text-[#d4d8dd]">
                            {active.code.split('\n').map((line, i) => (
                                <div key={i} className="flex gap-5">
                                    <span className="w-5 shrink-0 select-none text-right text-[#a1a4a5]/40">
                                        {i + 1}
                                    </span>
                                    <span className="whitespace-pre">{line}</span>
                                </div>
                            ))}
                        </pre>
                    </div>

                    {/* Bottom utility strip matching Resend */}
                    <div className="flex flex-wrap items-center gap-5 border-t border-border/70 bg-[#060709]/80 px-5 py-3 text-xs text-[#a1a4a5]">
                        <a
                            href="https://github.com/CodeVoyager3/CORTEX"
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 transition-colors hover:text-foreground"
                        >
                            <GithubIcon className="size-3.5" />
                            <span>View on GitHub</span>
                        </a>
                        <Link
                            href="/dashboard"
                            className="inline-flex items-center gap-1.5 transition-colors hover:text-foreground"
                        >
                            <ExternalLink className="size-3.5" />
                            <span>Open dashboard</span>
                        </Link>
                        <span className="ml-auto font-mono text-[11px] text-[#a1a4a5]/70">{active.file}</span>
                    </div>
                </div>
            </div>
        </section>
    )
}
