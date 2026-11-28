'use client';

import React, { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowRightDuotone,
  CircleCheckDuotone,
  GitBranchDuotone,
  GitCommitHorizontalDuotone,
  TerminalDuotone,
  ZapDuotone,
} from '@/components/ui/rune-icons';
import {
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
  type Variants,
} from 'motion/react';
import { AnimatedBadge } from '@/components/motion/animated-badge';
import { ExpandingArrowButton } from '@/components/motion/expanding-arrow-button';
import { Tabs, TabsList, TabsTrigger } from '@/components/motion/tabs';
import { CodeBlock } from '@/components/ui/code-block';

type PreviewTab = 'graph' | 'pr' | 'ast';

const astPreviewCode = `// Extracted by Tree-sitter AST worker
{
  symbolName: "getProjects",
  nodeType: "function",
  filePath: "app/(admin)/admin/github/page.tsx",
  calledBy: ["dbConnect", "find", "sort", "lean", "map"],
  imports: ["@/lib/mongodb", "@/models/Project"]
}`;

const EASE = [0.16, 1, 0.3, 1] as const;

/* ───────────────────────── Headline word reveal ───────────────────────── */

const wordContainer: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.06, delayChildren: 0.1 } },
};
const wordItem: Variants = {
  hidden: { opacity: 0, y: 24, filter: 'blur(8px)' },
  show: {
    opacity: 1,
    y: 0,
    filter: 'blur(0px)',
    transition: { duration: 0.7, ease: EASE },
  },
};

function Words({ text, className }: { text: string; className?: string }) {
  return (
    <>
      {text.split(' ').map((w, i) => (
        <motion.span
          key={`${w}-${i}`}
          variants={wordItem}
          className={`inline-block ${className ?? ''}`}
        >
          {w}&nbsp;
        </motion.span>
      ))}
    </>
  );
}

/* ───────────────────────── Animated call graph (SVG) ───────────────────────── */

type GNode = { id: string; x: number; y: number; label: string; sub: string };

const CALLERS: GNode[] = [
  { id: 'c1', x: 20, y: 92, label: 'GitHubProjectsPage', sub: 'admin/github/page.tsx' },
  { id: 'c2', x: 20, y: 216, label: 'GET /api/projects', sub: 'api/projects/route.ts' },
];
const ROOT = { id: 'root', x: 232, y: 154, label: 'getProjects()', sub: '5 edges' };
const CALLEES: GNode[] = [
  { id: 'e1', x: 448, y: 28, label: 'dbConnect()', sub: 'lib/mongodb.ts' },
  { id: 'e2', x: 448, y: 100, label: 'Project.find()', sub: 'models/Project.ts' },
  { id: 'e3', x: 448, y: 172, label: 'sort()', sub: 'mongoose query' },
  { id: 'e4', x: 448, y: 244, label: 'lean() → map()', sub: 'serialization' },
];

const NODE_W = 150;
const NODE_H = 44;
const ROOT_W = 164;

function edgePath(x1: number, y1: number, x2: number, y2: number) {
  const mx = (x1 + x2) / 2;
  return `M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`;
}

