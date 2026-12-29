'use client';

import { useState } from 'react';
import { OdometerNumber } from './primitives';
import { EXAMPLE_SHOP_DATA, type LandingReviewData } from './live-data';

export interface ProblemState {
  hours: number;
  activeIdx: number;
  progress: number;
}

export const PROBLEM_TASKS = EXAMPLE_SHOP_DATA.receiptRows.map((row) => ({
  day: row.group,
  dayHrs: row.groupPts,
  label: row.label,
  hrs: row.pts,
  cumHrs: row.cumPts,
}));
export const PROBLEM_TASK_COUNT = PROBLEM_TASKS.length;

export function BlueprintProblemSection({
  state,
  onSelectTask,
  demoData = EXAMPLE_SHOP_DATA,
  className = '',
}: {
  state?: ProblemState;
  onSelectTask?: (next: ProblemState) => void;
  demoData?: LandingReviewData;
  className?: string;
}) {
  const rows = demoData.receiptRows;
  const totalScore = demoData.riskScore;

  const [internalState, setInternalState] = useState<ProblemState>({
    hours: totalScore,
    activeIdx: Math.max(0, rows.length - 1),
    progress: 1,
  });

  const current = state ?? internalState;
  const { hours, activeIdx, progress } = current;

  const handleSelect = (next: ProblemState) => {
    if (onSelectTask) {
      onSelectTask(next);
    } else {
      setInternalState(next);
    }
  };

  return (
    <section
      id="problem"
      className={`relative bg-[#F1EEE7] text-[#232323] scroll-mt-0 ${className}`.trim()}
    >
      <div className="problem-stage relative w-full min-h-[100svh] lg:h-full max-w-[1440px] mx-auto px-6 sm:px-12 lg:px-20 py-16 lg:py-16 flex items-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-10 items-center">
          {/* Left: Headline + Monumental Scroll-Scrubbed Risk Score Odometer (00 → 46) */}
          <div className="lg:col-span-6 space-y-8">
            <div className="space-y-4">
              <h2 className="font-sans text-[clamp(2.25rem,3.6vw,3.15rem)] font-medium leading-[1.06] tracking-[-0.03em] text-[#232323] max-w-[15ch]">
                Know the risk score before you hit merge.
              </h2>
              <p className="text-[16px] sm:text-[17.5px] leading-[1.45] text-[#5B5A56] max-w-[38ch]">
                Every score is built from plain, visible signals in your pull
                request—never a black box.
              </p>
            </div>

            <div className="pt-2 space-y-3">
              <OdometerNumber
                value={hours}
                minDigits={2}
                className="text-[clamp(6rem,12.5vw,11rem)] text-[#232323]"
              />
              <div className="flex flex-wrap items-center gap-2.5 font-mono text-[11px] uppercase tracking-[0.06em] text-[#5B5A56]">
                <span>RISK SCORE OF 100 · {demoData.riskTier.toUpperCase()} · {demoData.affectedFiles} FILES</span>
                <span className="px-2 py-0.5 rounded-[3px] bg-[#E2DFD7] text-[#232323] font-medium">
                  {demoData.sourceLabel.toUpperCase()}
                </span>
              </div>
            </div>
          </div>

          {/* Right: Monospace ASCII Score Receipt */}
          <div className="lg:col-span-6 flex lg:justify-end">
            <div className="w-full max-w-[500px] font-mono text-[11px] sm:text-[11.5px] uppercase tracking-[0.03em] text-[#232323]">
              {/* Top ASCII rule */}
              <div className="flex items-center text-[#8E8C84] select-none" aria-hidden="true">
                <span>+</span>
                <span className="flex-1 border-t border-dashed border-[#232323]/30 mx-1" />
                <span>+</span>
              </div>

              {/* Header */}
              <div className="flex items-center justify-between px-4 py-3 border-x border-dashed border-[#232323]/25">
                <span className="font-medium text-[#232323]">RISK BREAKDOWN</span>
                <span className="text-[#5B5A56]">TOTAL {totalScore} OF 100</span>
              </div>

              {/* Divider */}
              <div className="flex items-center text-[#8E8C84] select-none" aria-hidden="true">
                <span>+</span>
                <span className="flex-1 border-t border-dashed border-[#232323]/30 mx-1" />
                <span>+</span>
              </div>

              {/* Score blocks */}
              <div className="px-2 py-2 border-x border-dashed border-[#232323]/25 space-y-2.5">
                {rows.map((row, idx) => {
                  const isActive = idx === activeIdx;
                  const isPast = idx < activeIdx;
                  return (
                    <div key={row.group} className="space-y-0.5">
                      <div className="flex items-center justify-between px-2 text-[#5B5A56]">
                        <span>{row.group}</span>
                        <span>{row.groupPts}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          handleSelect({
                            activeIdx: idx,
                            hours: row.cumPts,
                            progress: (idx + 1) / Math.max(1, rows.length),
                          })
                        }
                        className={`w-full flex items-center gap-2 px-2 py-1 text-left transition-colors duration-150 cursor-pointer ${
                          isActive
                            ? 'bg-[#191919] text-[#F1EEE7]'
                            : isPast
                            ? 'text-[#232323]'
                            : 'text-[#5B5A56]/80 hover:text-[#232323]'
                        }`}
                      >
                        <span className="truncate shrink-0 max-w-[78%]">{row.label}</span>
                        <span
                          aria-hidden="true"
                          className={`flex-1 border-b border-dotted min-w-[12px] ${
                            isActive ? 'border-[#F1EEE7]/40' : 'border-[#232323]/25'
                          }`}
                        />
                        <span className="shrink-0 tabular-nums">{row.pts}</span>
                      </button>
                    </div>
                  );
                })}

                {/* Footer total row */}
                <div className="pt-2 border-t border-dashed border-[#232323]/20 px-2 space-y-0.5">
                  <div className="text-[#5B5A56]">TOTAL SCORE</div>
                  <div className="flex items-center gap-2 text-[#232323]">
                    <span className="truncate">GUIDE TO WHERE TO LOOK · NOT FAILURE ODDS</span>
                    <span
                      aria-hidden="true"
                      className="flex-1 border-b border-dotted border-[#232323]/25 min-w-[12px]"
                    />
                    <span className="shrink-0">{totalScore} / 100</span>
                  </div>
                </div>
              </div>

              {/* Bottom progress hairline */}
              <div className="relative h-[2px] w-full bg-[#232323]/15 overflow-hidden">
                <div
                  className="h-full bg-[#191919] transition-[width] duration-150"
                  style={{ width: `${Math.max(4, progress * 100)}%` }}
                />
              </div>
              <div className="flex items-center text-[#8E8C84] select-none mt-1" aria-hidden="true">
                <span>+</span>
                <span className="flex-1 border-t border-dashed border-[#232323]/30 mx-1" />
                <span>+</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export function BlueprintProblem() {
  return <BlueprintProblemSection />;
}
