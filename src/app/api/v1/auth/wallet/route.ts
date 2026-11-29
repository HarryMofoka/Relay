import crypto from "crypto";
import { z } from "zod";
import { PublicKey } from "@solana/web3.js";
import { apiError, apiJson } from "@/lib/api/http";
import { getAuthenticatedSession } from "@/lib/supabase/server";
import {
  buildSiwsChallengeMessage,
  decodeBase64OrHexSignature,
  verifySolanaEd25519Signature,
} from "@/lib/solana/siws";

const ChallengeSchema = z.object({
  action: z.literal("challenge"),
  solanaPubkey: z.string().trim().min(32).max(48),
});

const VerifySchema = z.object({
  action: z.literal("verify"),
  solanaPubkey: z.string().trim().min(32).max(48),
  nonce: z.string().trim().min(8).max(128),
  signatureBase64: z.string().trim().min(64).max(200),
  walletLabel: z.string().trim().min(1).max(60).optional(),
  cluster: z.enum(["devnet", "mainnet-beta", "localnet"]).default("devnet"),
});

const WalletPostSchema = z.discriminatedUnion("action", [ChallengeSchema, VerifySchema]);

export async function GET() {
  const { supabase, user } = await getAuthenticatedSession();
  if (!user) return apiError(401, "AUTH_REQUIRED", "Authentication required.");

  const { data, error } = await supabase
    .from("user_wallets")
    .select("wallet_id, solana_pubkey, wallet_label, cluster, verified_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  if (error) return apiError(500, "DB_ERROR", "Failed loading linked wallets.");
  return apiJson({ items: data ?? [] });
}

export async function POST(request: Request) {
  const { supabase, user } = await getAuthenticatedSession();
  if (!user) return apiError(401, "AUTH_REQUIRED", "Authentication required.");

  const raw = await request.json().catch(() => null);
  const parsed = WalletPostSchema.safeParse(raw);
  if (!parsed.success) {
    return apiError(422, "VALIDATION_ERROR", "Invalid wallet verification request.");
  }

  let canonicalPubkey: string;
  try {
    canonicalPubkey = new PublicKey(parsed.data.solanaPubkey).toBase58();
  } catch {
    return apiError(422, "INVALID_PUBKEY", "Provided Solana public key is not valid base58.");
  }

  if (parsed.data.action === "challenge") {
    const nonce = crypto.randomBytes(16).toString("hex");
    const issuedAt = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();
    const domain = new URL(request.url).host;
    const message = buildSiwsChallengeMessage({
      domain,
      solanaPubkey: canonicalPubkey,
      nonce,
      issuedAt,
      expiresAt,
    });

    const { error } = await supabase.from("wallet_auth_challenges").insert({
      user_id: user.id,
      solana_pubkey: canonicalPubkey,
      nonce,
      message,
      expires_at: expiresAt,
    });

    if (error) return apiError(500, "CHALLENGE_CREATE_FAILED", "Could not create wallet challenge.");
    return apiJson({ nonce, message, expires_at: expiresAt }, 201);
  }

  // Verify signed single-use challenge
  const { data: challenge } = await supabase
    .from("wallet_auth_challenges")
    .select("*")
    .eq("user_id", user.id)
    .eq("solana_pubkey", canonicalPubkey)
    .eq("nonce", parsed.data.nonce)
    .is("consumed_at", null)
    .single();

  if (!challenge) {
    return apiError(404, "CHALLENGE_NOT_FOUND", "Challenge not found or already used.");
  }

  if (new Date(challenge.expires_at).getTime() < Date.now()) {
    return apiError(410, "CHALLENGE_EXPIRED", "Wallet challenge expired. Request a fresh challenge.");
  }

  const sigBytes = decodeBase64OrHexSignature(parsed.data.signatureBase64);
  if (
    !sigBytes ||
    !verifySolanaEd25519Signature({
      solanaPubkey: canonicalPubkey,
      message: challenge.message,
      signatureBytes: sigBytes,
    })
  ) {
    return apiError(401, "INVALID_WALLET_SIGNATURE", "Ed25519 wallet signature verification failed.");
  }

  const now = new Date().toISOString();
  await supabase
    .from("wallet_auth_challenges")
    .update({ consumed_at: now })
    .eq("challenge_id", challenge.challenge_id);

  const { data: wallet, error: upsertErr } = await supabase
    .from("user_wallets")
    .upsert(
      {
        user_id: user.id,
        solana_pubkey: canonicalPubkey,
        wallet_label: parsed.data.walletLabel ?? "Connected Wallet",
        cluster: parsed.data.cluster,
        verified_at: now,
      },
      { onConflict: "solana_pubkey" }
    )
    .select("wallet_id, solana_pubkey, wallet_label, cluster, verified_at")
    .single();

  if (upsertErr || !wallet) {
    return apiError(409, "WALLET_LINK_CONFLICT", "Wallet could not be linked to this account.");
  }

  return apiJson({ item: wallet }, 201);
}

export async function DELETE(request: Request) {
  const { supabase, user } = await getAuthenticatedSession();
  if (!user) return apiError(401, "AUTH_REQUIRED", "Authentication required.");

  const { searchParams } = new URL(request.url);
  const walletId = searchParams.get("walletId");
  if (!walletId) return apiError(422, "VALIDATION_ERROR", "Specify walletId to disconnect.");

  await supabase
    .from("user_wallets")
    .delete()
    .eq("user_id", user.id)
    .eq("wallet_id", walletId);

  return apiJson({ removed: walletId });
}
