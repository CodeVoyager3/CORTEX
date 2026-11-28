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

function AnimatedCallGraph({ reduced }: { reduced: boolean }) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  return (
    <div className="w-full overflow-x-auto scrollbar-hide">
      <svg
        viewBox="0 0 620 310"
        className="w-full min-w-[540px] h-auto select-none"
        role="img"
        aria-label="Interactive AST call graph for getProjects"
      >
        <defs>
          <linearGradient id="heroEdgeOrange" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#f97316" stopOpacity="0.85" />
            <stop offset="100%" stopColor="#fb923c" stopOpacity="0.55" />
          </linearGradient>
          <linearGradient id="heroEdgeCaller" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#737373" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#f97316" stopOpacity="0.85" />
          </linearGradient>
        </defs>

        {/* Caller -> Root Edges */}
        {CALLERS.map((caller, idx) => {
          const d = edgePath(
            caller.x + NODE_W,
            caller.y + NODE_H / 2,
            ROOT.x,
            ROOT.y + NODE_H / 2,
          );
          const active = hoveredId === caller.id || hoveredId === ROOT.id;
          return (
            <g key={`edge-${caller.id}`}>
              <motion.path
                d={d}
                fill="none"
                stroke="url(#heroEdgeCaller)"
                strokeWidth={active ? 2.2 : 1.5}
                initial={reduced ? undefined : { pathLength: 0, opacity: 0 }}
                animate={{ pathLength: 1, opacity: 1 }}
                transition={{ duration: 0.65, delay: 0.15 + idx * 0.1, ease: EASE }}
              />
              {!reduced && (
                <circle r="2.5" fill="#f97316">
                  <animateMotion dur={`${2.4 + idx * 0.4}s`} repeatCount="indefinite" path={d} />
                </circle>
              )}
            </g>
          );
        })}

        {/* Root -> Callee Edges */}
        {CALLEES.map((callee, idx) => {
          const d = edgePath(
            ROOT.x + ROOT_W,
            ROOT.y + NODE_H / 2,
            callee.x,
            callee.y + NODE_H / 2,
          );
          const active = hoveredId === callee.id || hoveredId === ROOT.id;
          return (
            <g key={`edge-${callee.id}`}>
              <motion.path
                d={d}
                fill="none"
                stroke="url(#heroEdgeOrange)"
                strokeWidth={active ? 2.2 : 1.5}
                initial={reduced ? undefined : { pathLength: 0, opacity: 0 }}
                animate={{ pathLength: 1, opacity: 1 }}
                transition={{ duration: 0.65, delay: 0.3 + idx * 0.08, ease: EASE }}
              />
              {!reduced && (
                <circle r="2.5" fill="#f97316">
                  <animateMotion dur={`${2.2 + idx * 0.3}s`} repeatCount="indefinite" path={d} />
                </circle>
              )}
            </g>
          );
        })}

        {/* Caller Nodes */}
        {CALLERS.map((caller, idx) => {
          const active = hoveredId === caller.id;
          return (
            <motion.g
              key={caller.id}
              onMouseEnter={() => setHoveredId(caller.id)}
              onMouseLeave={() => setHoveredId(null)}
              initial={reduced ? undefined : { opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.45, delay: 0.1 + idx * 0.08, ease: EASE }}
              className="cursor-pointer"
            >
              <rect
                x={caller.x}
                y={caller.y}
                width={NODE_W}
                height={NODE_H}
                rx={8}
                className={`fill-white dark:fill-neutral-950 transition-colors ${
                  active
                    ? 'stroke-orange-500'
                    : 'stroke-neutral-200 dark:stroke-neutral-800'
                }`}
                strokeWidth={active ? 1.5 : 1}
              />
              <text
                x={caller.x + 10}
                y={caller.y + 18}
                className="fill-neutral-900 dark:fill-neutral-100 text-[11px] font-mono font-semibold"
              >
                {caller.label}
              </text>
              <text
                x={caller.x + 10}
                y={caller.y + 33}
                className="fill-neutral-500 text-[9.5px] font-mono"
              >
                {caller.sub}
              </text>
            </motion.g>
          );
        })}

        {/* Root Node */}
        <motion.g
          onMouseEnter={() => setHoveredId(ROOT.id)}
          onMouseLeave={() => setHoveredId(null)}
          initial={reduced ? undefined : { opacity: 0, scale: 0.94 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.5, delay: 0.2, ease: EASE }}
          className="cursor-pointer"
        >
          <rect
            x={ROOT.x}
            y={ROOT.y}
            width={ROOT_W}
            height={NODE_H}
            rx={10}
            className="fill-white dark:fill-neutral-950 stroke-orange-500"
            strokeWidth={1.75}
          />
          <text
            x={ROOT.x + 12}
            y={ROOT.y + 19}
            className="fill-neutral-950 dark:fill-white text-[12px] font-mono font-bold"
          >
            {ROOT.label}
          </text>
          <text
            x={ROOT.x + 12}
            y={ROOT.y + 34}
            className="fill-orange-500 text-[10px] font-mono"
          >
            {ROOT.sub}
          </text>
        </motion.g>

        {/* Callee Nodes */}
        {CALLEES.map((callee, idx) => {
          const active = hoveredId === callee.id;
          return (
            <motion.g
              key={callee.id}
              onMouseEnter={() => setHoveredId(callee.id)}
              onMouseLeave={() => setHoveredId(null)}
              initial={reduced ? undefined : { opacity: 0, x: 8 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.45, delay: 0.25 + idx * 0.08, ease: EASE }}
              className="cursor-pointer"
            >
              <rect
                x={callee.x}
                y={callee.y}
                width={NODE_W}
                height={NODE_H}
                rx={8}
                className={`fill-white dark:fill-neutral-950 transition-colors ${
                  active
                    ? 'stroke-orange-500'
                    : 'stroke-neutral-200 dark:stroke-neutral-800'
                }`}
                strokeWidth={active ? 1.5 : 1}
              />
              <text
                x={callee.x + 10}
                y={callee.y + 18}
                className="fill-neutral-900 dark:fill-neutral-100 text-[11px] font-mono font-semibold"
              >
                {callee.label}
              </text>
              <text
                x={callee.x + 10}
                y={callee.y + 33}
                className="fill-neutral-500 text-[9.5px] font-mono"
              >
                {callee.sub}
              </text>
            </motion.g>
          );
        })}
      </svg>
    </div>
  );
}

