'use client';

import { useState } from 'react';
import { OdometerNumber } from './primitives';

export interface ProblemState {
  hours: number;
  activeIdx: number;
  progress: number;
}

interface ReceiptTask {
  day: string;
  dayHrs: string;
  label: string;
  hrs: string;
  cumHrs: number;
}

const RECEIPT_DAYS: Array<{ day: string; total: string; tasks: ReceiptTask[] }> = [
  {
    day: 'DAY 01',
    total: '~8 HRS',
    tasks: [
      { day: 'DAY 01', dayHrs: '~8 HRS', label: 'SIGNATURE CHANGE BREAKS CALLERS', hrs: '~5', cumHrs: 5 },
      { day: 'DAY 01', dayHrs: '~8 HRS', label: 'MANUAL GREP ACROSS MONOREPO', hrs: '~3', cumHrs: 8 },
    ],
  },
  {
    day: 'DAY 02',
    total: '~8 HRS',
    tasks: [
      { day: 'DAY 02', dayHrs: '~8 HRS', label: 'CHASING 2-HOP & 3-HOP CALL SITES', hrs: '~4', cumHrs: 12 },
      { day: 'DAY 02', dayHrs: '~8 HRS', label: 'RE-READING .MAP() & .TRIM() NOISE', hrs: '~3', cumHrs: 15 },
      { day: 'DAY 02', dayHrs: '~8 HRS', label: 'FOLLOW-UP HOTFIX PR REVIEWS', hrs: '~1', cumHrs: 16 },
    ],
  },
  {
    day: 'DAY 03',
    total: '~8 HRS',
    tasks: [
      { day: 'DAY 03', dayHrs: '~8 HRS', label: 'API-TO-WORKER LAYER VIOLATIONS', hrs: '~3', cumHrs: 19 },
      { day: 'DAY 03', dayHrs: '~8 HRS', label: 'REVERTING UNREVIEWED IMPORTS', hrs: '~3', cumHrs: 22 },
      { day: 'DAY 03', dayHrs: '~8 HRS', label: 'RE-EXPLAINING BOUNDARIES IN PR', hrs: '~2', cumHrs: 24 },
    ],
  },
  {
    day: 'DAY 04',
    total: '~8 HRS',
    tasks: [
      { day: 'DAY 04', dayHrs: '~8 HRS', label: 'STALE DEFAULT-BRANCH LINE DIFFS', hrs: '~4', cumHrs: 28 },
      { day: 'DAY 04', dayHrs: '~8 HRS', label: 'VERIFYING @/ ALIAS TARGET FILES', hrs: '~3', cumHrs: 31 },
      { day: 'DAY 04', dayHrs: '~8 HRS', label: 'RE-RUNNING SKIPPED AI REVIEWS', hrs: '~1', cumHrs: 32 },
    ],
  },
  {
    day: 'DAY 05',
    total: '~8 HRS',
    tasks: [
      { day: 'DAY 05', dayHrs: '~8 HRS', label: 'UNTESTED HIGH-FAN-IN HOTSPOTS', hrs: '~5', cumHrs: 37 },
      { day: 'DAY 05', dayHrs: '~8 HRS', label: 'POST-MERGE REGRESSION TRIAGE', hrs: '~3', cumHrs: 40 },
    ],
  },
];

export const PROBLEM_TASKS = RECEIPT_DAYS.flatMap((d) => d.tasks);
export const PROBLEM_TASK_COUNT = PROBLEM_TASKS.length;

