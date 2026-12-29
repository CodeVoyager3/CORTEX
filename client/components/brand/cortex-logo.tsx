import { cn } from '@/lib/utils';
import { COLOR } from './tokens';

/** One blade on the +x axis, drawn at the origin of a -50..50 viewBox. */
export const BLADE = 'M19 -7 L38 -15 L43 3 L20 7 Z';
/** Five blades form a C; the sixth, at 0°, is the change landing in the gap. */
export const BLADE_ANGLES = [60, 120, 180, 240, 300];
export const CHANGE_OFFSET = 4;

/** The Cortex mark. Blades use `currentColor`; the change is always lilac. */
export function CortexMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="-50 -50 100 100"
      aria-hidden="true"
      strokeWidth={7}
      strokeLinejoin="round"
      className={cn('size-6 shrink-0 overflow-visible', className)}
    >
      <g fill="currentColor" stroke="currentColor">
        {BLADE_ANGLES.map((a) => (
          <path key={a} d={BLADE} transform={`rotate(${a})`} />
        ))}
      </g>
      <path d={BLADE} transform={`translate(${CHANGE_OFFSET} 0)`} fill={COLOR.lilac} stroke={COLOR.lilac} />
    </svg>
  );
}

interface CortexLogoProps {
  className?: string;
  markClassName?: string;
  textClassName?: string;
}

/** Horizontal lockup: mark + wordmark. */
export function CortexLogo({ className, markClassName, textClassName }: CortexLogoProps) {
  return (
    <span className={cn('inline-flex items-center gap-2.5 select-none', className)}>
      <CortexMark className={cn('size-6', markClassName)} />
      <span className={cn('text-[19px] font-medium leading-none tracking-[0.02em]', textClassName)}>
        CORTEX
      </span>
    </span>
  );
}
