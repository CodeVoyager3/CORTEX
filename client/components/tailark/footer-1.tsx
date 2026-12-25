import Link from 'next/link'
import { CortexLogo } from '@/components/brand/cortex-logo'

function GithubIcon({ className = 'size-4' }: { className?: string }) {
    return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
            <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.1.79-.25.79-.56 0-.28-.01-1.02-.02-2-3.2.7-3.88-1.54-3.88-1.54-.52-1.33-1.28-1.69-1.28-1.69-1.04-.71.08-.7.08-.7 1.15.08 1.76 1.18 1.76 1.18 1.02 1.75 2.69 1.25 3.34.95.1-.74.4-1.25.73-1.53-2.55-.29-5.24-1.28-5.24-5.68 0-1.26.45-2.28 1.18-3.09-.12-.29-.51-1.46.11-3.04 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.76 0c2.2-1.49 3.17-1.18 3.17-1.18.62 1.58.23 2.75.11 3.04.74.81 1.18 1.83 1.18 3.09 0 4.41-2.69 5.39-5.25 5.67.41.35.78 1.05.78 2.12 0 1.53-.01 2.77-.01 3.14 0 .31.21.67.8.56A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
        </svg>
    )
}

const columns = [
    {
        heading: 'Product',
        links: [
            { label: 'PR Impact Guard', href: '/dashboard' },
            { label: 'Integrations', href: '#integrate' },
            { label: 'Developer Experience', href: '#features' },
            { label: 'Sign in', href: '/login' },
        ],
    },
    {
        heading: 'Engine',
        links: [
            { label: 'ts-morph Symbol Edges', href: '#integrate' },
            { label: 'Base & Head Diffs', href: '#features' },
            { label: '.cortexrc.json Rules', href: '#integrate' },
            { label: 'pg-boss Queue', href: '#features' },
        ],
    },
    {
        heading: 'Security',
        links: [
            { label: 'Fail-Closed Auth', href: '#features' },
            { label: 'Base-Branch Trust', href: '#features' },
            { label: 'GitHub Permissions', href: '/dashboard' },
        ],
    },
    {
        heading: 'Resources',
        links: [
            { label: 'FAQ', href: '#faq' },
            { label: 'Sign in', href: '/login' },
            { label: 'GitHub Repository', href: 'https://github.com/CodeVoyager3/CORTEX' },
        ],
    },
]

export default function FooterSection() {
    return (
        <footer className="border-t border-border/60 bg-background py-16 sm:py-20 px-6">
            <div className="mx-auto max-w-6xl">
                <div className="grid grid-cols-2 gap-10 md:grid-cols-6">
                    {/* Left brand + pulsing status pill matching Resend footer */}
                    <div className="col-span-2 flex flex-col justify-between gap-6">
                        <div className="space-y-4">
                            <Link href="/" className="inline-flex items-center">
                                <CortexLogo variant="mono" />
                            </Link>
                            <p className="max-w-xs text-xs leading-relaxed text-[#a1a4a5]">
                                AST-verified pull request impact analysis for TypeScript, JavaScript, Python, and C++ teams.
                            </p>
                            <div className="flex items-center gap-2.5 pt-1">
                                <a
                                    href="https://github.com/CodeVoyager3/CORTEX"
                                    target="_blank"
                                    rel="noreferrer"
                                    aria-label="CORTEX on GitHub"
                                    className="flex size-8 items-center justify-center rounded-full border border-border bg-[#060709] text-[#a1a4a5] transition-colors hover:bg-[rgba(221,234,248,0.08)] hover:text-foreground"
                                >
                                    <GithubIcon className="size-4" />
                                </a>
                            </div>
                        </div>

                        <Link
                            href="/dashboard"
                            className="inline-flex w-fit items-center gap-2 rounded-full border border-border bg-[#060709] px-3 py-1.5 text-[11px] font-medium text-[#a1a4a5] transition-colors hover:border-white/25 hover:text-foreground"
                        >
                            <span className="relative flex size-2">
                                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#46fea5] opacity-75" />
                                <span className="relative inline-flex size-2 rounded-full bg-[#46fea5]" />
                            </span>
                            <span>All systems operational</span>
                        </Link>
                    </div>

                    {/* 4 clean link columns */}
                    {columns.map((col) => (
                        <div key={col.heading} className="space-y-3.5">
                            <h3 className="text-xs font-medium text-foreground">{col.heading}</h3>
                            <ul className="space-y-2.5">
                                {col.links.map((link) => (
                                    <li key={link.label}>
                                        {link.href.startsWith('http') ? (
                                            <a
                                                href={link.href}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="text-xs text-[#a1a4a5] transition-colors hover:text-foreground"
                                            >
                                                {link.label}
                                            </a>
                                        ) : (
                                            <Link
                                                href={link.href}
                                                className="text-xs text-[#a1a4a5] transition-colors hover:text-foreground"
                                            >
                                                {link.label}
                                            </Link>
                                        )}
                                    </li>
                                ))}
                            </ul>
                        </div>
                    ))}
                </div>
            </div>
        </footer>
    )
}