function CallGraph({ reduced }: { reduced: boolean }) {
  const rootMidY = ROOT.y + NODE_H / 2;
  const edges: { id: string; d: string; delay: number; accent: boolean }[] = [
    ...CALLERS.map((c, i) => ({
      id: `p-${c.id}`,
      d: edgePath(c.x + NODE_W, c.y + NODE_H / 2, ROOT.x, rootMidY),
      delay: i * 0.5,
      accent: false,
    })),
    ...CALLEES.map((c, i) => ({
      id: `p-${c.id}`,
      d: edgePath(ROOT.x + ROOT_W, rootMidY, c.x, c.y + NODE_H / 2),
      delay: 0.3 + i * 0.35,
      accent: true,
    })),
  ];

  return (
    <svg
      viewBox="0 0 620 316"
      className="w-full h-auto select-none"
      role="img"
      aria-label="Call graph of getProjects showing two callers and four callees"
    >
      <defs>
        <linearGradient id="cx-edge" x1="0" x2="1">
          <stop offset="0" stopColor="#f97316" stopOpacity="0.15" />
          <stop offset="1" stopColor="#fb923c" stopOpacity="0.9" />
        </linearGradient>
        <radialGradient id="cx-root-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="#f97316" stopOpacity="0.45" />
          <stop offset="1" stopColor="#f97316" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* column captions */}
      {[
        { x: 20, t: 'CALLERS' },
        { x: 232, t: 'SYMBOL' },
        { x: 448, t: 'CALLEES' },
      ].map((c) => (
        <text
          key={c.t}
          x={c.x}
          y={10}
          className="fill-neutral-400 dark:fill-neutral-600"
          style={{ fontSize: 9, letterSpacing: '0.14em' }}
          fontFamily="var(--font-mono), monospace"
        >
          {c.t}
        </text>
      ))}

      {/* edges */}
      {edges.map((e) => (
        <g key={e.id}>
          <path
            id={e.id}
            d={e.d}
            fill="none"
            stroke={e.accent ? 'url(#cx-edge)' : 'currentColor'}
            strokeWidth={1.4}
            className={e.accent ? '' : 'text-neutral-300 dark:text-neutral-700'}
            strokeDasharray={e.accent ? undefined : '3 5'}
          />
          {!reduced && (
            <circle r={3} fill="#fb923c" style={{ filter: 'drop-shadow(0 0 4px #f97316)' }}>
              <animateMotion
                dur="2.8s"
                begin={`${e.delay}s`}
                repeatCount="indefinite"
                keyPoints="0;1"
                keyTimes="0;1"
                calcMode="linear"
              >
                <mpath href={`#${e.id}`} />
              </animateMotion>
              <animate
                attributeName="opacity"
                values="0;1;1;0"
                keyTimes="0;0.15;0.85;1"
                dur="2.8s"
                begin={`${e.delay}s`}
                repeatCount="indefinite"
              />
            </circle>
          )}
        </g>
      ))}

      {/* root glow */}
      <ellipse
        cx={ROOT.x + ROOT_W / 2}
        cy={rootMidY}
        rx={130}
        ry={70}
        fill="url(#cx-root-glow)"
      />

      {/* callers */}
      {CALLERS.map((n) => (
        <Node key={n.id} n={n} w={NODE_W} muted />
      ))}

      {/* root */}
      <g>
        <rect
          x={ROOT.x}
          y={ROOT.y}
          width={ROOT_W}
          height={NODE_H}
          rx={10}
          className="fill-white dark:fill-neutral-950"
          stroke="#f97316"
          strokeWidth={1.5}
        />
        <rect
          x={ROOT.x}
          y={ROOT.y}
          width={ROOT_W}
          height={NODE_H}
          rx={10}
          fill="#f97316"
          fillOpacity={0.08}
        />
        <text
          x={ROOT.x + 14}
          y={ROOT.y + 19}
          className="fill-neutral-950 dark:fill-white"
          style={{ fontSize: 13, fontWeight: 600 }}
          fontFamily="var(--font-mono), monospace"
        >
          {ROOT.label}
        </text>
        <text
          x={ROOT.x + 14}
          y={ROOT.y + 34}
          fill="#fb923c"
          style={{ fontSize: 10 }}
          fontFamily="var(--font-mono), monospace"
        >
          FUNCTION · {ROOT.sub}
        </text>
        {!reduced && (
          <rect
            x={ROOT.x}
            y={ROOT.y}
            width={ROOT_W}
            height={NODE_H}
            rx={10}
            fill="none"
            stroke="#f97316"
            strokeWidth={1}
          >
            <animate
              attributeName="opacity"
              values="0.7;0"
              dur="2.4s"
              repeatCount="indefinite"
            />
            <animate
              attributeName="stroke-width"
              values="1;9"
              dur="2.4s"
              repeatCount="indefinite"
            />
          </rect>
        )}
      </g>

      {/* callees */}
      {CALLEES.map((n) => (
        <Node key={n.id} n={n} w={NODE_W} />
      ))}
    </svg>
  );
}

