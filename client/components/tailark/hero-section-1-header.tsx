'use client'

import React from 'react'
import Link from 'next/link'
import { X } from 'lucide-react'
import { CortexLogo } from '@/components/brand/cortex-logo'

const menuItems = [
    { name: 'Integrate', href: '#integrate' },
    { name: 'Features', href: '#features' },
    { name: 'Engine', href: '#engine' },
    { name: 'Security', href: '#security' },
    { name: 'FAQ', href: '#faq' },
]

export const HeroHeader = () => {
    const [menuState, setMenuState] = React.useState(false)
    const [scrolled, setScrolled] = React.useState(false)

    React.useEffect(() => {
        const onScroll = () => setScrolled(window.scrollY > 12)
        onScroll()
        window.addEventListener('scroll', onScroll, { passive: true })
        return () => window.removeEventListener('scroll', onScroll)
    }, [])

    React.useEffect(() => {
        if (!menuState) return

        const mediaQuery = window.matchMedia('(max-width: 1023px)')
        const updateOverflow = () => {
            document.documentElement.classList.toggle('overflow-hidden', mediaQuery.matches)
        }

        updateOverflow()
        mediaQuery.addEventListener('change', updateOverflow)

        return () => {
            mediaQuery.removeEventListener('change', updateOverflow)
            document.documentElement.classList.remove('overflow-hidden')
        }
    }, [menuState])

    return (
        <header>
            <nav
                data-state={menuState ? 'active' : undefined}
                className={`fixed top-0 z-30 w-full transition-all duration-300 max-lg:data-[state=active]:bottom-0 max-lg:data-[state=active]:bg-black/95 max-lg:data-[state=active]:backdrop-blur-xl ${
                    scrolled
                        ? 'bg-black/80 backdrop-blur-xl border-b border-white/[0.08]'
                        : 'bg-transparent border-b border-transparent'
                }`}
            >
                <div className="mx-auto max-w-6xl px-6">
                    <div className="relative flex flex-wrap items-center justify-between h-16 max-lg:gap-6">
                        <div className="flex w-full justify-between lg:w-auto">
                            <Link
                                href="/"
                                aria-label="Cortex home"
                                className="flex items-center"
                            >
                                <CortexLogo variant="mono" />
                            </Link>

                            <button
                                onClick={() => setMenuState(!menuState)}
                                aria-label={menuState ? 'Close Menu' : 'Open Menu'}
                                className="relative z-20 block cursor-pointer after:absolute after:-inset-4 lg:hidden"
                            >
                                <div
                                    aria-hidden
                                    className="in-data-[state=active]:rotate-180 in-data-[state=active]:scale-0 in-data-[state=active]:opacity-0 size-4.5 m-auto flex flex-col items-center justify-center gap-[7px] duration-200"
                                >
                                    <span className="bg-foreground h-0.5 w-full rounded-full" />
                                    <span className="bg-foreground h-0.5 w-full rounded-full" />
                                </div>

                                <X className="in-data-[state=active]:rotate-0 in-data-[state=active]:scale-100 in-data-[state=active]:opacity-100 absolute inset-0 m-auto size-6 translate-x-[-3px] -rotate-180 scale-0 opacity-0 duration-200" />
                            </button>
                        </div>

                        <div className="absolute inset-0 m-auto size-fit max-lg:hidden">
                            <ul className="flex items-center gap-7">
                                {menuItems.map((item) => (
                                    <li key={item.name}>
                                        <Link
                                            href={item.href}
                                            className="block text-[13px] font-medium text-[#a1a4a5] transition-colors duration-150 hover:text-white"
                                        >
                                            <span>{item.name}</span>
                                        </Link>
                                    </li>
                                ))}
                            </ul>
                        </div>

                        <div className="in-data-[state=active]:block lg:in-data-[state=active]:flex mb-6 hidden w-full max-h-[calc(100dvh-5rem)] overflow-y-auto flex-wrap items-center justify-end max-lg:space-y-6 max-lg:pt-4 md:flex-nowrap lg:m-0 lg:flex lg:w-fit lg:max-h-none lg:overflow-visible lg:gap-4">
                            <div className="w-full lg:hidden">
                                <ul className="divide-y divide-white/[0.08]">
                                    {menuItems.map((item) => (
                                        <li key={item.name}>
                                            <Link
                                                href={item.href}
                                                onClick={() => setMenuState(false)}
                                                className="block py-3.5 font-editorial text-2xl text-[#f0f0f0]"
                                            >
                                                <span>{item.name}</span>
                                            </Link>
                                        </li>
                                    ))}
                                </ul>
                            </div>

                            <div className="flex w-full flex-col items-stretch gap-2.5 sm:flex-row sm:items-center md:w-fit lg:gap-4">
                                <Link
                                    href="/login"
                                    onClick={() => setMenuState(false)}
                                    className="inline-flex h-8 items-center justify-center px-2 text-[13px] font-medium text-[#a1a4a5] transition-colors duration-150 hover:text-white"
                                >
                                    Log in
                                </Link>
                                <Link
                                    href="/dashboard"
                                    onClick={() => setMenuState(false)}
                                    className="resend-btn-primary inline-flex h-8 w-full sm:w-auto items-center justify-center rounded-full px-3.5 text-[13px] font-medium"
                                >
                                    Get started
                                </Link>
                            </div>
                        </div>
                    </div>
                </div>
            </nav>
        </header>
    )
}
