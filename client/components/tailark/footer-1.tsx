import Link from 'next/link'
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
        <footer>
            <div className="mx-auto max-w-7xl space-y-16 px-6 pb-16 pt-24">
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
                            <span className="text-sm font-medium">{linksGroup.name}</span>
                            <ul className="mt-4 list-inside space-y-4">
                                {linksGroup.links.map((link, idx) => (
                                    <li key={idx}>
                                        <Link
                                            href={link.href}
                                            className="hover:text-primary text-muted-foreground text-sm duration-150"
                                        >
                                            {link.label}
                                        </Link>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    ))}
                    <div>
                        <span className="text-sm font-medium">Project</span>
                        <ul className="mt-4 list-inside space-y-4">
                            {communityLinks.map((link, index) => (
                                <li key={index}>
                                    <Link
                                        href={link.href}
                                        target={link.external ? '_blank' : undefined}
                                        rel={link.external ? 'noreferrer' : undefined}
                                        className="hover:text-primary text-muted-foreground text-sm duration-150"
                                    >
                                        {link.label}
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    </div>
                </div>
                <div className="mt-16 border-t border-border/50 pt-8">
                    <span className="text-muted-foreground block text-sm">&copy; CORTEX 2025 - Present</span>
                </div>
            </div>
        </footer>
    )
}
