import { CortexLogo, CortexMark } from '@/components/brand/cortex-logo'

export const Logo = ({ className }: { className?: string; uniColor?: boolean }) => {
    return <CortexLogo className={className} />
}

export const LogoIcon = ({ className }: { className?: string; uniColor?: boolean }) => {
    return <CortexMark className={className} />
}
