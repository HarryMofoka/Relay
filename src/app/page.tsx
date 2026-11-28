import { HeroSection } from "@/components/HeroSection";
import { LogoMarqueeStrip } from "@/components/LogoMarqueeStrip";
import { BentoSection } from "@/components/BentoSection";
import { FailureRecoverySimulator } from "@/components/FailureRecoverySimulator";
import { ArchitectureJourney } from "@/components/ArchitectureJourney";
import { CoreCapabilitiesSection } from "@/components/CoreCapabilitiesSection";
import { DeveloperShowcaseSection } from "@/components/DeveloperShowcaseSection";
import { FaqAndCtaSection } from "@/components/FaqAndCtaSection";
import { MasterFooter } from "@/components/MasterFooter";

export default function HomePage() {
  return (
    <div className="min-h-screen flex flex-col">
      <HeroSection />
      <LogoMarqueeStrip />
      <BentoSection />
      <FailureRecoverySimulator />
      <ArchitectureJourney />
      <CoreCapabilitiesSection />
      <DeveloperShowcaseSection />
      <FaqAndCtaSection />
      <MasterFooter />
    </div>
  );
}
