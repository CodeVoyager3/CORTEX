'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { GitBranch, GitPullRequest, Terminal, CheckCircle2 } from 'lucide-react';
import { motion } from 'motion/react';
import { AnimatedBadge } from '@/components/motion/animated-badge';
import { ExpandingArrowButton } from '@/components/motion/expanding-arrow-button';
import { ThemeToggle } from '@/components/motion/theme-toggle';
import { Spotlight } from '@/components/ui/spotlight';

interface NavLink {
  label: string;
  href: string;
}

interface HeroProps {
  navLinks?: NavLink[];
  loginLabel?: string;
  loginHref?: string;
}

export default function HeroSection({
  navLinks = [
    { label: 'Architecture', href: '#features' },
    { label: 'Capabilities', href: '#stats' },
    { label: 'FAQ', href: '#faq' },
    { label: 'GitHub', href: 'https://github.com/CodeVoyager3/CORTEX' },
  ],
  loginLabel = 'Open Dashboard',
  loginHref = '/dashboard',
}: HeroProps) {
  const router = useRouter();

  return (
    <section
      id="hero"
      className="relative w-full min-h-screen bg-white dark:bg-neutral-950 text-neutral-950 dark:text-neutral-100 flex flex-col overflow-hidden border-b border-neutral-200 dark:border-neutral-800/80 transition-colors"
    >
      {/* Subtle architectural Spotlight */}
      <Spotlight
        className="-top-40 left-0 md:-top-24 md:left-48"
        fill="rgba(249, 115, 22, 0.15)"
      />
      {/* Subtle architectural dot grid */}
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.35] dark:opacity-[0.18]"
        style={{
          backgroundImage: 'radial-gradient(currentColor 1px, transparent 1px)',
          backgroundSize: '24px 24px',
          color: 'var(--border-strong)',
        }}
      />
      {/* Top hairline accent */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-orange-500/40 to-transparent" />

      {/* ─── Navbar ─── */}
      <nav className="relative z-10 w-full max-w-7xl mx-auto px-6 md:px-10 h-20 flex items-center justify-between">
        <a href="/" className="flex items-center gap-2.5 shrink-0 group">
          <div className="w-7 h-7 rounded-md bg-orange-500 flex items-center justify-center">
            <GitBranch className="w-4 h-4 text-white" />
          </div>
          <span className="text-neutral-950 dark:text-white text-base font-bold tracking-tight font-mono">
            CORTEX
          </span>
        </a>

        <div className="hidden md:flex items-center gap-8">
          {navLinks.map((link) => {
            const isExternal = link.href.startsWith('http');
            return (
              <a
                key={link.label}
                href={link.href}
                target={isExternal ? '_blank' : undefined}
                rel={isExternal ? 'noopener noreferrer' : undefined}
                className="text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white text-sm font-medium transition-colors"
              >
                {link.label}
              </a>
            );
          })}
        </div>

        <div className="flex items-center gap-2.5">
          <ThemeToggle
            variant="circle"
            className="w-8 h-8 rounded-md border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-600 dark:text-neutral-400"
            iconClassName="w-3.5 h-3.5"
          />
          <a
            href="/login"
            className="hidden sm:inline-flex text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white text-sm font-medium px-3 py-1.5 transition-colors"
          >
            Sign in
          </a>
          <a
            href={loginHref}
            className="inline-flex items-center gap-2 bg-neutral-100 dark:bg-neutral-900 hover:bg-neutral-200/80 dark:hover:bg-neutral-800 border border-neutral-200 dark:border-neutral-800 text-neutral-900 dark:text-neutral-100 text-sm font-medium px-4 py-2 rounded-lg transition-colors"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            {loginLabel}
          </a>
        </div>
      </nav>

      {/* ─── Hero Split Content ─── */}
      <div className="relative z-10 flex-1 w-full max-w-7xl mx-auto px-6 md:px-10 py-14 md:py-20 grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-10 items-center">
        {/* Left: Copy & Actions */}
        <motion.div
          className="lg:col-span-6 space-y-7"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: 'easeOut' }}
        >
          <AnimatedBadge
            status="info"
            size="sm"
            className="bg-neutral-100 dark:bg-neutral-900 border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300 font-mono rounded-md"
          >
            Tree-sitter AST · Hybrid GraphRAG · GitHub App
          </AnimatedBadge>

          <h1 className="text-neutral-950 dark:text-white text-4xl sm:text-5xl lg:text-[56px] font-semibold leading-[1.08] tracking-tight">
            Codebase intelligence built on your{' '}
            <span className="text-orange-500">AST call graph.</span>
          </h1>

          <p className="text-neutral-600 dark:text-neutral-400 text-base sm:text-lg leading-relaxed max-w-xl">
            CORTEX parses functions, imports, and call edges into a queryable dependency graph
            and vector index—powering grounded codebase Q&amp;A and automated blast-radius PR
            reviews.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <ExpandingArrowButton
              onClick={() => router.push('/login')}
              className="h-12 min-w-56 bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold rounded-full"
              accentClassName="bg-neutral-950/20 text-white"
            >
              Index a Repository
            </ExpandingArrowButton>
            <a
              href="#features"
              className="inline-flex items-center gap-2 bg-neutral-100 dark:bg-neutral-900 hover:bg-neutral-200/80 dark:hover:bg-neutral-800 border border-neutral-200 dark:border-neutral-800 text-neutral-800 dark:text-neutral-200 text-sm font-medium px-5 h-12 rounded-full transition-colors"
            >
              How it works
            </a>
          </div>

          {/* Grounded technical stack bar */}
          <div className="pt-4 border-t border-neutral-200 dark:border-neutral-800/80 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-mono text-neutral-500">
            <span>Tree-sitter</span>
            <span>·</span>
            <span>PostgreSQL + Prisma</span>
            <span>·</span>
            <span>Pinecone</span>
            <span>·</span>
            <span>BullMQ + Redis</span>
          </div>
        </motion.div>

        {/* Right: Product Preview (AST Graph + PR Blast Radius) */}
        <motion.div
          className="lg:col-span-6"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.1, ease: 'easeOut' }}
        >
          <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/90 overflow-hidden shadow-lg dark:shadow-2xl">
            {/* Window Chrome */}
            <div className="px-4 py-3 border-b border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950/60 flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-mono text-neutral-500 dark:text-neutral-400">
                <Terminal className="w-3.5 h-3.5 text-orange-500" />
                <span>cortex-graph · dependency-trace</span>
              </div>
              <span className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded">
                AST Indexed
              </span>
            </div>

            {/* Interactive-looking Product Artifact */}
            <div className="p-5 space-y-5">
              {/* Target symbol */}
              <div className="flex items-center justify-between p-3.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded bg-orange-500/10 text-orange-600 dark:text-orange-400 border border-orange-500/25">
                      function
                    </span>
                    <code className="text-sm font-mono font-semibold text-neutral-950 dark:text-white">
                      getProjects()
                    </code>
                  </div>
                  <p className="text-xs font-mono text-neutral-500 mt-1 truncate">
                    app/(admin)/admin/github/page.tsx
                  </p>
                </div>
                <span className="text-xs font-mono text-neutral-500 dark:text-neutral-400 shrink-0">
                  5 outgoing edges
                </span>
              </div>

              {/* Call edges */}
              <div className="pl-4 border-l border-neutral-200 dark:border-neutral-800 space-y-2">
                {[
                  { name: 'dbConnect()', file: 'lib/mongodb.ts' },
                  { name: 'Project.find()', file: 'models/Project.ts' },
                  { name: 'sort() -> lean() -> map()', file: 'query pipeline' },
                ].map((edge) => (
                  <div
                    key={edge.name}
                    className="flex items-center justify-between px-3 py-2 rounded-md bg-white dark:bg-neutral-950/70 border border-neutral-200 dark:border-neutral-800/80 text-xs font-mono"
                  >
                    <div className="flex items-center gap-2 text-neutral-800 dark:text-neutral-200">
                      <span className="text-orange-500">→</span>
                      <span>{edge.name}</span>
                    </div>
                    <span className="text-neutral-500 text-[11px]">{edge.file}</span>
                  </div>
                ))}
              </div>

              {/* Automated PR Review Output */}
              <div className="p-3.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-medium text-neutral-800 dark:text-neutral-200">
                    <GitPullRequest className="w-3.5 h-3.5 text-orange-500" />
                    <span>PR #42 · Blast Radius Check</span>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[11px] font-mono text-emerald-600 dark:text-emerald-400">
                    <CheckCircle2 className="w-3 h-3" />
                    2 callers verified
                  </span>
                </div>
                <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
                  Modifying <code className="text-neutral-900 dark:text-neutral-200 font-mono">getProjects</code> impacts{' '}
                  <code className="text-neutral-900 dark:text-neutral-200 font-mono">GitHubProjectsPage</code> and{' '}
                  <code className="text-neutral-900 dark:text-neutral-200 font-mono">GET /api/projects</code>. No
                  breaking signature mismatches detected.
                </p>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