function Node({ n, w, muted }: { n: GNode; w: number; muted?: boolean }) {
  return (
    <g>
      <rect
        x={n.x}
        y={n.y}
        width={w}
        height={NODE_H}
        rx={9}
        className="fill-white dark:fill-neutral-900/90 stroke-neutral-200 dark:stroke-neutral-800"
        strokeWidth={1}
      />
      <circle
        cx={n.x + 14}
        cy={n.y + NODE_H / 2}
        r={3}
        fill={muted ? '#a3a3a3' : '#f97316'}
      />
      <text
        x={n.x + 26}
        y={n.y + 19}
        className="fill-neutral-900 dark:fill-neutral-100"
        style={{ fontSize: 12, fontWeight: 500 }}
        fontFamily="var(--font-mono), monospace"
      >
        {n.label}
      </text>
      <text
        x={n.x + 26}
        y={n.y + 34}
        className="fill-neutral-500"
        style={{ fontSize: 9.5 }}
        fontFamily="var(--font-mono), monospace"
      >
        {n.sub}
      </text>
    </g>
  );
}

/* ───────────────────────── Backdrop ───────────────────────── */

function Backdrop() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      {/* engineering grid, masked to fade out toward edges */}
      <div
        className="absolute inset-0 opacity-[0.55] dark:opacity-[0.35]"
        style={{
          backgroundImage:
            'linear-gradient(to right, var(--border) 1px, transparent 1px), linear-gradient(to bottom, var(--border) 1px, transparent 1px)',
          backgroundSize: '56px 56px',
          maskImage:
            'radial-gradient(ellipse 80% 70% at 60% 40%, #000 20%, transparent 75%)',
          WebkitMaskImage:
            'radial-gradient(ellipse 80% 70% at 60% 40%, #000 20%, transparent 75%)',
        }}
      />
      {/* aurora blobs */}
      <div
        className="absolute -top-32 right-[8%] h-[480px] w-[480px] rounded-full blur-[120px] animate-cortex-aurora"
        style={{ background: 'radial-gradient(circle, rgba(249,115,22,0.38), transparent 70%)' }}
      />
      <div
        className="absolute top-1/2 -left-24 h-[360px] w-[360px] rounded-full blur-[110px] animate-cortex-aurora"
        style={{
          background: 'radial-gradient(circle, rgba(251,146,60,0.18), transparent 70%)',
          animationDelay: '-6s',
        }}
      />
      {/* top hairline glow */}
      <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-orange-500/60 to-transparent" />
      {/* bottom fade into next section */}
      <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-white dark:from-neutral-950 to-transparent" />
    </div>
  );
}

/* ───────────────────────── Hero ───────────────────────── */

const STACK = [
  'Tree-sitter AST',
  'PostgreSQL + Prisma',
  'Pinecone',
  'BullMQ',
  'TypeScript',
  'Python',
  'Go',
  'Java',
  'Rust',
];

