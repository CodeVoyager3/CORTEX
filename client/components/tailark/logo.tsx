import { CortexLogo, CortexMark } from '@/components/brand/cortex-logo'

export const Logo = ({ className, uniColor }: { className?: string; uniColor?: boolean }) => {
    return <CortexLogo className={className} variant={uniColor ? 'mono' : 'gradient'} />
}

export const LogoIcon = ({ className, uniColor }: { className?: string; uniColor?: boolean }) => {
    return <CortexMark className={className} variant={uniColor ? 'mono' : 'gradient'} />
}
