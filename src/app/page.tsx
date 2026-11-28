import { CinematicHero } from "@/components/CinematicHero";
import { FluidWorkflowDiagram } from "@/components/FluidWorkflowDiagram";
import { LiveRecoveryDiagram } from "@/components/LiveRecoveryDiagram";
import { SafetyFlowDiagrams } from "@/components/SafetyFlowDiagrams";
import { MinimalFaqAndCta } from "@/components/MinimalFaqAndCta";
import { MasterFooter } from "@/components/MasterFooter";

export default function HomePage() {
  return (
    <div
      className="min-h-screen bg-black text-white overflow-x-hidden relative"
      style={{ fontFamily: "'Inter', sans-serif" }}
    >
      {/* Full-viewport video + parallax + fixed liquid-glass header + hero */}
      <CinematicHero />

      {/* Fluid diagram storytelling layered calmly over atmospheric backdrop */}
      <main
        className="relative z-10 bg-gradient-to-b from-black/30 via-black/82 to-black/95"
        style={{ fontFamily: "'Barlow', sans-serif" }}
      >
        <FluidWorkflowDiagram />
        <LiveRecoveryDiagram />
        <SafetyFlowDiagrams />
        <MinimalFaqAndCta />
      </main>

      {/* Recolored Master Footer (exact same layout) */}
      <div className="relative z-10 bg-black/95" style={{ fontFamily: "'Barlow', sans-serif" }}>
        <MasterFooter />
      </div>
    </div>
  );
}
