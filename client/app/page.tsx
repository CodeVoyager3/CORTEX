import HeroSection from '@/components/tailark/hero-section-1'
import StatsSection from '@/components/tailark/stats-2'
import FeaturesSection from '@/components/tailark/features-5'
import IntegrationsSection from '@/components/tailark/integrations-1'
import CallToAction from '@/components/tailark/call-to-action-1'
import FAQs from '@/components/tailark/faqs-1'
import FooterSection from '@/components/tailark/footer-1'

export default function HomePage() {
  return (
    <div className="min-h-screen bg-background text-foreground overflow-x-clip">
      <HeroSection />
      <StatsSection />
      <FeaturesSection />
      <IntegrationsSection />
      <CallToAction />
      <FAQs />
      <FooterSection />
    </div>
  )
}
