'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { X } from 'lucide-react';
import { TicketButton, RollText } from './primitives';
import { BlueprintProblemSection, type ProblemState } from './blueprint-problem';
import AsciiVideo from '@/components/ascii/pieces/ascii-video';
import {
  DEFAULT_INSTALL_TARGET,
  EXAMPLE_SHOP_DATA,
  type DemoStep,
  type InstallTarget,
  type LandingReviewData,
} from './live-data';

gsap.registerPlugin(ScrollTrigger);

const VORTEX_RINGS = [
  { id: 'vr-1', r: 120, dir: 1, fontSize: 12, opacity: 0.44, text: 'BLAST RADIUS · RISK SCORE · YOUR RULES · ' },
  { id: 'vr-2', r: 192, dir: -1, fontSize: 14.5, opacity: 0.58, text: 'CALLERS · BEFORE YOU MERGE · RISK SCORE · ' },
  { id: 'vr-3', r: 274, dir: 1, fontSize: 17.5, opacity: 0.72, text: 'YOUR RULES · BLAST RADIUS · CALLERS · ' },
  { id: 'vr-4', r: 364, dir: -1, fontSize: 21, opacity: 0.86, text: 'BEFORE YOU MERGE · RISK SCORE · YOUR RULES · ' },
  { id: 'vr-5', r: 462, dir: 1, fontSize: 25, opacity: 0.94, text: 'CALLERS · BLAST RADIUS · BEFORE YOU MERGE · ' },
  { id: 'vr-6', r: 572, dir: -1, fontSize: 29, opacity: 1, text: 'RISK SCORE · YOUR RULES · CALLERS · ' },
];

