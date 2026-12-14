"use client";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body className="flex min-h-screen items-center justify-center bg-black p-6 text-white">
        <div className="max-w-md rounded-2xl border border-white/10 bg-zinc-950 p-8 text-center">
          <h2 className="text-lg font-semibold">Application Error</h2>
          <p className="mt-2 text-sm text-zinc-400">
            Relay encountered an unexpected error. Please retry to reload the workspace.
          </p>
          <button
            type="button"
            onClick={() => reset()}
            className="mt-5 rounded-xl bg-white px-5 py-2.5 text-sm font-medium text-black hover:bg-zinc-200"
          >
            Reload
          </button>
        </div>
      </body>
    </html>
  );
}
