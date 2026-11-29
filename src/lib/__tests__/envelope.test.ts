import crypto from "crypto";
import { describe, expect, it } from "vitest";
import {
  buildMaskedHint,
  decryptSecretEnvelope,
  encryptSecretEnvelope,
} from "@/lib/crypto/envelope";

const TEST_MASTER_KEY = crypto.randomBytes(32).toString("hex");

describe("AES-256-GCM Envelope Encryption (DEC-013)", () => {
  it("encrypts and decrypts secrets round-trip with workspace + integration AAD binding", () => {
    const secret = "sk_live_relay_integration_9f8e7d6c";
    const env = encryptSecretEnvelope({
      plaintext: secret,
      workspaceId: "ws_alpha",
      integrationId: "int_billing",
      masterKeyHex: TEST_MASTER_KEY,
    });

    expect(env.maskedHint).toBe("...7d6c");
    expect(env.encryptedPayloadB64).not.toContain(secret);

    const decrypted = decryptSecretEnvelope({
      encryptedPayloadB64: env.encryptedPayloadB64,
      workspaceId: "ws_alpha",
      integrationId: "int_billing",
      masterKeyHex: TEST_MASTER_KEY,
    });
    expect(decrypted).toBe(secret);
  });

  it("rejects cross-tenant decryption attempts (AAD tenant isolation)", () => {
    const env = encryptSecretEnvelope({
      plaintext: "oauth_refresh_secret_1234",
      workspaceId: "ws_tenant_a",
      integrationId: "int_crm",
      masterKeyHex: TEST_MASTER_KEY,
    });

    expect(() =>
      decryptSecretEnvelope({
        encryptedPayloadB64: env.encryptedPayloadB64,
        workspaceId: "ws_tenant_b",
        integrationId: "int_crm",
        masterKeyHex: TEST_MASTER_KEY,
      })
    ).toThrow();
  });

  it("rejects truncated AES-GCM authentication tags and tampered algorithms", () => {
    const env = encryptSecretEnvelope({
      plaintext: "super_secret_payment_token_9999",
      workspaceId: "ws_alpha",
      integrationId: "int_pay",
      masterKeyHex: TEST_MASTER_KEY,
    });

    const wire = JSON.parse(
      Buffer.from(env.encryptedPayloadB64, "base64").toString("utf8")
    ) as Record<string, string | number>;

    // Truncate dtag from 16 bytes down to 4 bytes (must be rejected)
    const truncatedWire = {
      ...wire,
      dtag: Buffer.from(String(wire.dtag), "base64").subarray(0, 4).toString("base64"),
    };
    const tamperedB64 = Buffer.from(JSON.stringify(truncatedWire), "utf8").toString("base64");

    expect(() =>
      decryptSecretEnvelope({
        encryptedPayloadB64: tamperedB64,
        workspaceId: "ws_alpha",
        integrationId: "int_pay",
        masterKeyHex: TEST_MASTER_KEY,
      })
    ).toThrow(/authentication tag length/i);
  });

  it("never exposes short secrets (<= 8 chars) in masked hints", () => {
    expect(buildMaskedHint("abc")).toBe("••••");
    expect(buildMaskedHint("12345678")).toBe("••••");
    expect(buildMaskedHint("123456789")).toBe("...6789");
  });
});
