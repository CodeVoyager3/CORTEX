import Link from 'next/link'
import Image from 'next/image'
import { LogoIcon } from '@/components/tailark/logo'

const communityLinks = [
    { href: 'https://github.com/CodeVoyager3/CORTEX', label: 'GitHub', external: true },
    { href: '/dashboard', label: 'Dashboard', external: false },
    { href: '/login', label: 'Sign in', external: false },
]

const footerLinks = [
    {
        name: 'Product',
        links: [
            { href: '#features', label: 'AST Indexing' },
            { href: '#features', label: 'PR Blast Radius' },
            { href: '#features', label: 'GraphRAG Chat' },
            { href: '#features', label: 'Impacted Tests' },
        ],
    },
    {
        name: 'Architecture',
        links: [
            { href: '#integrations', label: 'Tree-sitter AST' },
            { href: '#integrations', label: 'PostgreSQL + Prisma' },
            { href: '#integrations', label: 'Pinecone Vectors' },
            { href: '#integrations', label: 'BullMQ Workers' },
        ],
    },
    {
        name: 'Resources',
        links: [
            { href: '#stats', label: 'Supported Languages' },
            { href: '#faq', label: 'FAQ' },
            { href: '/dashboard', label: 'Index a Repository' },
        ],
    },
]

export default function Footer() {
    return (
        <footer className="relative overflow-hidden">
            <div aria-hidden className="pointer-events-none absolute inset-0 z-0">
                <Image
                    src="/background.jpg"
                    alt=""
                    fill
                    className="object-cover object-bottom opacity-25 dark:opacity-35"
                />
                <div className="absolute inset-0 bg-gradient-to-b from-background via-background/85 to-background/75" />
            </div>
            <div className="relative z-10 mx-auto max-w-7xl space-y-16 px-6 pb-16 pt-24">
                <div className="grid grid-cols-2 gap-x-3 gap-y-12 sm:grid-cols-4 lg:grid-cols-5">
                    <div className="max-lg:col-span-full">
                        <Link
                            href="/"
                            aria-label="go home"
                            className="inline-flex items-center gap-2.5"
                        >
                            <LogoIcon />
                            <span className="text-sm font-semibold tracking-tight text-foreground">CORTEX</span>
                        </Link>
                    </div>

                    {footerLinks.map((linksGroup, index) => (
                        <div key={index}>
                            <span className="text-sm font-semibold text-foreground">{linksGroup.name}</span>
                            <ul className="mt-4 list-inside space-y-4">
                                {linksGroup.links.map((link, idx) => (
                                    <li key={idx}>
                                        <Link
                                            href={link.href}
                                            className="text-foreground/80 hover:text-foreground text-sm duration-150"
                                        >
                                            {link.label}
                                        </Link>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    ))}
                    <div>
                        <span className="text-sm font-semibold text-foreground">Project</span>
                        <ul className="mt-4 list-inside space-y-4">
                            {communityLinks.map((link, index) => (
                                <li key={index}>
                                    <Link
                                        href={link.href}
                                        target={link.external ? '_blank' : undefined}
                                        rel={link.external ? 'noreferrer' : undefined}
                                        className="text-foreground/80 hover:text-foreground text-sm duration-150"
                                    >
                                        {link.label}
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    </div>
                </div>
                <div className="mt-16 border-t border-border/60 pt-8">
                    <span className="text-foreground/75 block text-sm">&copy; CORTEX 2025 - Present</span>
                </div>
            </div>
        </footer>
    )
}