export default function HeroSection() {
  const router = useRouter();
  const reduced = !!useReducedMotion();
  const [activeTab, setActiveTab] = useState<PreviewTab>('graph');

  /* 3D tilt on the product window */
  const frameRef = useRef<HTMLDivElement>(null);
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const rotY = useSpring(useTransform(mx, [-0.5, 0.5], [-5, 5]), { stiffness: 120, damping: 18 });
  const rotX = useSpring(useTransform(my, [-0.5, 0.5], [4, -4]), { stiffness: 120, damping: 18 });

  const onMove = (e: React.PointerEvent) => {
    if (reduced || e.pointerType !== 'mouse' || !frameRef.current) return;
    const r = frameRef.current.getBoundingClientRect();
    mx.set((e.clientX - r.left) / r.width - 0.5);
    my.set((e.clientY - r.top) / r.height - 0.5);
  };
  const onLeave = () => {
    mx.set(0);
    my.set(0);
  };

  return (
    <section
      id="hero"
      className="relative w-full min-h-[calc(100svh-4rem)] flex flex-col justify-center bg-white dark:bg-neutral-950 text-neutral-950 dark:text-neutral-100 overflow-hidden transition-colors"
    >
      <Backdrop />

      {/* Architectural vertical margin rails sitting on top of the full-width backdrop */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-[5] px-4 sm:px-8 lg:px-14">
        <div className="mx-auto h-full max-w-6xl border-x border-neutral-200 dark:border-neutral-800/80" />
      </div>

      <div className="relative z-10 w-full px-4 sm:px-8 lg:px-14">
        <div className="mx-auto w-full max-w-6xl px-5 sm:px-8 pt-12 sm:pt-16 lg:pt-20 pb-8 grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-8 items-center">
        {/* ─────────── Copy ─────────── */}
        <div className="lg:col-span-5 space-y-6 sm:space-y-7">
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: EASE }}
            className="flex"
          >
            <AnimatedBadge
              status="info"
              size="sm"
              className="relative bg-orange-500/[0.07] border-orange-500/25 text-neutral-700 dark:text-neutral-200 font-mono rounded-full pl-2.5"
            >
              <span className="relative mr-2 inline-flex h-1.5 w-1.5">
                <span className="absolute inline-flex h-full w-full rounded-full bg-orange-500 opacity-70 animate-ping" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-orange-500" />
              </span>
              AST-Aware GraphRAG &amp; PR Review
            </AnimatedBadge>
          </motion.div>

          <motion.h1
            variants={wordContainer}
            initial="hidden"
            animate="show"
            className="text-neutral-950 dark:text-white text-[2.6rem] sm:text-5xl lg:text-[3.4rem] font-semibold leading-[1.04] tracking-[-0.035em] text-balance"
          >
            <Words text="Ship safer changes with your" />
            <motion.span
              variants={wordItem}
              className="inline-block bg-gradient-to-r from-orange-500 via-amber-400 to-orange-500 bg-[length:200%_auto] bg-clip-text text-transparent animate-cortex-shine"
            >
              AST call graph.
            </motion.span>
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.55, ease: EASE }}
            className="text-neutral-600 dark:text-neutral-400 text-base sm:text-lg leading-relaxed max-w-md"
          >
            Trace symbol dependencies, query architecture in plain English, and catch
            breaking PR blast radius <span className="text-neutral-900 dark:text-neutral-200">before merge.</span>
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.7, ease: EASE }}
            className="flex flex-col sm:flex-row sm:items-center gap-3 pt-1"
          >
            <div className="relative group">
              <div
                aria-hidden
                className="absolute -inset-1 rounded-full bg-orange-500/40 blur-xl opacity-60 group-hover:opacity-100 transition-opacity"
              />
              <ExpandingArrowButton
                onClick={() => router.push('/login')}
                className="relative h-12 min-w-52 w-full sm:w-auto bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold rounded-full justify-center shadow-[0_8px_30px_-8px_rgba(249,115,22,0.8)]"
                accentClassName="bg-neutral-950/20 text-white"
              >
                Index a Repository
              </ExpandingArrowButton>
            </div>
            <a
              href="#features"
              className="inline-flex items-center justify-center gap-2 bg-neutral-100/80 dark:bg-white/[0.04] backdrop-blur hover:bg-neutral-200/80 dark:hover:bg-white/[0.08] border border-neutral-200 dark:border-white/10 text-neutral-800 dark:text-neutral-200 text-sm font-medium px-5 h-12 rounded-full transition-colors whitespace-nowrap"
            >
              See How It Works
              <ArrowRightDuotone className="w-4 h-4" />
            </a>
          </motion.div>

          {/* proof stats */}
          <motion.dl
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.8, delay: 0.9 }}
            className="grid grid-cols-3 gap-4 pt-6 border-t border-neutral-200 dark:border-white/10 max-w-md"
          >
            {[
              { k: '6', v: 'AST languages' },
              { k: '1,883', v: 'edges indexed' },
              { k: '0', v: 'hallucinated callers' },
            ].map((s) => (
              <div key={s.v}>
                <dt className="text-2xl font-semibold tracking-tight text-neutral-950 dark:text-white tabular-nums">
                  {s.k}
                </dt>
                <dd className="mt-0.5 text-[11px] font-mono leading-tight text-neutral-500">
                  {s.v}
                </dd>
              </div>
            ))}
          </motion.dl>
        </div>

        {/* ─────────── Product visual ─────────── */}
        <motion.div
          className="lg:col-span-7 relative [perspective:1400px]"
          initial={{ opacity: 0, y: 28, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.9, delay: 0.25, ease: EASE }}
          onPointerMove={onMove}
          onPointerLeave={onLeave}
        >
          {/* glow plate */}
          <div
            aria-hidden
            className="absolute -inset-6 rounded-[2rem] bg-gradient-to-br from-orange-500/25 via-transparent to-amber-400/10 blur-2xl"
          />

          <motion.div
            ref={frameRef}
            style={reduced ? undefined : { rotateX: rotX, rotateY: rotY, transformStyle: 'preserve-3d' }}
            className="relative"
          >
            {/* gradient border shell */}
            <div className="relative rounded-2xl p-px bg-gradient-to-b from-neutral-200 via-neutral-200 to-neutral-100 dark:from-white/25 dark:via-white/10 dark:to-white/5 shadow-[0_30px_80px_-30px_rgba(0,0,0,0.5)]">
              <div className="rounded-[15px] bg-white/90 dark:bg-neutral-950/90 backdrop-blur-xl overflow-hidden">
                {/* Window chrome */}
                <div className="px-4 py-3 border-b border-neutral-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex gap-1.5" aria-hidden>
                      <span className="h-2.5 w-2.5 rounded-full bg-neutral-300 dark:bg-white/15" />
                      <span className="h-2.5 w-2.5 rounded-full bg-neutral-300 dark:bg-white/15" />
                      <span className="h-2.5 w-2.5 rounded-full bg-neutral-300 dark:bg-white/15" />
                    </div>
                    <div className="flex items-center gap-2 text-xs font-mono text-neutral-600 dark:text-neutral-400">
                      <TerminalDuotone className="w-3.5 h-3.5 text-orange-500" />
                      <span>CodeVoyager3/portfolio</span>
                    </div>
                  </div>

                  <Tabs
                    value={activeTab}
                    onValueChange={(v) => setActiveTab(v as PreviewTab)}
                    variant="segment"
                  >
                    <TabsList className="bg-neutral-100 dark:bg-white/[0.04] border border-neutral-200 dark:border-white/10">
                      <TabsTrigger value="graph" className="text-xs px-2.5 py-1">
                        Call Graph
                      </TabsTrigger>
                      <TabsTrigger value="pr" className="text-xs px-2.5 py-1">
                        PR Review
                      </TabsTrigger>
                      <TabsTrigger value="ast" className="text-xs px-2.5 py-1">
                        AST Chunk
                      </TabsTrigger>
                    </TabsList>
                  </Tabs>
                </div>

                {/* Surface */}
                <div className="relative p-5 min-h-[372px] flex flex-col justify-between">
                  {/* faint dot grid inside the window */}
                  <div
                    aria-hidden
                    className="absolute inset-0 opacity-[0.35] dark:opacity-[0.18] pointer-events-none"
                    style={{
                      backgroundImage: 'radial-gradient(currentColor 1px, transparent 1px)',
                      backgroundSize: '18px 18px',
                      color: 'var(--border-strong)',
                    }}
                  />

                  <div className="relative">
                    {activeTab === 'graph' && (
                      <motion.div
                        key="graph"
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.35, ease: EASE }}
                      >
                        <CallGraph reduced={reduced} />
                      </motion.div>
                    )}

                    {activeTab === 'pr' && (
                      <motion.div
                        key="pr"
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.35, ease: EASE }}
                        className="p-4 rounded-xl bg-white dark:bg-neutral-900/80 border border-neutral-200 dark:border-white/10 space-y-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                            <GitCommitHorizontalDuotone className="w-4 h-4 text-orange-500" />
                            <span>PR #42 · Automated Blast Radius</span>
                          </div>
                          <span className="inline-flex items-center gap-1 text-xs font-mono text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded-full">
                            <CircleCheckDuotone className="w-3.5 h-3.5" />
                            2 callers checked
                          </span>
                        </div>
                        <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
                          BullMQ review worker traced downstream impact of{' '}
                          <code className="font-mono text-orange-600 dark:text-orange-400">
                            getProjects()
                          </code>{' '}
                          across indexed files:
                        </p>
                        <div className="space-y-2 font-mono text-xs">
                          {[
                            ['app/(admin)/admin/github/page.tsx', 'GitHubProjectsPage', 'direct'],
                            ['app/api/projects/route.ts', 'GET handler', 'direct'],
                          ].map(([file, sym, tag]) => (
                            <div
                              key={file}
                              className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg bg-neutral-50 dark:bg-white/[0.03] border border-neutral-200 dark:border-white/10"
                            >
                              <div className="min-w-0">
                                <div className="truncate text-neutral-800 dark:text-neutral-200">
                                  {sym}
                                </div>
                                <div className="truncate text-[11px] text-neutral-500">{file}</div>
                              </div>
                              <span className="shrink-0 text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-orange-500/10 text-orange-600 dark:text-orange-400 border border-orange-500/25">
                                {tag}
                              </span>
                            </div>
                          ))}
                        </div>
                      </motion.div>
                    )}

                    {activeTab === 'ast' && (
                      <motion.div
                        key="ast"
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.35, ease: EASE }}
                      >
                        <CodeBlock
                          language="typescript"
                          filename="CodeChunk · PostgreSQL"
                          code={astPreviewCode}
                        />
                      </motion.div>
                    )}
                  </div>

                  {/* Telemetry */}
                  <div className="relative mt-5 pt-3 border-t border-neutral-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-neutral-500 dark:text-neutral-400">
                    <span>Indexed: 92 files · 195 chunks · 1,883 edges</span>
                    <span className="inline-flex items-center gap-1.5 text-orange-500">
                      <span className="relative flex h-1.5 w-1.5">
                        <span className="absolute inline-flex h-full w-full rounded-full bg-orange-500 opacity-70 animate-ping" />
                        <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-orange-500" />
                      </span>
                      Live AST Index
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Floating chips (desktop only) */}
            <motion.div
              initial={{ opacity: 0, x: -16 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.7, delay: 1.1, ease: EASE }}
              style={reduced ? undefined : { transform: 'translateZ(60px)' }}
              className="hidden lg:flex absolute -left-10 -bottom-5 items-center gap-2.5 rounded-xl border border-neutral-200 dark:border-white/15 bg-white/90 dark:bg-neutral-900/85 backdrop-blur-xl px-3.5 py-2.5 shadow-xl animate-cortex-float"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-500">
                <CircleCheckDuotone className="w-4 h-4" />
              </span>
              <div className="leading-tight">
                <p className="text-xs font-semibold text-neutral-900 dark:text-white">
                  Blast radius: 2 callers
                </p>
                <p className="text-[10px] font-mono text-neutral-500">verified against AST</p>
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.7, delay: 1.3, ease: EASE }}
              style={reduced ? undefined : { transform: 'translateZ(80px)' }}
              className="hidden lg:flex absolute -right-5 -top-5 items-center gap-2.5 rounded-xl border border-orange-500/30 bg-white/90 dark:bg-neutral-900/85 backdrop-blur-xl px-3.5 py-2.5 shadow-xl animate-cortex-float [animation-delay:-3s]"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-orange-500/15 text-orange-500">
                <GitBranchDuotone className="w-4 h-4" />
              </span>
              <div className="leading-tight">
                <p className="text-xs font-semibold text-neutral-900 dark:text-white">
                  1,883 call edges
                </p>
                <p className="text-[10px] font-mono text-neutral-500">resolved in PostgreSQL</p>
              </div>
            </motion.div>
          </motion.div>
        </motion.div>
        </div>
      </div>

      {/* ─────────── Stack marquee ─────────── */}
      <div className="relative z-10 mt-6 border-t border-neutral-200 dark:border-white/10 py-4 overflow-hidden [mask-image:linear-gradient(to_right,transparent,#000_12%,#000_88%,transparent)]">
        <div className="flex w-max gap-10 animate-cortex-marquee text-xs font-mono text-neutral-500 dark:text-neutral-400">
          {[...STACK, ...STACK].map((s, i) => (
            <span key={`${s}-${i}`} className="inline-flex items-center gap-2 whitespace-nowrap">
              <ZapDuotone className="w-3 h-3 text-orange-500/80" />
              {s}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}