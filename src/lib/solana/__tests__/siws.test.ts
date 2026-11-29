import crypto from "crypto";
import { describe, expect, it } from "vitest";
import { PublicKey } from "@solana/web3.js";
import {
  buildSiwsChallengeMessage,
  verifySolanaEd25519Signature,
} from "@/lib/solana/siws";

describe("SIWS Ed25519 Wallet Ownership Verification", () => {
  it("verifies valid Ed25519 signatures and rejects tampered messages or wrong keys", () => {
    const { publicKey, privateKey } = crypto.generateKeyPairSync("ed25519");
    const spki = publicKey.export({ format: "der", type: "spki" }) as Buffer;
    const rawPubBytes = spki.subarray(spki.length - 32);
    const solanaPubkey = new PublicKey(rawPubBytes).toBase58();

    const message = buildSiwsChallengeMessage({
      domain: "relay.app",
      solanaPubkey,
      nonce: "nonce-123456",
      issuedAt: "2026-11-29T00:00:00Z",
      expiresAt: "2026-11-29T00:05:00Z",
    });

    const sig = new Uint8Array(crypto.sign(null, Buffer.from(message, "utf8"), privateKey));

    expect(
      verifySolanaEd25519Signature({
        solanaPubkey,
        message,
        signatureBytes: sig,
      })
    ).toBe(true);

    // Tampered message fails
    expect(
      verifySolanaEd25519Signature({
        solanaPubkey,
        message: `${message} tampered`,
        signatureBytes: sig,
      })
    ).toBe(false);

    // Wrong wallet pubkey fails
    const other = crypto.generateKeyPairSync("ed25519");
    const otherSpki = other.publicKey.export({ format: "der", type: "spki" }) as Buffer;
    const otherPubkey = new PublicKey(otherSpki.subarray(otherSpki.length - 32)).toBase58();
    expect(
      verifySolanaEd25519Signature({
        solanaPubkey: otherPubkey,
        message,
        signatureBytes: sig,
      })
    ).toBe(false);
  });
});
