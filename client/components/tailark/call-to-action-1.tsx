'use client'

import React from 'react'
import Link from 'next/link'
import { ChevronRight } from 'lucide-react'

export default function CallToAction() {
    return (
        <section className="relative overflow-hidden bg-black pt-32 pb-0 px-6">
            <div className="relative z-10 mx-auto max-w-4xl text-center">
                <h2 className="font-editorial text-5xl sm:text-7xl lg:text-[5rem] font-normal leading-[0.98] tracking-[-0.02em] text-[#f0f0f0]">
                    PR safety reimagined.
                    <br />
                    Available today.
                </h2>

                <div className="mt-9 flex items-center justify-center">
                    <Link
                        href="/dashboard"
                        className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/[0.15] bg-[linear-gradient(180deg,rgba(255,255,255,0.1)_0%,rgba(255,255,255,0.03)_100%)] px-6 text-sm font-medium text-[#f0f0f0] shadow-[inset_0_1px_0_rgba(255,255,255,0.2)] transition-all duration-200 hover:bg-white/90 hover:text-black"
                    >
                        <span>Get started</span>
                        <ChevronRight className="size-4" />
                    </Link>
                </div>
            </div>

            {/* Giant rising Cortex watermark with sweeping silver-white edge shine */}
            <div
                className="relative mx-auto mt-16 flex max-w-6xl items-end justify-center overflow-hidden select-none"
                aria-hidden="true"
            >
                {/* Floor ambient glow directly beneath center letters */}
                <div className="pointer-events-none absolute bottom-0 left-1/2 h-32 w-[48%] -translate-x-1/2 bg-[radial-gradient(ellipse_60%_100%_at_50%_100%,rgba(255,255,255,0.22),rgba(214,235,253,0.06)_48%,transparent_75%)] blur-lg" />

                <svg
                    viewBox="0 0 1100 220"
                    className="relative z-10 h-auto w-full max-w-[1060px] translate-y-[18%]"
                    role="presentation"
                >
                    <defs>
                        {/* Sweeping metallic specular stroke gradient */}
                        <linearGradient id="cortexShineStroke" x1="0%" y1="0%" x2="100%" y2="0%">
                            <stop offset="0%" stopColor="rgba(255,255,255,0.07)" />
                            <stop offset="32%" stopColor="rgba(255,255,255,0.14)" />
                            <stop offset="47%" stopColor="rgba(240,248,255,0.92)" />
                            <stop offset="53%" stopColor="rgba(255,255,255,1)" />
                            <stop offset="68%" stopColor="rgba(255,255,255,0.14)" />
                            <stop offset="100%" stopColor="rgba(255,255,255,0.07)" />
                            <animateTransform
                                attributeName="gradientTransform"
                                type="translate"
                                from="-0.65 0"
                                to="0.65 0"
                                dur="7s"
                                repeatCount="indefinite"
                            />
                        </linearGradient>

                        <linearGradient id="cortexFill" x1="0%" y1="0%" x2="0%" y2="100%">
                            <stop offset="0%" stopColor="rgba(255,255,255,0.055)" />
                            <stop offset="65%" stopColor="rgba(255,255,255,0.015)" />
                            <stop offset="100%" stopColor="rgba(0,0,0,0)" />
                        </linearGradient>

                        <filter id="cortexEdgeGlow" x="-20%" y="-20%" width="140%" height="140%">
                            <feGaussianBlur stdDeviation="5" result="blur" />
                            <feMerge>
                                <feMergeNode in="blur" />
                                <feMergeNode in="SourceGraphic" />
                            </feMerge>
                        </filter>
                    </defs>

                    {/* Glowing sweeping highlight stroke BEHIND fill */}
                    <text
                        x="50%"
                        y="86%"
                        textAnchor="middle"
                        fill="none"
                        stroke="url(#cortexShineStroke)"
                        strokeWidth="3.6"
                        strokeLinejoin="round"
                        filter="url(#cortexEdgeGlow)"
                        fontFamily="var(--font-geist-sans), sans-serif"
                        fontSize="240"
                        fontWeight="600"
                        letterSpacing="-14"
                    >
                        Cortex
                    </text>

                    {/* Opaque dark inner fill on top hides variable-font contour overlaps cleanly */}
                    <text
                        x="50%"
                        y="86%"
                        textAnchor="middle"
                        fill="#050507"
                        fontFamily="var(--font-geist-sans), sans-serif"
                        fontSize="240"
                        fontWeight="600"
                        letterSpacing="-14"
                    >
                        Cortex
                    </text>
                </svg>

                {/* Crisp pitch-black horizon fade mask */}
                <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-14 bg-gradient-to-t from-black via-black/85 to-transparent" />
            </div>
        </section>
    )
}
