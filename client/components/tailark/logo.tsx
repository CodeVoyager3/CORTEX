import { cn } from '@/lib/utils'
import { GitBranch } from 'lucide-react'

export const Logo = ({ className, uniColor }: { className?: string; uniColor?: boolean }) => {
    return (
        <span className={cn('inline-flex items-center gap-2.5 text-foreground font-semibold tracking-tight', className)}>
            <span
                className={cn(
                    'flex size-7 items-center justify-center rounded-lg border',
                    uniColor
                        ? 'border-foreground/20 bg-foreground/10 text-foreground'
                        : 'border-orange-500/40 bg-orange-500/15 text-orange-600 dark:text-orange-400'
                )}
            >
                <GitBranch className="size-4" />
            </span>
            <span className="text-base font-semibold tracking-tight">CORTEX</span>
        </span>
    )
}

export const LogoIcon = ({ className, uniColor }: { className?: string; uniColor?: boolean }) => {
    return (
        <span
            className={cn(
                'inline-flex size-8 items-center justify-center rounded-lg border',
                uniColor
                    ? 'border-foreground/20 bg-foreground/10 text-foreground'
                    : 'border-orange-500/40 bg-orange-500/15 text-orange-600 dark:text-orange-400',
                className
            )}
        >
            <GitBranch className="size-4" />
        </span>
    )
}
