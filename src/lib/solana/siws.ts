import crypto from "crypto";
import { PublicKey } from "@solana/web3.js";

/**
 * SPKI DER prefix for raw 32-byte Ed25519 public keys (RFC 8410).
 * Allows native Node.js `crypto.verify(null, message, keyObj, signature)` with zero extra deps.
 */
const ED25519_SPKI_PREFIX = Buffer.from("302a300506032b6570032100", "hex");

export function buildSiwsChallengeMessage(params: {
  domain: string;
  solanaPubkey: string;
  nonce: string;
  issuedAt: string;
  expiresAt: string;
  cluster?: "devnet" | "mainnet-beta" | "localnet";
  userId?: string;
}): string {
  const lines = [
    `${params.domain} wants you to verify ownership of your Solana wallet for RELAY.`,
    "",
    `Wallet: ${params.solanaPubkey}`,
    ...(params.cluster ? [`Cluster: ${params.cluster}`] : []),
    ...(params.userId ? [`Account: ${params.userId}`] : []),
    `Nonce: ${params.nonce}`,
    `Issued At: ${params.issuedAt}`,
    `Expiration Time: ${params.expiresAt}`,
    "",
    "Signing this message links your public key for verifiable workflow records. No funds are moved.",
  ];
  return lines.join("\n");
}

/**
 * Verifies a raw 64-byte Ed25519 signature produced by a Solana wallet (Phantom/Solflare/Keypair)
 * against a base58 Solana public key and UTF-8 message string.
 */
export function verifySolanaEd25519Signature(params: {
  solanaPubkey: string;
  message: string;
  signatureBytes: Uint8Array;
}): boolean {
  try {
    if (params.signatureBytes.length !== 64) return false;
    const pubkey = new PublicKey(params.solanaPubkey);
    const rawPubkeyBytes = pubkey.toBytes();
    if (rawPubkeyBytes.length !== 32) return false;

    const derKey = Buffer.concat([ED25519_SPKI_PREFIX, Buffer.from(rawPubkeyBytes)]);
    const keyObject = crypto.createPublicKey({
      key: derKey,
      format: "der",
      type: "spki",
    });

    return crypto.verify(
      null,
      Buffer.from(params.message, "utf8"),
      keyObject,
      Buffer.from(params.signatureBytes)
    );
  } catch {
    return false;
  }
}

export function decodeBase64OrHexSignature(encoded: string): Uint8Array | null {
  const trimmed = encoded.trim();
  if (/^[0-9a-fA-F]{128}$/.test(trimmed)) {
    return new Uint8Array(Buffer.from(trimmed, "hex"));
  }
  // Strictly validate base64 alphabet and length before decoding (prevents silent char stripping)
  if (!/^[A-Za-z0-9+/]{86}={0,2}$/.test(trimmed) && !/^[A-Za-z0-9+/]{88}$/.test(trimmed)) {
    return null;
  }
  try {
    const buf = Buffer.from(trimmed, "base64");
    if (buf.length === 64) return new Uint8Array(buf);
  } catch {
    // ignore
  }
  return null;
}