export function BlueprintProblemSection({
  state,
  onSelectTask,
  className = '',
}: {
  state?: ProblemState;
  onSelectTask?: (next: ProblemState) => void;
  className?: string;
}) {
  const [internalState, setInternalState] = useState<ProblemState>({
    hours: 40,
    activeIdx: PROBLEM_TASK_COUNT - 1,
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

  let runningFlatIdx = 0;

  return (
    <section
      id="problem"
      className={`relative bg-[#F1EEE7] text-[#232323] scroll-mt-0 ${className}`.trim()}
    >
      <div className="problem-stage relative w-full min-h-[100svh] lg:h-full max-w-[1440px] mx-auto px-6 sm:px-12 lg:px-20 py-16 lg:py-16 flex items-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-10 items-center">
          {/* Left: Headline + Monumental Scroll-Scrubbed Odometer (~00 → ~40) */}
          <div className="lg:col-span-6 space-y-8">
            <div className="space-y-4">
              <h2 className="font-sans text-[clamp(2.25rem,3.6vw,3.15rem)] font-medium leading-[1.06] tracking-[-0.03em] text-[#232323] max-w-[15ch]">
                Blind merges cost you hours. Every single sprint.
              </h2>
              <p className="text-[16px] sm:text-[17.5px] leading-[1.45] text-[#5B5A56] max-w-[38ch]">
                This is the review debt nobody quotes for and every engineer chases after
                merge.
              </p>
            </div>

            <div className="pt-2 space-y-3">
              <OdometerNumber
                value={hours}
                prefix="~"
                minDigits={2}
                className="text-[clamp(6rem,12.5vw,11rem)] text-[#232323]"
              />
              <div className="flex flex-wrap items-center gap-2.5 font-mono text-[11px] uppercase tracking-[0.06em] text-[#5B5A56]">
                <span>HOURS LOST PER SPRINT</span>
                <span className="px-2 py-0.5 rounded-[3px] bg-[#E2DFD7] text-[#232323] font-medium">
                  EXAMPLE BREAKDOWN
                </span>
              </div>
            </div>
          </div>

          {/* Right: Monospace ASCII Receipt matching live prob-2700 / prob-4200 */}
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
                <span className="font-medium text-[#232323]">ESTIMATE</span>
                <span className="text-[#5B5A56]">NEVER QUOTED</span>
              </div>

              {/* Divider */}
              <div className="flex items-center text-[#8E8C84] select-none" aria-hidden="true">
                <span>+</span>
                <span className="flex-1 border-t border-dashed border-[#232323]/30 mx-1" />
                <span>+</span>
              </div>

              {/* Day blocks */}
              <div className="px-2 py-2 border-x border-dashed border-[#232323]/25 space-y-2.5">
                {RECEIPT_DAYS.map((group) => (
                  <div key={group.day} className="space-y-0.5">
                    <div className="flex items-center justify-between px-2 text-[#5B5A56]">
                      <span>{group.day}</span>
                      <span>{group.total}</span>
                    </div>
                    {group.tasks.map((task) => {
                      const thisIdx = runningFlatIdx++;
                      const isActive = thisIdx === activeIdx;
                      const isPast = thisIdx < activeIdx;
                      return (
                        <button
                          key={task.label}
                          type="button"
                          onClick={() =>
                            handleSelect({
                              activeIdx: thisIdx,
                              hours: task.cumHrs,
                              progress: (thisIdx + 1) / PROBLEM_TASK_COUNT,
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
                          <span className="truncate shrink-0 max-w-[78%]">{task.label}</span>
                          <span
                            aria-hidden="true"
                            className={`flex-1 border-b border-dotted min-w-[12px] ${
                              isActive ? 'border-[#F1EEE7]/40' : 'border-[#232323]/25'
                            }`}
                          />
                          <span className="shrink-0 tabular-nums">{task.hrs}</span>
                        </button>
                      );
                    })}
                  </div>
                ))}

                {/* Every merge footer row */}
                <div className="pt-2 border-t border-dashed border-[#232323]/20 px-2 space-y-0.5">
                  <div className="text-[#5B5A56]">EVERY MERGE</div>
                  <div className="flex items-center gap-2 text-[#232323]">
                    <span className="truncate">AGENT OR DEV RE-CHECKS BY HAND</span>
                    <span
                      aria-hidden="true"
                      className="flex-1 border-b border-dotted border-[#232323]/25 min-w-[12px]"
                    />
                    <span className="shrink-0">∞</span>
                  </div>
                </div>
              </div>

              {/* Bottom progress hairline matching reference prob-2700 */}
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