/* ───────────────────────── Hero Section ───────────────────────── */

export default function HeroSection() {
  const router = useRouter();
  const reduced = Boolean(useReducedMotion());
  const [activeTab, setActiveTab] = useState<PreviewTab>('graph');
  const cardRef = useRef<HTMLDivElement>(null);

  const mouseX = useMotionValue(0.5);
  const mouseY = useMotionValue(0.5);
  const rotateX = useSpring(useTransform(mouseY, [0, 1], [3, -3]), { stiffness: 180, damping: 24 });
  const rotateY = useSpring(useTransform(mouseX, [0, 1], [-3, 3]), { stiffness: 180, damping: 24 });

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (reduced || !cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    mouseX.set((e.clientX - rect.left) / rect.width);
    mouseY.set((e.clientY - rect.top) / rect.height);
  };

  const handleMouseLeave = () => {
    mouseX.set(0.5);
    mouseY.set(0.5);
  };

  return (
    <section
      id="hero"
      className="relative w-full min-h-[calc(100svh-4rem)] flex flex-col justify-center bg-white dark:bg-neutral-950 text-neutral-950 dark:text-neutral-100 overflow-hidden transition-colors"
    >
      {/* Subtle developer dot-grid background */}
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.3] dark:opacity-[0.16]"
        style={{
          backgroundImage: 'radial-gradient(currentColor 1px, transparent 1px)',
          backgroundSize: '24px 24px',
          color: 'var(--border-strong)',
        }}
      />

      {/* Split Hero: 40% Copy (Left) / 60% Interactive Product Visual (Right) */}
      <div className="relative z-10 mx-auto w-full max-w-6xl px-5 sm:px-8 py-10 sm:py-16 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
        {/* Left 40% (5 cols): Outcome Headline + Benefit + CTAs + Proof */}
        <div className="lg:col-span-5 space-y-5 sm:space-y-6">
          <motion.div
            initial={reduced ? undefined : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: EASE }}
          >
            <AnimatedBadge
              status="info"
              size="sm"
              className="bg-neutral-100 dark:bg-neutral-900 border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300 font-mono rounded-md"
            >
              AST-Aware GraphRAG &amp; PR Review
            </AnimatedBadge>
          </motion.div>

          <motion.h1
            variants={reduced ? undefined : wordContainer}
            initial={reduced ? undefined : 'hidden'}
            animate="show"
            className="text-neutral-950 dark:text-white text-4xl sm:text-5xl font-semibold leading-[1.08] tracking-tight"
          >
            <Words text="Ship safer changes with your" />
            <Words text="AST call graph." className="text-orange-500" />
          </motion.h1>

          <motion.p
            initial={reduced ? undefined : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.35, ease: EASE }}
            className="text-neutral-600 dark:text-neutral-400 text-base sm:text-lg leading-relaxed max-w-md"
          >
            Trace symbol dependencies, query architecture in plain English, and catch
            breaking PR blast radius before merge.
          </motion.p>

          {/* Primary + Secondary CTAs — visible above fold on 375px mobile */}
          <motion.div
            initial={reduced ? undefined : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.45, ease: EASE }}
            className="flex flex-col sm:flex-row sm:items-center gap-3 pt-1"
          >
            <ExpandingArrowButton
              onClick={() => router.push('/login')}
              className="h-12 min-w-52 bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold rounded-full justify-center"
              accentClassName="bg-neutral-950/20 text-white"
            >
              Index a Repository
            </ExpandingArrowButton>
            <a
              href="#features"
              className="inline-flex items-center justify-center gap-2 bg-neutral-100 dark:bg-neutral-900 hover:bg-neutral-200/80 dark:hover:bg-neutral-800 border border-neutral-200 dark:border-neutral-800 text-neutral-800 dark:text-neutral-200 text-sm font-medium px-5 h-12 rounded-full transition-colors"
            >
              See How It Works
              <ArrowRightDuotone className="w-4 h-4" />
            </a>
          </motion.div>

          {/* Grounded technical proof bar */}
          <motion.div
            initial={reduced ? undefined : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.6, delay: 0.55 }}
            className="pt-4 border-t border-neutral-200 dark:border-neutral-800/80 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-mono text-neutral-500 dark:text-neutral-400"
          >
            <span className="inline-flex items-center gap-1.5">
              <ZapDuotone className="w-3.5 h-3.5 text-orange-500" />
              Tree-sitter AST
            </span>
            <span>·</span>
            <span>PostgreSQL + Prisma</span>
            <span>·</span>
            <span>Pinecone</span>
            <span>·</span>
            <span>BullMQ</span>
          </motion.div>
        </div>

        {/* Right 60% (7 cols): Interactive Product Visual */}
        <motion.div
          ref={cardRef}
          onMouseMove={handleMouseMove}
          onMouseLeave={handleMouseLeave}
          style={reduced ? undefined : { rotateX, rotateY, transformPerspective: 1200 }}
          initial={reduced ? undefined : { opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, delay: 0.2, ease: EASE }}
          className="lg:col-span-7"
        >
          <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/90 overflow-hidden shadow-lg">
            {/* Window Header + beUI Segment Tabs */}
            <div className="px-4 py-3 border-b border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950/80 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-mono text-neutral-600 dark:text-neutral-400">
                <TerminalDuotone className="w-3.5 h-3.5 text-orange-500" />
                <span>CodeVoyager3/portfolio</span>
              </div>

              <Tabs
                value={activeTab}
                onValueChange={(v) => setActiveTab(v as PreviewTab)}
                variant="segment"
              >
                <TabsList className="bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800">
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

            {/* Interactive Tab Surface */}
            <div className="p-5 min-h-[320px] flex flex-col justify-between">
              {activeTab === 'graph' && <AnimatedCallGraph reduced={reduced} />}

              {activeTab === 'pr' && (
                <div className="space-y-4 my-auto">
                  <div className="p-4 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                        <GitCommitHorizontalDuotone className="w-4 h-4 text-orange-500" />
                        <span>PR #42 · Automated Blast Radius</span>
                      </div>
                      <span className="inline-flex items-center gap-1 text-xs font-mono text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded">
                        <CircleCheckDuotone className="w-3.5 h-3.5" />
                        2 callers checked
                      </span>
                    </div>
                    <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
                      BullMQ review worker traced downstream impact of{' '}
                      <code className="font-mono text-neutral-900 dark:text-neutral-200">
                        getProjects()
                      </code>{' '}
                      across indexed files:
                    </p>
                    <div className="space-y-1.5 font-mono text-xs">
                      <div className="px-3 py-2 rounded bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300 flex items-center gap-2">
                        <GitBranchDuotone className="w-3.5 h-3.5 text-orange-500" />
                        <span>app/(admin)/admin/github/page.tsx — GitHubProjectsPage</span>
                      </div>
                      <div className="px-3 py-2 rounded bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300 flex items-center gap-2">
                        <GitBranchDuotone className="w-3.5 h-3.5 text-orange-500" />
                        <span>app/api/projects/route.ts — GET handler</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'ast' && (
                <CodeBlock
                  language="typescript"
                  filename="CodeChunk · PostgreSQL"
                  code={astPreviewCode}
                />
              )}

              {/* Footer telemetry strip */}
              <div className="mt-4 pt-3 border-t border-neutral-200 dark:border-neutral-800 flex items-center justify-between text-[11px] font-mono text-neutral-500 dark:text-neutral-400">
                <span>Indexed: 92 files · 195 chunks · 1,883 edges</span>
                <span className="text-orange-500">Live AST Index</span>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