function WatchDemoDialog({
  open,
  onClose,
  steps,
  sourceLabel,
}: {
  open: boolean;
  onClose: () => void;
  steps: DemoStep[];
  sourceLabel: string;
}) {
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
      setStepIdx((prev) => (prev + 1) % steps.length);
    }, 2800);
    return () => window.clearInterval(timer);
  }, [open, calibrating, steps.length]);

  if (!open) return null;
  const step = steps[stepIdx] ?? steps[0]!;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Cortex ${sourceLabel.toLowerCase()} walkthrough`}
      className="fixed inset-0 z-[90] bg-black text-[#F1EEE7] flex flex-col justify-between p-6 sm:p-10"
    >
      {/* Top-right square X + CLOSE matching reference watch-reel-open.png */}
      <div className="flex items-start justify-between gap-4">
        <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#8E8C84]">
          CORTEX · {sourceLabel.toUpperCase()}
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
              {steps.map((s, idx) => (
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
        <span>{sourceLabel.toUpperCase()} · READ ONLY</span>
      </div>
    </div>
  );
}

const DISSOLVE_RAMP = ' .:-=+*#%@';

function HeroAsciiMark({ compact = false }: { compact?: boolean }) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const scatterCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const pointerRef = useRef({ x: -9999, y: -9999, vx: 0, vy: 0, active: false });

  useEffect(() => {
    const wrapper = wrapperRef.current;
    const overlay = scatterCanvasRef.current;
    if (!wrapper || !overlay) return;
    const ctx = overlay.getContext('2d');
    if (!ctx) return;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    type CellParticle = {
      homeX: number;
      homeY: number;
      ox: number;
      oy: number;
      vx: number;
      vy: number;
      ch: string;
      alpha: number;
    };

    const sampleCanvas = document.createElement('canvas');
    const sampleCtx = sampleCanvas.getContext('2d', { willReadFrequently: true });
    if (!sampleCtx) return;

    // Offscreen quarter-res buffer for a screen-space bloom pass matching AsciiVideo's `signal` glow.
    const glowCanvas = document.createElement('canvas');
    const glowCtx = glowCanvas.getContext('2d');

    // Sample the original crisp logo directly (avoiding dark-gap averaging from the rendered ASCII canvas).
    const logoImg = new Image();
    let logoLoaded = false;
    logoImg.onload = () => {
      logoLoaded = true;
    };
    logoImg.src = '/logo-mark-light.png';

    let width = 0;
    let height = 0;
    let dpr = 1;
    let cellW = 8;
    let cellH = 10;
    let cols = 0;
    let rows = 0;
    let particles: CellParticle[] = [];
    let raf = 0;
    let activeOverlay = false;

    const syncSize = () => {
      const rect = wrapper.getBoundingClientRect();
      dpr = Math.min(2, window.devicePixelRatio || 1);
      width = Math.max(1, Math.floor(rect.width));
      height = Math.max(1, Math.floor(rect.height));
      overlay.width = width * dpr;
      overlay.height = height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      glowCanvas.width = Math.max(1, Math.ceil(width / 4));
      glowCanvas.height = Math.max(1, Math.ceil(height / 4));

      cellW = compact ? 7 : 8;
      cellH = compact ? 9 : 10;
      cols = Math.max(24, Math.floor(width / cellW));
      rows = Math.max(24, Math.floor(height / cellH));
      sampleCanvas.width = cols;
      sampleCanvas.height = rows;
    };

    const sampleFromSource = () => {
      const sourceCanvas = wrapper.querySelector('[data-hero-ascii-source] canvas') as HTMLCanvasElement | null;
      if (!sourceCanvas || sourceCanvas.width < 1 || sourceCanvas.height < 1) return false;
      const wRect = wrapper.getBoundingClientRect();
      const sRect = sourceCanvas.getBoundingClientRect();
      if (sRect.width < 1 || sRect.height < 1) return false;

      sampleCtx.clearRect(0, 0, cols, rows);
      const sx = cols / wRect.width;
      const sy = rows / wRect.height;

      if (logoLoaded && logoImg.naturalWidth > 0 && logoImg.naturalHeight > 0) {
        // Compute `contain` fit in CSS pixels first — sampleCanvas cells are non-square (cellW x cellH).
        const imgAspect = logoImg.naturalWidth / logoImg.naturalHeight;
        const boxAspect = sRect.width / sRect.height;
        let iwPx = sRect.width;
        let ihPx = sRect.height;
        if (imgAspect > boxAspect) {
          ihPx = sRect.width / imgAspect;
        } else {
          iwPx = sRect.height * imgAspect;
        }
        const ixPx = (sRect.left - wRect.left) + (sRect.width - iwPx) / 2;
        const iyPx = (sRect.top - wRect.top) + (sRect.height - ihPx) / 2;
        sampleCtx.drawImage(logoImg, ixPx * sx, iyPx * sy, iwPx * sx, ihPx * sy);
      } else {
        const dx = (sRect.left - wRect.left) * sx;
        const dy = (sRect.top - wRect.top) * sy;
        const dw = sRect.width * sx;
        const dh = sRect.height * sy;
        sampleCtx.drawImage(sourceCanvas, dx, dy, dw, dh);
      }

      const data = sampleCtx.getImageData(0, 0, cols, rows).data;
      let maxEnergy = 0;
      for (let i = 0; i < data.length; i += 4) {
        const lum = (0.2126 * data[i]! + 0.7152 * data[i + 1]! + 0.0722 * data[i + 2]!) / 255;
        const a = data[i + 3]! / 255;
        const e = lum * a;
        if (e > maxEnergy) maxEnergy = e;
      }
      if (maxEnergy < 0.05) return false;

      const norm = logoLoaded ? 1 : 1 / Math.max(0.28, maxEnergy);
      const next: CellParticle[] = [];
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const idx = (r * cols + c) * 4;
          const lum = (0.2126 * data[idx]! + 0.7152 * data[idx + 1]! + 0.0722 * data[idx + 2]!) / 255;
          const a = data[idx + 3]! / 255;
          const energy = Math.min(1, lum * a * norm);
          if (energy > 0.1) {
            // Bias slightly toward high-density glyphs (#) to match resting AsciiVideo contrast.
            const shaped = Math.pow(energy, 0.75);
            const rampIdx = Math.max(
              1,
              Math.min(DISSOLVE_RAMP.length - 1, Math.round(shaped * (DISSOLVE_RAMP.length - 1))),
            );
            next.push({
              homeX: (c + 0.5) * cellW,
              homeY: (r + 0.5) * cellH,
              ox: 0,
              oy: 0,
              vx: 0,
              vy: 0,
              ch: DISSOLVE_RAMP[rampIdx]!,
              alpha: Math.min(1, 0.58 + shaped * 0.42),
            });
          }
        }
      }
      if (next.length === 0) return false;
      particles = next;
      return true;
    };

    const tick = () => {
      const ptr = pointerRef.current;
      const sourceBox = wrapper.querySelector('[data-hero-ascii-source]') as HTMLElement | null;

      if (ptr.active && !activeOverlay) {
        if (sampleFromSource()) {
          activeOverlay = true;
          if (sourceBox) sourceBox.style.opacity = '0';
        }
      }

      if (activeOverlay) {
        ctx.clearRect(0, 0, width, height);
        ctx.font = `600 ${cellW === 7 ? 9 : 10}px "Courier New", ui-monospace, monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        const radius = compact ? 95 : 155;
        const rSq = radius * radius;
        const speed = Math.min(20, Math.hypot(ptr.vx, ptr.vy));
        let moving = false;

        for (let i = 0; i < particles.length; i++) {
          const pt = particles[i]!;
          if (ptr.active) {
            const cx = pt.homeX + pt.ox;
            const cy = pt.homeY + pt.oy;
            const dx = cx - ptr.x;
            const dy = cy - ptr.y;
            const d2 = dx * dx + dy * dy;
            if (d2 < rSq && d2 > 0.01) {
              const d = Math.sqrt(d2);
              const f = Math.pow(1 - d / radius, 1.4);
              const nx = dx / d;
              const ny = dy / d;
              const push = f * (7.2 + speed * 0.42);
              pt.vx += nx * push - ny * f * 2.1;
              pt.vy += ny * push + nx * f * 2.1;
            }
          }

          pt.vx += -pt.ox * 0.09;
          pt.vy += -pt.oy * 0.09;
          pt.vx *= 0.81;
          pt.vy *= 0.81;
          pt.ox += pt.vx;
          pt.oy += pt.vy;

          const disp = Math.hypot(pt.ox, pt.oy);
          if (disp > 0.25 || Math.abs(pt.vx) > 0.12 || Math.abs(pt.vy) > 0.12) {
            moving = true;
          } else {
            pt.ox = pt.oy = pt.vx = pt.vy = 0;
          }

          let ch = pt.ch;
          let alpha = pt.alpha;
          if (disp > 6) {
            const decay = Math.min(1, disp / 68);
            const rIdx = Math.max(
              1,
              Math.min(DISSOLVE_RAMP.length - 1, Math.round((1 - decay * 0.72) * (DISSOLVE_RAMP.length - 1))),
            );
            ch = DISSOLVE_RAMP[rIdx]!;
            alpha = Math.max(0.28, pt.alpha * (1 - decay * 0.35));
          }

          // Pure white monochrome ink matching resting AsciiVideo source palette
          ctx.globalAlpha = alpha;
          ctx.fillStyle = '#FFFFFF';
          ctx.fillText(ch, pt.homeX + pt.ox, pt.homeY + pt.oy);
        }

        // Composite soft additive bloom matching AsciiVideo's `preset="signal"` (glow: 0.35)
        if (glowCtx) {
          const gw = glowCanvas.width;
          const gh = glowCanvas.height;
          glowCtx.setTransform(1, 0, 0, 1, 0, 0);
          glowCtx.clearRect(0, 0, gw, gh);
          glowCtx.filter = 'blur(3px)';
          glowCtx.drawImage(overlay, 0, 0, overlay.width, overlay.height, 0, 0, gw, gh);
          glowCtx.filter = 'none';

          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = 0.75;
          ctx.drawImage(glowCanvas, 0, 0, gw, gh, 0, 0, width, height);
          ctx.restore();
        }

        ctx.globalAlpha = 1;
        ptr.vx *= 0.55;
        ptr.vy *= 0.55;

        if (!ptr.active && !moving) {
          activeOverlay = false;
          ctx.clearRect(0, 0, width, height);
          if (sourceBox) sourceBox.style.opacity = '1';
        }
      }

      raf = requestAnimationFrame(tick);
    };

    syncSize();
    raf = requestAnimationFrame(tick);

    const onMove = (e: PointerEvent) => {
      const rect = wrapper.getBoundingClientRect();
      const nx = e.clientX - rect.left;
      const ny = e.clientY - rect.top;
      const ptr = pointerRef.current;
      if (ptr.active) {
        ptr.vx = nx - ptr.x;
        ptr.vy = ny - ptr.y;
      }
      ptr.x = nx;
      ptr.y = ny;
      ptr.active = true;
    };
    const onLeave = () => {
      pointerRef.current.active = false;
      pointerRef.current.vx = 0;
      pointerRef.current.vy = 0;
    };

    window.addEventListener('resize', syncSize);
    wrapper.addEventListener('pointermove', onMove);
    wrapper.addEventListener('pointerleave', onLeave);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', syncSize);
      wrapper.removeEventListener('pointermove', onMove);
      wrapper.removeEventListener('pointerleave', onLeave);
      const sourceBox = wrapper.querySelector('[data-hero-ascii-source]') as HTMLElement | null;
      if (sourceBox) sourceBox.style.opacity = '1';
    };
  }, [compact]);

  return (
    <div
      ref={wrapperRef}
      className={
        compact
          ? 'absolute inset-0 pt-11 pb-16 px-4'
          : 'absolute inset-0 pt-24 pb-28 px-8 xl:px-12'
      }
    >
      <div
        data-hero-ascii-source
        className="relative w-full h-full"
      >
        <AsciiVideo
          src="/logo-mark-light.png"
          alt="CORTEX"
          labels={[]}
          glyphFont="'Courier New', monospace"
          contrast={0.5}
          gamma={1.4}
          timer={false}
          removeBackground={0.1}
          speed={2}
          letterSpacing={0.5}
          preset="signal"
          crop="contain"
          transparent
          controls={false}
          className="w-full h-full"
        />
      </div>
      {/* Monochrome character-scatter dissolve canvas (no colour highlighting) */}
      <canvas
        ref={scatterCanvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 w-full h-full block"
      />
    </div>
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
        <div className="text-[11px] text-[#FF9100]">READY</div>
        <div className="mt-1 text-[13px] text-[#F1EEE7]">HOW THE SCORE ADDS UP</div>
      </div>
    </div>
  );
}

