import HeroSection from '@/components/tailark/hero-section-1'
import { ResendReveal } from '@/components/tailark/resend-reveal'
import ResendIntegrateSection from '@/components/tailark/resend-integrate'
import ResendDxBento from '@/components/tailark/resend-dx-bento'
import ResendControlSection from '@/components/tailark/resend-control'
import ResendEditorSplit from '@/components/tailark/resend-editor-split'
import ResendAnalyticsBento from '@/components/tailark/resend-analytics-bento'
import ResendControlBand from '@/components/tailark/resend-control-band'
import FAQs from '@/components/tailark/faqs-1'
import CallToAction from '@/components/tailark/call-to-action-1'
import FooterSection from '@/components/tailark/footer-1'

export default function HomePage() {
  return (
    <div className="min-h-screen bg-black text-[#f0f0f0] overflow-x-clip">
      <HeroSection />
      <ResendReveal>
        <ResendIntegrateSection />
      </ResendReveal>
      <ResendReveal>
        <ResendDxBento />
      </ResendReveal>
      <ResendReveal>
        <ResendControlSection />
      </ResendReveal>
      <ResendReveal>
        <ResendEditorSplit />
      </ResendReveal>
      <ResendReveal>
        <ResendAnalyticsBento />
      </ResendReveal>
      <ResendReveal>
        <ResendControlBand />
      </ResendReveal>
      <ResendReveal>
        <FAQs />
      </ResendReveal>
      <ResendReveal>
        <CallToAction />
      </ResendReveal>
      <FooterSection />
    </div>
  )
}
