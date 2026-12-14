export const metadata = {
  title: "Privacy Policy — Relay",
  description: "Privacy Policy for the Relay workflow orchestration platform.",
};

export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-3xl px-6 py-20 text-zinc-100">
      <h1 className="text-3xl font-bold tracking-tight">Privacy Policy</h1>
      <p className="mt-4 text-sm leading-relaxed text-zinc-400">
        Relay isolates workspace data with PostgreSQL Row-Level Security (RLS), encrypts
        integration credentials at rest with envelope encryption, and redacts sensitive tokens
        from structured logs and audit trails.
      </p>
    </main>
  );
}