export function BlueprintHero({
  installTarget = DEFAULT_INSTALL_TARGET,
  demoData = EXAMPLE_SHOP_DATA,
}: {
  installTarget?: InstallTarget;
  demoData?: LandingReviewData;
}) {
  const heroRef = useRef<HTMLElement | null>(null);
  const revealScrollYRef = useRef<(() => number) | null>(null);
  const [demoOpen, setDemoOpen] = useState(false);
  const totalRows = demoData.receiptRows.length;
  const [problemState, setProblemState] = useState<ProblemState>({
    hours: demoData.riskScore,
    activeIdx: Math.max(0, totalRows - 1),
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
            const step = Math.min(totalRows, Math.round(sub * totalRows));
            const nextIdx = step - 1;
            const nextHours = step === 0 ? 0 : (demoData.receiptRows[nextIdx]?.cumPts ?? 0);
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
        setProblemState({
          hours: demoData.riskScore,
          activeIdx: Math.max(0, totalRows - 1),
          progress: 1,
        });
      };
    });

    return () => mm.revert();
  }, [demoData, totalRows]);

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
                  PULL REQUEST IMPACT CHECKS BEFORE YOU MERGE.
                </p>

                <h1
                  className="ca-boot-mask font-sans text-[clamp(2.45rem,3.6vw,3.35rem)] font-medium leading-[1.03] tracking-[-0.03em] text-[#232323]"
                  style={{ '--boot-delay': '310ms' } as CSSProperties}
                >
                  Know what your pull request will break.
                </h1>

                <p
                  className="ca-boot-mask text-[16px] sm:text-[17.5px] leading-[1.45] text-[#5B5A56] max-w-[44ch]"
                  style={{ '--boot-delay': '410ms' } as CSSProperties}
                >
                  Cortex finds the code that depends on your change, checks your
                  architecture rules and comments on the pull request before you merge.
                </p>

                <div
                  className="ca-boot-mask pt-2 flex flex-wrap items-center gap-3"
                  style={{ '--boot-delay': '500ms' } as CSSProperties}
                >
                  <TicketButton
                    left="INSTALL"
                    right="ON GITHUB"
                    variant="dark"
                    notchBg="#F1EEE7"
                    href={installTarget.href}
                    external={installTarget.external}
                  />
                  <button
                    type="button"
                    onClick={() => setDemoOpen(true)}
                    className="ca-roll-trigger ca-focus inline-flex items-center justify-center px-5 h-[40px] rounded-[5px] bg-[#E2DFD7] text-[#232323] font-mono text-[12px] font-medium uppercase tracking-[0.05em] hover:bg-[#D8D4CA] transition-colors cursor-pointer"
                  >
                    <RollText text="SEE AN EXAMPLE" />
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
            <div className="lg:hidden relative w-full min-h-[420px] bg-[#191919] overflow-hidden">
              <HeroAsciiMark compact />
              <div className="relative z-10 h-full min-h-[420px] flex flex-col justify-between p-5 pointer-events-none">
                <div className="inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.12em] text-[#C8C6BE]">
                  <span className="size-1.5 rounded-full bg-[#FF9100]" />
                  <span>{demoData.graphHeader}</span>
                </div>
                <div className="pt-4 bg-gradient-to-t from-[#191919] via-[#191919]/50 to-transparent flex flex-wrap items-center justify-between gap-2 font-mono text-[10.5px] uppercase tracking-[0.08em] text-[#8E8C84]">
                  <span>{demoData.shortLabel}</span>
                  <span className="inline-flex items-center gap-1.5 text-[#DEDEDE]">
                    <span className="size-1.5 rounded-full bg-[#FF9100]" />
                    {demoData.compactTelemetrySummary}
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
                  <HeroAsciiMark />
                  <div className="relative z-10 h-full flex flex-col justify-between px-10 pt-24 pb-10 pr-36 pointer-events-none">
                    <div className="inline-flex items-center gap-2 font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#C8C6BE]">
                      <span className="size-1.5 rounded-full bg-[#FF9100]" />
                      <span>{demoData.graphHeader}</span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10.5px] uppercase tracking-[0.08em] text-[#8E8C84]">
                      <span>{demoData.shortLabel}</span>
                      <span className="inline-flex items-center gap-1.5 text-[#DEDEDE]">
                        <span className="relative size-1.5 inline-flex items-center justify-center">
                          <span className="ca-status-ping absolute inset-0 rounded-full bg-[#FF9100]" />
                          <span className="relative size-1.5 rounded-full bg-[#FF9100]" />
                        </span>
                        {demoData.telemetrySummary}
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
            demoData={demoData}
          />
        </div>
      </section>

      <WatchDemoDialog
        open={demoOpen}
        onClose={() => setDemoOpen(false)}
        steps={demoData.demoSteps}
        sourceLabel={demoData.sourceLabel}
      />
    </>
  );
}
