import { SolarHero } from "@/components/SolarHero";
import { LogoMarqueeStrip } from "@/components/LogoMarqueeStrip";
import { WorkspacePreviewSection } from "@/components/WorkspacePreviewSection";
import { BentoSection } from "@/components/BentoSection";
import { FailureRecoverySimulator } from "@/components/FailureRecoverySimulator";
import { ArchitectureJourney } from "@/components/ArchitectureJourney";
import { CoreCapabilitiesSection } from "@/components/CoreCapabilitiesSection";
import { DeveloperShowcaseSection } from "@/components/DeveloperShowcaseSection";
import { FaqAndCtaSection } from "@/components/FaqAndCtaSection";
import { MasterFooter } from "@/components/MasterFooter";

export default function HomePage() {
  return (
    <main className="min-h-screen flex flex-col bg-black text-white">
      <SolarHero />
      <LogoMarqueeStrip />
      <WorkspacePreviewSection />
      <BentoSection />
      <FailureRecoverySimulator />
      <ArchitectureJourney />
      <CoreCapabilitiesSection />
      <DeveloperShowcaseSection />
      <FaqAndCtaSection />
      <MasterFooter />
    </main>
  );
}
