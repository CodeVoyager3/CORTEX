import { HeroHeader } from '@/components/tailark/hero-section-1-header'
import HeroSection from '@/components/ui/hero-13'
import StatsSection from '@/components/ui/stats-4'
import FeaturesSection from '@/components/tailark/features-5'
import IntegrationsSection from '@/components/tailark/integrations-1'
import CallToAction from '@/components/tailark/call-to-action-1'
import FAQs from '@/components/tailark/faqs-1'
import FooterSection from '@/components/tailark/footer-1'

export default function HomePage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <HeroHeader />
      <div className="pt-16">
        <HeroSection />
      </div>
      <StatsSection />
      <FeaturesSection />
      <IntegrationsSection />
      <CallToAction />
      <FAQs />
      <FooterSection />
    </div>
  )
}
