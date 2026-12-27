'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { X } from 'lucide-react';
import { TicketButton, RollText } from './primitives';
import {
  BlueprintProblemSection,
  PROBLEM_TASKS,
  PROBLEM_TASK_COUNT,
  type ProblemState,
} from './blueprint-problem';

gsap.registerPlugin(ScrollTrigger);

type GraphNodeId = 'root' | 'rule' | 'h1a' | 'h1b' | 'h2a' | 'h2b';

interface GraphNodeSpec {
  id: GraphNodeId;
  col: 0 | 1;
  row: 0 | 1 | 2;
  tag: string;
  compactTag: string;
  title: string;
  subtitle: string;
  compactSubtitle: string;
  variant: 'root' | 'hop1' | 'hop2' | 'rule';
}

interface GraphEdgeSpec {
  from: GraphNodeId;
  to: GraphNodeId;
  fromPort: 'bottom' | 'bottomRight' | 'right';
  toPort: 'top' | 'left';
  kind: 'direct' | 'transitive' | 'rule';
  speed: number;
  phase: number;
}

const BLAST_GRAPH_NODES: GraphNodeSpec[] = [
  {
    id: 'root',
    col: 0,
    row: 0,
    tag: 'HOP 0 · CHANGED',
    compactTag: 'HOP 0 · CHANGED',
    title: 'calculateBlastRadius()',
    subtitle: 'blastRadius.service.ts:68',
    compactSubtitle: 'blastRadius.svc.ts:68',
    variant: 'root',
  },
  {
    id: 'rule',
    col: 1,
    row: 0,
    tag: 'BASE RULE',
    compactTag: 'BASE RULE',
    title: '.cortexrc.json @ main',
    subtitle: '0 violations · verified',
    compactSubtitle: '0 violations · ok',
    variant: 'rule',
  },
  {
    id: 'h1a',
    col: 0,
    row: 1,
    tag: 'HOP 1 · DIRECT',
    compactTag: 'HOP 1 · DIRECT',
    title: 'runPullRequestReview()',
    subtitle: 'review.service.ts:214',
    compactSubtitle: 'review.service.ts:214',
    variant: 'hop1',
  },
  {
    id: 'h1b',
    col: 1,
    row: 1,
    tag: 'HOP 1 · DIRECT',
    compactTag: 'HOP 1 · DIRECT',
    title: 'getDependencies()',
    subtitle: 'dependencies.controller.ts:180',
    compactSubtitle: 'deps.controller.ts:180',
    variant: 'hop1',
  },
  {
    id: 'h2a',
    col: 0,
    row: 2,
    tag: 'HOP 2 · TRANSITIVE',
    compactTag: 'HOP 2 · TRANSITIVE',
    title: 'processReviewJob()',
    subtitle: 'review.worker.ts:47',
    compactSubtitle: 'review.worker.ts:47',
    variant: 'hop2',
  },
  {
    id: 'h2b',
    col: 1,
    row: 2,
    tag: 'HOP 2 · TRANSITIVE',
    compactTag: 'HOP 2 · TRANSITIVE',
    title: 'postPrComment()',
    subtitle: 'github/client.ts:92',
    compactSubtitle: 'github/client.ts:92',
    variant: 'hop2',
  },
];

const BLAST_GRAPH_EDGES: GraphEdgeSpec[] = [
  { from: 'root', to: 'rule', fromPort: 'right', toPort: 'left', kind: 'rule', speed: 0.42, phase: 0.1 },
  { from: 'root', to: 'h1a', fromPort: 'bottom', toPort: 'top', kind: 'direct', speed: 0.56, phase: 0.0 },
  { from: 'root', to: 'h1b', fromPort: 'bottomRight', toPort: 'top', kind: 'direct', speed: 0.48, phase: 0.35 },
  { from: 'h1a', to: 'h2a', fromPort: 'bottom', toPort: 'top', kind: 'transitive', speed: 0.52, phase: 0.55 },
  { from: 'h1a', to: 'h2b', fromPort: 'bottomRight', toPort: 'top', kind: 'transitive', speed: 0.44, phase: 0.78 },
];

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function evalCubic(
  p0: { x: number; y: number },
  p1: { x: number; y: number },
  p2: { x: number; y: number },
  p3: { x: number; y: number },
  u: number,
) {
  const mu = 1 - u;
  const mu2 = mu * mu;
  const mu3 = mu2 * mu;
  const u2 = u * u;
  const u3 = u2 * u;
  return {
    x: mu3 * p0.x + 3 * mu2 * u * p1.x + 3 * mu * u2 * p2.x + u3 * p3.x,
    y: mu3 * p0.y + 3 * mu2 * u * p1.y + 3 * mu * u2 * p2.y + u3 * p3.y,
  };
}

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number) {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let clipped = text;
  while (clipped.length > 4 && ctx.measureText(`${clipped}…`).width > maxWidth) {
    clipped = clipped.slice(0, -1);
  }
  return `${clipped}…`;
}

