export const metadata = {
  title: "Terms of Service — Relay",
  description: "Terms of Service for the Relay workflow orchestration platform.",
};

export default function TermsPage() {
  return (
    <main className="mx-auto max-w-3xl px-6 py-20 text-zinc-100">
      <h1 className="text-3xl font-bold tracking-tight">Terms of Service</h1>
      <p className="mt-4 text-sm leading-relaxed text-zinc-400">
        Relay provides deterministic workflow orchestration, approval gating, and optional
        Solana verification tooling. By using this platform, you agree to configure authorized
        webhook destinations, safeguard workspace credentials, and review automated actions
        before enabling autonomous execution.
      </p>
    </main>
  );
}
