"use client";

/**
 * Lightweight, opt-in Solana injected browser wallet bridge (Phantom, Solflare, Backpack).
 * Strictly zero forced prompts — only invoked when the user explicitly clicks "Connect Signing Key".
 * Never handles or exposes private keys or seed phrases.
 */

export interface InjectedSolanaProvider {
  isPhantom?: boolean;
  isSolflare?: boolean;
  isBackpack?: boolean;
  publicKey?: { toBase58: () => string; toString: () => string };
  connect: () => Promise<{ publicKey: { toBase58: () => string; toString: () => string } }>;
  disconnect?: () => Promise<void>;
  signMessage: (
    message: Uint8Array,
    display?: string
  ) => Promise<{ signature: Uint8Array } | Uint8Array>;
  signAndSendTransaction?: (
    transaction: unknown
  ) => Promise<{ signature: string } | string>;
}

interface SolanaWindow extends Window {
  phantom?: { solana?: InjectedSolanaProvider };
  solflare?: InjectedSolanaProvider;
  solana?: InjectedSolanaProvider;
}

export function detectInjectedSolanaProvider(): {
  provider: InjectedSolanaProvider;
  label: string;
} | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as SolanaWindow;
  if (w.phantom?.solana) return { provider: w.phantom.solana, label: "Phantom" };
  if (w.solflare) return { provider: w.solflare, label: "Solflare" };
  if (w.solana) {
    const label = w.solana.isPhantom
      ? "Phantom"
      : w.solana.isBackpack
      ? "Backpack"
      : "Browser Signing Key";
    return { provider: w.solana, label };
  }
  return null;
}

export function uint8ToBase64(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}
