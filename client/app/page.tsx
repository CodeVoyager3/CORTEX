import { SmoothScrollProvider } from '@/components/blueprint/smooth-scroll';
import { BlueprintNav } from '@/components/blueprint/blueprint-nav';
import { BlueprintHero } from '@/components/blueprint/blueprint-hero';
import { BlueprintPipeline } from '@/components/blueprint/blueprint-pipeline';
import { BlueprintIde } from '@/components/blueprint/blueprint-ide';
import { BlueprintGuardrails } from '@/components/blueprint/blueprint-guardrails';
import { BlueprintQuickstart } from '@/components/blueprint/blueprint-quickstart';
import { BlueprintFaq } from '@/components/blueprint/blueprint-faq';
import { BlueprintFooter } from '@/components/blueprint/blueprint-footer';
import { getLandingData } from '@/components/blueprint/live-data';

export const revalidate = 3600;

export default async function HomePage() {
  const { installTarget, demoData } = await getLandingData();

  return (
    <SmoothScrollProvider>
      <div className="min-h-screen bg-[#F1EEE7] text-[#232323] selection:bg-[#232323] selection:text-[#F1EEE7] overflow-x-clip">
        <BlueprintNav />
        <main>
          <BlueprintHero installTarget={installTarget} demoData={demoData} />
          <BlueprintPipeline />
          <BlueprintIde />
          <BlueprintGuardrails />
          <BlueprintQuickstart installTarget={installTarget} />
          <BlueprintFaq installTarget={installTarget} />
        </main>
        <BlueprintFooter installTarget={installTarget} />
      </div>
    </SmoothScrollProvider>
  );
}
