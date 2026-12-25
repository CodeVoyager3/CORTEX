import { cn } from '@/lib/utils';

interface CortexMarkProps {
  className?: string;
  variant?: 'mono' | 'gradient';
  strokeWidth?: number;
}

/**
 * Minimal geometric monochrome SVG mark for Cortex.
 * Uses `currentColor` for crisp rendering on pure black or stark white canvases.
 */
export function CortexMark({
  className,
  strokeWidth = 3.2,
}: CortexMarkProps) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={cn('size-6 shrink-0 text-foreground', className)}
    >
      <g stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
        <path d="M32 10 C39 10 41 18 32 32 C23 18 25 10 32 10 Z" />
        <path d="M54 32 C54 39 46 41 32 32 C46 23 54 25 54 32 Z" />
        <path d="M32 54 C25 54 23 46 32 32 C41 46 39 54 32 54 Z" />
        <path d="M10 32 C10 25 18 23 32 32 C18 41 10 39 10 32 Z" />
        <path d="M16.5 16.5 C23.5 16.5 28 22.5 32 32 C22.5 28 16.5 23.5 16.5 16.5 Z" />
        <path d="M47.5 16.5 C47.5 23.5 41.5 28 32 32 C36 22.5 40.5 16.5 47.5 16.5 Z" />
        <path d="M47.5 47.5 C40.5 47.5 36 41.5 32 32 C41.5 36 47.5 40.5 47.5 47.5 Z" />
        <path d="M16.5 47.5 C16.5 40.5 22.5 36 32 32 C28 41.5 23.5 47.5 16.5 47.5 Z" />
      </g>
    </svg>
  );
}

interface CortexLogoProps {
  className?: string;
  markClassName?: string;
  textClassName?: string;
  variant?: 'mono' | 'gradient';
}

/**
 * Primary horizontal lockup: minimal monochrome SVG mark + editorial serif wordmark.
 */
export function CortexLogo({
  className,
  markClassName,
  textClassName,
}: CortexLogoProps) {
  return (
    <span className={cn('inline-flex items-center gap-2 select-none text-foreground', className)}>
      <CortexMark className={cn('size-5', markClassName)} />
      <span
        className={cn(
          'font-editorial text-[23px] leading-none tracking-[-0.02em] text-foreground',
          textClassName,
        )}
      >
        Cortex
      </span>
    </span>
  );
}