const VORTEX_RINGS = [
  { id: 'vr-1', r: 120, dir: 1, fontSize: 12, opacity: 0.44, text: 'CORTEX · TS-MORPH · 3-HOP · PR GUARD · ' },
  { id: 'vr-2', r: 192, dir: -1, fontSize: 14.5, opacity: 0.58, text: 'PR IMPACT GUARD · .CORTEXRC.JSON · TS-MORPH · ' },
  { id: 'vr-3', r: 274, dir: 1, fontSize: 17.5, opacity: 0.72, text: 'BASE-BRANCH RULES · NO BARE-NAME FALLBACK · ' },
  { id: 'vr-4', r: 364, dir: -1, fontSize: 21, opacity: 0.86, text: 'CORTEX PR IMPACT GUARD · TS-MORPH · 3-HOP · ' },
  { id: 'vr-5', r: 462, dir: 1, fontSize: 25, opacity: 0.94, text: 'BLAST RADIUS VERIFIED · POSTGRESQL 16 · PG-BOSS · ' },
  { id: 'vr-6', r: 572, dir: -1, fontSize: 29, opacity: 1, text: 'CORTEX · PR IMPACT GUARD · .CORTEXRC.JSON · ' },
];

const DEMO_STEPS = [
  {
    code: '01 / WEBHOOK',
    title: 'HMAC-verified pull_request event received',
    lines: [
      'POST /webhook  x-github-event: pull_request (synchronize)',
      'signature verified against rawBody bytes',
      'pg-boss.send("review-queue", { prNumber: 42 }) -> 202 Accepted',
    ],
  },
  {
    code: '02 / DIFF SNAPSHOT',
    title: 'Base & head files fetched (not stale index)',
    lines: [
      'parseDiffBaseAndHeadHunks(diff) -> 2 TS files, 1 README ignored',
      'modified symbol: calculateBlastRadius (blastRadius.service.ts:68)',
      'non-code files excluded from fallback matcher',
    ],
  },
  {
    code: '03 / 3-HOP WALK',
    title: 'ts-morph SymbolEdge graph traversed in Postgres',
    lines: [
      'hop 1: review.service.ts:214          (via calculateBlastRadius)',
      'hop 1: dependencies.controller.ts:180 (via calculateBlastRadius)',
      'hop 2: review.worker.ts:47            (via runPullRequestReview)',
      'rule check (.cortexrc.json @ main): PASS · 0 violations',
    ],
  },
  {
    code: '04 / VERDICT',
    title: 'Single sticky GitHub PR comment updated in place',
    lines: [
      'riskScore: 74 / 100 (12*3 + 6*2 + 3*0 + 4*4 + 10*1)',
      'persisted PRReview + headSha + blastRadius JSON',
      'comment updated in place on PR #42 (no duplicate thread)',
    ],
  },
];

function WatchDemoDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [calibrating, setCalibrating] = useState(true);
  const [stepIdx, setStepIdx] = useState(0);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    const bootTimer = window.setTimeout(() => setCalibrating(false), 450);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.clearTimeout(bootTimer);
    };
  }, [open, onClose]);

  useEffect(() => {
    if (!open || calibrating) return;
    const timer = window.setInterval(() => {
      setStepIdx((prev) => (prev + 1) % DEMO_STEPS.length);
    }, 2800);
    return () => window.clearInterval(timer);
  }, [open, calibrating]);

  if (!open) return null;
  const step = DEMO_STEPS[stepIdx] ?? DEMO_STEPS[0]!;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="CORTEX PR #42 walkthrough"
      className="fixed inset-0 z-[90] bg-black text-[#F1EEE7] flex flex-col justify-between p-6 sm:p-10"
    >
      {/* Top-right square X + CLOSE matching reference watch-reel-open.png */}
      <div className="flex items-start justify-between gap-4">
        <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#8E8C84]">
          CORTEX · EXAMPLE PR #42 WALKTHROUGH
        </span>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close walkthrough"
          className="ca-focus flex flex-col items-end gap-1.5 cursor-pointer group"
        >
          <span className="size-11 rounded-[3px] bg-[#F1EEE7] text-[#191919] inline-flex items-center justify-center group-hover:bg-white transition-colors">
            <X className="w-4 h-4" />
          </span>
          <span className="px-2 py-0.5 rounded-[2px] bg-[#DEDEDE] text-[#232323] font-mono text-[10px] uppercase tracking-[0.08em]">
            CLOSE
          </span>
        </button>
      </div>

      {/* Center playback stage */}
      <div className="flex-1 flex items-center justify-center">
        {calibrating ? (
          <div className="font-mono text-[12px] uppercase tracking-[0.14em] text-[#DEDEDE]">
            &gt; CALIBRATING
          </div>
        ) : (
          <div className="w-full max-w-[760px] space-y-8">
            <div className="space-y-2">
              <div className="font-mono text-[11.5px] uppercase tracking-[0.1em] text-[#FF9100]">
                {step.code}
              </div>
              <h3 className="font-sans text-[clamp(1.75rem,3.4vw,2.75rem)] font-medium leading-[1.08] tracking-[-0.025em] text-white">
                {step.title}
              </h3>
            </div>

            <div className="bg-[#141414] border border-white/15 rounded-[4px] p-5 sm:p-6 font-mono text-[12.5px] sm:text-[13.5px] leading-[1.85] text-[#DEDEDE] space-y-1">
              {step.lines.map((line) => (
                <div key={line}>
                  <span className="text-[#FF9100] mr-2">&gt;</span>
                  {line}
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {DEMO_STEPS.map((s, idx) => (
                <button
                  key={s.code}
                  type="button"
                  onClick={() => setStepIdx(idx)}
                  className={`ca-focus px-3 py-1.5 rounded-[3px] font-mono text-[10.5px] uppercase tracking-[0.06em] border transition-colors cursor-pointer ${
                    idx === stepIdx
                      ? 'bg-[#F1EEE7] text-[#191919] border-[#F1EEE7]'
                      : 'border-white/20 text-[#9E9C95] hover:text-white'
                  }`}
                >
                  {s.code}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="font-mono text-[10.5px] uppercase tracking-[0.08em] text-[#7E7C75] flex items-center justify-between gap-4">
        <span>PRESS ESC TO EXIT</span>
        <span>EXAMPLE TRACE · NO LIVE REPO MUTATION</span>
      </div>
    </div>
  );
}

function MonolithCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const glyphs = '·:;+=#%@[]/-';
    let width = 0;
    let height = 0;
    let dpr = 1;
    let raf = 0;
    const mouse = { x: 0.5, y: 0.45, px: -9999, py: -9999, active: false };
    let hoveredId: GraphNodeId | null = null;

    type NodeBox = {
      spec: GraphNodeSpec;
      x: number;
      y: number;
      w: number;
      h: number;
      cx: number;
      cy: number;
    };

    let nodeBoxes: NodeBox[] = [];

    const computeLayout = (w: number, h: number): { boxes: NodeBox[]; isCompact: boolean } => {
      const isCompact = w < 520;
      const topPad = isCompact ? 50 : 122;
      const bottomPad = isCompact ? 52 : 84;
      const sidePad = isCompact ? 16 : 36;
      const availW = Math.max(240, w - sidePad * 2);
      const availH = Math.max(220, h - topPad - bottomPad);

      const gapX = isCompact ? 16 : Math.min(64, Math.max(36, availW * 0.095));
      const maxCardW = isCompact ? 186 : 264;
      const cardW = Math.min(maxCardW, Math.floor((availW - gapX) / 2));
      const cardH = isCompact ? 68 : Math.min(82, Math.max(70, Math.floor(availH * 0.165)));
      const gapY = isCompact
        ? Math.min(36, Math.max(24, Math.floor((availH - cardH * 3) / 2)))
        : Math.min(74, Math.max(44, Math.floor((availH - cardH * 3) / 2)));

      const gridW = cardW * 2 + gapX;
      const gridH = cardH * 3 + gapY * 2;
      const originX = sidePad + Math.round((availW - gridW) / 2);
      const originY = topPad + Math.round((availH - gridH) / 2);

      const boxes: NodeBox[] = BLAST_GRAPH_NODES.map((spec) => {
        const x = originX + spec.col * (cardW + gapX);
        const y = originY + spec.row * (cardH + gapY);
        return {
          spec,
          x,
          y,
          w: cardW,
          h: cardH,
          cx: x + cardW / 2,
          cy: y + cardH / 2,
        };
      });

      return { boxes, isCompact };
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      dpr = Math.min(2, window.devicePixelRatio || 1);
      width = Math.max(1, Math.floor(rect.width));
      height = Math.max(1, Math.floor(rect.height));
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      nodeBoxes = computeLayout(width, height).boxes;
    };

    const getPort = (box: NodeBox, port: GraphEdgeSpec['fromPort'] | GraphEdgeSpec['toPort']) => {
      switch (port) {
        case 'right':
          return { x: box.x + box.w, y: box.cy };
        case 'left':
          return { x: box.x, y: box.cy };
        case 'top':
          return { x: box.cx, y: box.y };
        case 'bottomRight':
          return { x: box.x + Math.round(box.w * 0.72), y: box.y + box.h };
        case 'bottom':
        default:
          return { x: box.cx, y: box.y + box.h };
      }
    };

    const getControlPoints = (
      p0: { x: number; y: number },
      p3: { x: number; y: number },
      edge: GraphEdgeSpec,
    ) => {
      if (edge.fromPort === 'right' && edge.toPort === 'left') {
        const mx = (p0.x + p3.x) / 2;
        return { p1: { x: mx, y: p0.y }, p2: { x: mx, y: p3.y } };
      }
      const dy = Math.max(28, (p3.y - p0.y) * 0.56);
      return {
        p1: { x: p0.x, y: p0.y + dy },
        p2: { x: p3.x, y: p3.y - dy },
      };
    };

    const draw = (timeMs: number) => {
      const t = reduced ? 0 : timeMs * 0.001;
      const { boxes, isCompact } = computeLayout(width, height);
      nodeBoxes = boxes;
      const boxById = new Map<GraphNodeId, NodeBox>(boxes.map((b) => [b.spec.id, b]));

      ctx.fillStyle = '#191919';
      ctx.fillRect(0, 0, width, height);

      // Subtle architectural ASCII backdrop wave (low alpha so the node graph owns the foreground)
      const stepX = 20;
      const stepY = 22;
      ctx.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const mx = mouse.x * width;
      const my = mouse.y * height;

      for (let y = 22; y < height - 18; y += stepY) {
        for (let x = 20; x < width - 16; x += stepX) {
          const nx = x / width;
          const ny = y / height;
          const wave =
            Math.sin(nx * 7.2 + t * 0.72) * Math.cos(ny * 6.0 - t * 0.58) +
            Math.sin((nx + ny) * 10.5 - t * 0.45) * 0.4;
          const dx = x - mx;
          const dy = y - my;
          const dist = Math.sqrt(dx * dx + dy * dy);
          const spotlight = Math.exp(-(dist * dist) / (mouse.active ? 30000 : 48000));
          const energy = Math.max(0, Math.min(1, wave * 0.22 + 0.1 + spotlight * 0.55));
          if (energy < 0.26) continue;
          const idx = Math.min(glyphs.length - 1, Math.floor(energy * glyphs.length));
          const alpha = 0.04 + energy * 0.095;
          ctx.fillStyle = `rgba(241, 238, 231, ${alpha.toFixed(3)})`;
          ctx.fillText(glyphs[idx]!, x, y);
        }
      }

      // Faint drafting crosshair marks aligned behind each hop row
      const hopRows = isCompact ? [] : [0, 1, 2];
      ctx.font = '9px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'right';
      for (const r of hopRows) {
        const rowLeft = boxes.find((b) => b.spec.row === r && b.spec.col === 0);
        if (!rowLeft) continue;
        ctx.strokeStyle = 'rgba(241, 238, 231, 0.055)';
        ctx.lineWidth = 1;
        ctx.setLineDash([2, 6]);
        ctx.beginPath();
        ctx.moveTo(16, rowLeft.cy);
        ctx.lineTo(width - 16, rowLeft.cy);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Connected edges for hover boost
      const activeNodeIds = new Set<GraphNodeId>();
      if (hoveredId) {
        activeNodeIds.add(hoveredId);
        for (const e of BLAST_GRAPH_EDGES) {
          if (e.from === hoveredId || e.to === hoveredId) {
            activeNodeIds.add(e.from);
            activeNodeIds.add(e.to);
          }
        }
      }

      // 1. Draw cubic Bezier edges + traveling signal packets
      for (const edge of BLAST_GRAPH_EDGES) {
        const fromBox = boxById.get(edge.from);
        const toBox = boxById.get(edge.to);
        if (!fromBox || !toBox) continue;

        const p0 = getPort(fromBox, edge.fromPort);
        const p3 = getPort(toBox, edge.toPort);
        const { p1, p2 } = getControlPoints(p0, p3, edge);

        const isHighlighted =
          hoveredId !== null && (edge.from === hoveredId || edge.to === hoveredId);
        const isDimmed = hoveredId !== null && !isHighlighted;

        let stroke = 'rgba(241, 238, 231, 0.42)';
        let packetColor = '#F1EEE7';
        let packetGlow = 'rgba(241, 238, 231, 0.28)';
        let baseWidth = 1.3;

        if (edge.kind === 'direct') {
          stroke = isHighlighted
            ? 'rgba(255, 145, 0, 0.96)'
            : isDimmed
              ? 'rgba(255, 145, 0, 0.22)'
              : 'rgba(255, 145, 0, 0.68)';
          packetColor = '#FF9100';
          packetGlow = 'rgba(255, 145, 0, 0.36)';
          baseWidth = isHighlighted ? 2.2 : 1.6;
        } else if (edge.kind === 'rule') {
          stroke = isHighlighted
            ? 'rgba(74, 222, 128, 0.92)'
            : isDimmed
              ? 'rgba(74, 222, 128, 0.18)'
              : 'rgba(74, 222, 128, 0.5)';
          packetColor = '#4ADE80';
          packetGlow = 'rgba(74, 222, 128, 0.34)';
          baseWidth = isHighlighted ? 2 : 1.35;
        } else {
          stroke = isHighlighted
            ? 'rgba(241, 238, 231, 0.9)'
            : isDimmed
              ? 'rgba(241, 238, 231, 0.15)'
              : 'rgba(241, 238, 231, 0.42)';
          packetColor = '#F1EEE7';
          packetGlow = 'rgba(241, 238, 231, 0.26)';
          baseWidth = isHighlighted ? 1.9 : 1.3;
        }

        ctx.save();
        ctx.strokeStyle = stroke;
        ctx.lineWidth = baseWidth;
        if (edge.kind === 'rule') {
          ctx.setLineDash([5, 4]);
        }
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.bezierCurveTo(p1.x, p1.y, p2.x, p2.y, p3.x, p3.y);
        ctx.stroke();
        ctx.restore();

        // Port sockets
        const socketR = isCompact ? 2.4 : 3;
        ctx.fillStyle = '#191919';
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 1.4;
        for (const pt of [p0, p3]) {
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, socketR, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }

        // Animated signal packet (static midpoint indicator under reduced motion)
        const u = reduced ? 0.52 : (t * edge.speed + edge.phase) % 1;
        const head = evalCubic(p0, p1, p2, p3, u);

        if (!reduced && !isDimmed) {
          const tailStart = Math.max(0, u - 0.06);
          const tailPt = evalCubic(p0, p1, p2, p3, tailStart);
          ctx.save();
          ctx.strokeStyle = packetGlow;
          ctx.lineWidth = isHighlighted ? 3.2 : 2.6;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(tailPt.x, tailPt.y);
          ctx.lineTo(head.x, head.y);
          ctx.stroke();
          ctx.restore();
        }

        if (!isDimmed) {
          ctx.save();
          ctx.fillStyle = packetGlow;
          ctx.beginPath();
          ctx.arc(head.x, head.y, isHighlighted ? 6.5 : 5.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = packetColor;
          ctx.beginPath();
          ctx.arc(head.x, head.y, isHighlighted ? 3.1 : 2.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      // 2. Draw crisp 6-node Blast Radius cards
      const radius = 3;
      for (const box of boxes) {
        const { spec, x, y, w, h } = box;
        const isHovered = hoveredId === spec.id;
        const isConnected = hoveredId !== null && activeNodeIds.has(spec.id);
        const isDimmed = hoveredId !== null && !isConnected;

        const padX = isCompact ? 10 : 14;
        const innerW = w - padX * 2;
        const tagSize = isCompact ? 8 : 9;
        const titleSize = isCompact ? 10.5 : 12.5;
        const subSize = isCompact ? 8.8 : 10.5;

        ctx.save();
        if (isDimmed) {
          ctx.globalAlpha = 0.5;
        }

        // Subtle ambient elevation shadow on root or hovered card
        if (spec.variant === 'root' || isHovered) {
          ctx.shadowColor =
            spec.variant === 'rule'
              ? 'rgba(74, 222, 128, 0.25)'
              : 'rgba(255, 145, 0, 0.22)';
          ctx.shadowBlur = isHovered ? 22 : 16;
          ctx.shadowOffsetY = 4;
        }

        drawRoundedRect(ctx, x, y, w, h, radius);
        if (spec.variant === 'root') {
          ctx.fillStyle = '#F1EEE7';
        } else if (spec.variant === 'rule') {
          ctx.fillStyle = '#13261C';
        } else if (spec.variant === 'hop1') {
          ctx.fillStyle = '#242424';
        } else {
          ctx.fillStyle = '#202020';
        }
        ctx.fill();

        // Clear shadow before crisp borders & text
        ctx.shadowColor = 'transparent';
        ctx.shadowBlur = 0;
        ctx.shadowOffsetY = 0;

        // Border
        drawRoundedRect(ctx, x, y, w, h, radius);
        if (spec.variant === 'root') {
          ctx.strokeStyle = isHovered ? '#FF9100' : '#F1EEE7';
          ctx.lineWidth = isHovered ? 1.8 : 1.2;
        } else if (spec.variant === 'rule') {
          ctx.strokeStyle = isHovered ? '#86EFAC' : '#4ADE80';
          ctx.lineWidth = isHovered ? 1.8 : 1.2;
        } else if (spec.variant === 'hop1') {
          ctx.strokeStyle = isHovered
            ? '#FF9100'
            : isConnected
              ? 'rgba(255, 145, 0, 0.72)'
              : 'rgba(241, 238, 231, 0.42)';
          ctx.lineWidth = isHovered ? 1.8 : 1.2;
        } else {
          ctx.strokeStyle = isHovered
            ? '#F1EEE7'
            : isConnected
              ? 'rgba(241, 238, 231, 0.65)'
              : 'rgba(241, 238, 231, 0.32)';
          ctx.lineWidth = isHovered ? 1.6 : 1.2;
        }
        ctx.stroke();

        // 3px #FF9100 left bar on root card
        if (spec.variant === 'root') {
          ctx.fillStyle = '#FF9100';
          ctx.beginPath();
          ctx.moveTo(x + radius, y);
          ctx.lineTo(x + 3.5, y);
          ctx.lineTo(x + 3.5, y + h);
          ctx.lineTo(x + radius, y + h);
          ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
          ctx.lineTo(x, y + radius);
          ctx.quadraticCurveTo(x, y, x + radius, y);
          ctx.closePath();
          ctx.fill();
        }

        // Top-right status dot on root (pulsing orange) & rule (solid emerald)
        if (spec.variant === 'root') {
          const pulse = reduced ? 0.9 : 0.62 + 0.38 * Math.sin(t * 3.8);
          const dotX = x + w - (isCompact ? 11 : 14);
          const dotY = y + (isCompact ? 15 : 18);
          ctx.fillStyle = `rgba(255, 145, 0, ${(pulse * 0.32).toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(dotX, dotY, 6, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#FF9100';
          ctx.beginPath();
          ctx.arc(dotX, dotY, 2.8, 0, Math.PI * 2);
          ctx.fill();
        } else if (spec.variant === 'rule') {
          const dotX = x + w - (isCompact ? 11 : 14);
          const dotY = y + (isCompact ? 15 : 18);
          ctx.fillStyle = 'rgba(74, 222, 128, 0.28)';
          ctx.beginPath();
          ctx.arc(dotX, dotY, 5.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#4ADE80';
          ctx.beginPath();
          ctx.arc(dotX, dotY, 2.6, 0, Math.PI * 2);
          ctx.fill();
        }

        // Tag row
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.font = `600 ${tagSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
        ctx.fillStyle =
          spec.variant === 'rule'
            ? '#4ADE80'
            : spec.variant === 'hop2'
              ? '#C8C6BE'
              : spec.variant === 'root'
                ? '#C25E00'
                : '#FF9100';
        ctx.fillText(isCompact ? spec.compactTag : spec.tag, x + padX, y + (isCompact ? 15 : 18));

        // Symbol title row
        ctx.font = `600 ${titleSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
        ctx.fillStyle =
          spec.variant === 'root'
            ? '#191919'
            : spec.variant === 'rule'
              ? '#ECFDF3'
              : '#FFFFFF';
        const title = fitText(ctx, spec.title, innerW);
        ctx.fillText(title, x + padX, y + (isCompact ? 36 : 41));

        // File:line subtitle row
        ctx.font = `400 ${subSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
        ctx.fillStyle =
          spec.variant === 'root'
            ? '#4E4D49'
            : spec.variant === 'rule'
              ? '#86EFAC'
              : '#B5B3AC';
        const sub = fitText(ctx, isCompact ? spec.compactSubtitle : spec.subtitle, innerW);
        ctx.fillText(sub, x + padX, y + (isCompact ? 53 : 60));

        ctx.restore();
      }

      if (!reduced) {
        raf = requestAnimationFrame(draw);
      }
    };

    const hitTest = (px: number, py: number): GraphNodeId | null => {
      for (const box of nodeBoxes) {
        if (px >= box.x && px <= box.x + box.w && py >= box.y && py <= box.y + box.h) {
          return box.spec.id;
        }
      }
      return null;
    };

    resize();
    draw(0);

    const onMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      mouse.px = px;
      mouse.py = py;
      mouse.x = Math.max(0, Math.min(1, px / rect.width));
      mouse.y = Math.max(0, Math.min(1, py / rect.height));
      mouse.active = true;

      const hit = hitTest(px, py);
      if (hit !== hoveredId) {
        hoveredId = hit;
        canvas.style.cursor = hit ? 'pointer' : 'default';
        if (reduced) draw(0);
      }
    };
    const onLeave = () => {
      mouse.active = false;
      if (hoveredId !== null) {
        hoveredId = null;
        canvas.style.cursor = 'default';
        if (reduced) draw(0);
      }
    };

    window.addEventListener('resize', resize);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerleave', onLeave);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerleave', onLeave);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="absolute inset-0 w-full h-full block"
    />
  );
}

function VortexOverlay() {
  return (
    <div
      aria-hidden="true"
      className="hero-vortex pointer-events-none absolute inset-0 flex items-center justify-center opacity-0 overflow-hidden will-change-transform"
    >
      <svg
        viewBox="-640 -640 1280 1280"
        className="w-[115vmax] h-[115vmax] max-w-none shrink-0"
      >
        <defs>
          {VORTEX_RINGS.map((ring) => (
            <path
              key={ring.id}
              id={ring.id}
              d={`M 0,0 m -${ring.r},0 a ${ring.r},${ring.r} 0 1,1 ${ring.r * 2},0 a ${ring.r},${ring.r} 0 1,1 -${ring.r * 2},0`}
            />
          ))}
        </defs>
        {VORTEX_RINGS.map((ring, idx) => {
          const circumference = 2 * Math.PI * ring.r;
          const approxCharW = ring.fontSize * 0.76;
          const unitW = ring.text.length * approxCharW;
          const count = Math.max(1, Math.floor((circumference * 0.96) / unitW));
          const fitted = ring.text.repeat(count);
          return (
            <g key={ring.id} className={`vortex-ring vortex-ring-${idx}`} data-dir={ring.dir}>
              <text
                fill="#F1EEE7"
                fillOpacity={ring.opacity}
                fontSize={ring.fontSize}
                fontFamily="var(--font-geist-mono), ui-monospace, monospace"
                letterSpacing="0.16em"
                textLength={Math.round(circumference * 0.97)}
                lengthAdjust="spacing"
              >
                <textPath href={`#${ring.id}`} startOffset="0%">
                  {fitted}
                </textPath>
              </text>
            </g>
          );
        })}
      </svg>

      <div className="hero-vortex-label absolute text-center font-mono uppercase tracking-[0.14em] opacity-0">
        <div className="text-[11px] text-[#FF9100]">SYS.READY</div>
        <div className="mt-1 text-[13px] text-[#F1EEE7]">ENTERING IMPACT GRAPH</div>
      </div>
    </div>
  );
}

export function BlueprintHero() {
  const heroRef = useRef<HTMLElement | null>(null);
  const revealScrollYRef = useRef<(() => number) | null>(null);
  const [demoOpen, setDemoOpen] = useState(false);
  const [problemState, setProblemState] = useState<ProblemState>({
    hours: 40,
    activeIdx: PROBLEM_TASK_COUNT - 1,
    progress: 1,
  });

  useEffect(() => {
    const hero = heroRef.current;
    if (!hero) return;

    const mm = gsap.matchMedia();
    mm.add('(min-width: 1024px) and (prefers-reduced-motion: no-preference)', () => {
      const openingStage = hero.querySelector('.ca-opening-stage');
      const leftCol = hero.querySelector('.hero-left');
      const divePanel = hero.querySelector('.hero-dive-panel');
      const monolithContent = hero.querySelector('.hero-monolith-content');
      const vortex = hero.querySelector('.hero-vortex');
      const vortexLabel = hero.querySelector('.hero-vortex-label');
      const problemEl = hero.querySelector('.ca-problem-portal') as HTMLElement | null;
      const rings = hero.querySelectorAll('.vortex-ring');

      if (!openingStage || !leftCol || !divePanel || !vortex || !problemEl) return;

      const last = { hours: 0, activeIdx: -1, progress: 0 };
      setProblemState({ hours: 0, activeIdx: -1, progress: 0 });
      problemEl.style.pointerEvents = 'none';

      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: hero,
          start: 'top top',
          end: '+=270%',
          pin: openingStage,
          scrub: 0.5,
          anticipatePin: 1,
          onUpdate: (self) => {
            const p = self.progress;
            problemEl.style.pointerEvents = p >= 0.48 ? 'auto' : 'none';
            const sub = Math.max(0, Math.min(1, (p - 0.5) / 0.5));
            const step = Math.min(PROBLEM_TASK_COUNT, Math.round(sub * PROBLEM_TASK_COUNT));
            const nextIdx = step - 1;
            const nextHours = step === 0 ? 0 : (PROBLEM_TASKS[nextIdx]?.cumHrs ?? 0);
            if (
              nextHours !== last.hours ||
              nextIdx !== last.activeIdx ||
              Math.abs(sub - last.progress) > 0.008 ||
              (sub === 0 && last.progress !== 0) ||
              (sub === 1 && last.progress !== 1)
            ) {
              last.hours = nextHours;
              last.activeIdx = nextIdx;
              last.progress = sub;
              setProblemState({ hours: nextHours, activeIdx: nextIdx, progress: sub });
            }
          },
        },
      });

      // Expand right 50% monolith smoothly to full viewport width
      tl.fromTo(
        divePanel,
        { clipPath: 'inset(0% 0% 0% 50%)' },
        { clipPath: 'inset(0% 0% 0% 0%)', ease: 'none', duration: 0.16 },
        0,
      );

      tl.to(
        leftCol,
        { x: -56, opacity: 0, ease: 'none', duration: 0.12 },
        0,
      );

      if (monolithContent) {
        tl.to(
          monolithContent,
          { opacity: 0, scale: 0.96, ease: 'none', duration: 0.09 },
          0.05,
        );
      }

      tl.fromTo(
        vortex,
        { opacity: 0, scale: 0.78 },
        { opacity: 1, scale: 1.12, ease: 'none', duration: 0.3 },
        0.06,
      );

      rings.forEach((ring) => {
        const dir = Number((ring as HTMLElement).dataset.dir || 1);
        tl.fromTo(
          ring,
          { rotation: 0, transformOrigin: '50% 50%' },
          { rotation: dir * 72, transformOrigin: '50% 50%', ease: 'none', duration: 0.54 },
          0,
        );
      });

      if (vortexLabel) {
        tl.fromTo(
          vortexLabel,
          { opacity: 0, scale: 0.94 },
          { opacity: 1, scale: 1, ease: 'none', duration: 0.06 },
          0.17,
        );
        tl.to(
          vortexLabel,
          { opacity: 0, ease: 'none', duration: 0.05 },
          0.28,
        );
      }

      // Open circular iris directly onto the live #problem section (no blank intermediate screen)
      tl.fromTo(
        problemEl,
        { clipPath: 'circle(0% at 50% 50%)' },
        { clipPath: 'circle(80% at 50% 50%)', ease: 'power1.inOut', duration: 0.17 },
        0.33,
      );

      // Hold the rest of the timeline so scroll progress 0.50 -> 1.00 scrubs #problem odometer & receipt
      tl.to({}, { duration: 0.5 }, 0.5);

      const st = tl.scrollTrigger;
      revealScrollYRef.current = st
        ? () => Math.round(st.start + (st.end - st.start) * 0.52)
        : null;

      return () => {
        revealScrollYRef.current = null;
        problemEl.style.pointerEvents = '';
        setProblemState({ hours: 40, activeIdx: PROBLEM_TASK_COUNT - 1, progress: 1 });
      };
    });

    return () => mm.revert();
  }, []);

  return (
    <>
      <section
        ref={heroRef}
        id="hero"
        className="relative w-full bg-[#F1EEE7] text-[#232323]"
      >
        <div className="ca-opening-stage relative w-full bg-[#F1EEE7]">
          <div className="hero-stage relative w-full min-h-[100svh] grid grid-cols-1 lg:grid-cols-2 bg-[#F1EEE7] overflow-hidden">
            {/* ─── Left 50%: Clean Warm Archival Paper (#F1EEE7) ─── */}
            <div className="hero-left relative z-10 flex flex-col justify-between px-6 sm:px-12 lg:px-20 pt-28 pb-10 lg:pt-32 lg:pb-10 min-h-[72svh] lg:min-h-[100svh] will-change-transform">
              <div aria-hidden="true" className="hidden lg:block h-4" />

              <div className="max-w-[540px] space-y-6">
                <p
                  className="ca-boot-mask font-mono text-[12px] sm:text-[13px] uppercase tracking-[0.04em] text-[#232323]"
                  style={{ '--boot-delay': '220ms' } as CSSProperties}
                >
                  PR IMPACT GUARD FOR TYPESCRIPT, JS, PYTHON &amp; C++.
                </p>

                <h1
                  className="ca-boot-mask font-sans text-[clamp(2.45rem,3.6vw,3.35rem)] font-medium leading-[1.03] tracking-[-0.03em] text-[#232323]"
                  style={{ '--boot-delay': '310ms' } as CSSProperties}
                >
                  The guard reviewers don&apos;t bypass.
                </h1>

                <p
                  className="ca-boot-mask text-[16px] sm:text-[17.5px] leading-[1.45] text-[#5B5A56] max-w-[44ch]"
                  style={{ '--boot-delay': '410ms' } as CSSProperties}
                >
                  Diffs show changed lines—not who depends on them. CORTEX walks per-tsconfig{' '}
                  <code className="font-mono text-[0.9em] text-[#232323]">ts-morph</code> call
                  edges across 3 hops, enforces base-branch{' '}
                  <code className="font-mono text-[0.9em] text-[#232323]">.cortexrc.json</code>{' '}
                  rules, and posts one risk-scored comment per pull request.
                </p>

                <div
                  className="ca-boot-mask pt-2 flex flex-wrap items-center gap-3"
                  style={{ '--boot-delay': '500ms' } as CSSProperties}
                >
                  <TicketButton
                    left="OPEN"
                    right="DASHBOARD"
                    variant="dark"
                    notchBg="#F1EEE7"
                    href="/dashboard"
                  />
                  <button
                    type="button"
                    onClick={() => setDemoOpen(true)}
                    className="ca-roll-trigger ca-focus inline-flex items-center justify-center px-5 h-[40px] rounded-[5px] bg-[#E2DFD7] text-[#232323] font-mono text-[12px] font-medium uppercase tracking-[0.05em] hover:bg-[#D8D4CA] transition-colors cursor-pointer"
                  >
                    <RollText text="WATCH DEMO" />
                  </button>
                </div>
              </div>

              <div
                className="ca-boot-fade pt-12 lg:pt-0"
                style={{ '--boot-delay': '580ms' } as CSSProperties}
              >
                <a
                  href="#problem"
                  onClick={(e) => {
                    const getTarget = revealScrollYRef.current;
                    if (!getTarget) return;
                    e.preventDefault();
                    window.scrollTo({ top: getTarget(), behavior: 'smooth' });
                  }}
                  className="ca-focus inline-flex items-center gap-2.5 font-mono text-[11px] uppercase tracking-[0.06em] text-[#5B5A56] hover:text-[#232323] transition-colors"
                >
                  <span aria-hidden="true" className="relative size-4 inline-flex items-center justify-center">
                    <span className="ca-scroll-cue-ring-3 absolute inset-0 rounded-full border border-[#232323]/60" />
                    <span className="ca-scroll-cue-ring-2 absolute inset-[3px] rounded-full border border-[#232323]/70" />
                    <span className="ca-scroll-cue-ring size-1 rounded-full bg-[#232323]" />
                  </span>
                  SCROLL TO DIVE IN
                </a>
              </div>
            </div>

            {/* Mobile/tablet unpinned monolith canvas */}
            <div className="lg:hidden relative w-full min-h-[400px] bg-[#191919] overflow-hidden">
              <MonolithCanvas />
              <div className="relative z-10 h-full min-h-[400px] flex flex-col justify-between p-5 pointer-events-none">
                <div className="inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.12em] text-[#C8C6BE]">
                  <span className="size-1.5 rounded-full bg-[#FF9100]" />
                  <span>PR #42 · BLAST RADIUS GRAPH · TS-MORPH</span>
                </div>
                <div className="pt-4 bg-gradient-to-t from-[#191919] via-[#191919]/50 to-transparent flex flex-wrap items-center justify-between gap-2 font-mono text-[10.5px] uppercase tracking-[0.08em] text-[#8E8C84]">
                  <span>EXAMPLE TRACE · PR #42</span>
                  <span className="inline-flex items-center gap-1.5 text-[#DEDEDE]">
                    <span className="size-1.5 rounded-full bg-[#FF9100]" />
                    RISK 74 · 3 DIRECT
                  </span>
                </div>
              </div>
            </div>

            {/* Desktop full-stage Hero Dive dark monolith overlay */}
            <div
              className="hero-dive-panel hidden lg:block absolute inset-0 z-20 bg-[#191919] overflow-hidden will-change-[clip-path]"
              style={{ clipPath: 'inset(0% 0% 0% 50%)' }}
            >
              <div className="hero-monolith-content absolute top-0 right-0 bottom-0 left-1/2">
                <div className="ca-boot-monolith absolute inset-0">
                  <MonolithCanvas />
                  <div className="relative z-10 h-full flex flex-col justify-between px-10 pt-24 pb-10 pr-36 pointer-events-none">
                    <div className="inline-flex items-center gap-2 font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#C8C6BE]">
                      <span className="size-1.5 rounded-full bg-[#FF9100]" />
                      <span>PR #42 · BLAST RADIUS GRAPH · TS-MORPH</span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10.5px] uppercase tracking-[0.08em] text-[#8E8C84]">
                      <span>EXAMPLE TRACE · PR #42</span>
                      <span className="inline-flex items-center gap-1.5 text-[#DEDEDE]">
                        <span className="relative size-1.5 inline-flex items-center justify-center">
                          <span className="ca-status-ping absolute inset-0 rounded-full bg-[#FF9100]" />
                          <span className="relative size-1.5 rounded-full bg-[#FF9100]" />
                        </span>
                        RISK 74 · 3 DIRECT · 2 HOP-2
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <VortexOverlay />
            </div>
          </div>

          <BlueprintProblemSection
            className="ca-problem-portal will-change-[clip-path]"
            state={problemState}
            onSelectTask={setProblemState}
          />
        </div>
      </section>

      <WatchDemoDialog open={demoOpen} onClose={() => setDemoOpen(false)} />
    </>
  );
}
