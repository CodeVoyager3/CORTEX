import Image from 'next/image'
import { cn } from '@/lib/utils'

export const Logo = ({ className }: { className?: string; uniColor?: boolean }) => {
    return (
        <span className={cn('inline-flex items-center gap-2.5 text-foreground font-semibold tracking-tight', className)}>
            <Image
                src="/logo.png"
                alt="CORTEX logo"
                width={28}
                height={28}
                className="size-7 rounded-md object-contain"
            />
            <span className="text-base font-semibold tracking-tight">CORTEX</span>
        </span>
    )
}

export const LogoIcon = ({ className }: { className?: string; uniColor?: boolean }) => {
    return (
        <Image
            src="/logo.png"
            alt="CORTEX logo"
            width={32}
            height={32}
            className={cn('size-8 rounded-md object-contain', className)}
        />
    )
}
