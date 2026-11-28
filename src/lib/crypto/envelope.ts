import crypto from "crypto";

const ALGO = "aes-256-gcm";
const IV_BYTES = 12;
const KEY_BYTES = 32;

export interface EncryptedEnvelope {
  keyVersion: number;
  kmsKeyId: string;
  /** Base64-encoded JSON carrying wrapped DEK + IV + authTag + ciphertext */
  encryptedPayloadB64: string;
  maskedHint: string;
}

function resolveMasterKey(masterKeyHex?: string): Buffer {
  const hex = masterKeyHex ?? process.env.RELAY_ENVELOPE_MASTER_KEY;
  if (!hex || !/^[0-9a-fA-F]{64}$/.test(hex)) {
    throw new Error(
      "RELAY_ENVELOPE_MASTER_KEY must be a 64-character hex string (32 bytes for AES-256-GCM)."
    );
  }
  return Buffer.from(hex, "hex");
}

/**
 * Generates a safe masked hint (e.g., "...a8f2") showing at most the final 4 characters
 * and never exposing full short secrets.
 */
export function buildMaskedHint(secret: string): string {
  const trimmed = secret.trim();
  if (trimmed.length <= 6) {
    return "••••";
  }
  return `...${trimmed.slice(-4)}`;
}

/**
 * AES-256-GCM Envelope Encryption (DEC-013):
 * 1. Generates a fresh random 256-bit Data Encryption Key (DEK) per secret.
 * 2. Encrypts plaintext with the DEK + random 96-bit IV + AAD (workspaceId + integrationId).
 * 3. Wraps the DEK using the master KEK (upgradeable to Cloud KMS without changing schema).
 */
export function encryptSecretEnvelope(params: {
  plaintext: string;
  workspaceId: string;
  integrationId: string;
  keyVersion?: number;
  kmsKeyId?: string;
  masterKeyHex?: string;
}): EncryptedEnvelope {
  const masterKey = resolveMasterKey(params.masterKeyHex);
  const keyVersion = params.keyVersion ?? 1;
  const kmsKeyId = params.kmsKeyId ?? "local-aes256gcm-v1";
  const aad = Buffer.from(`${params.workspaceId}:${params.integrationId}`, "utf8");

  const dek = crypto.randomBytes(KEY_BYTES);
  const dataIv = crypto.randomBytes(IV_BYTES);
  const dataCipher = crypto.createCipheriv(ALGO, dek, dataIv);
  dataCipher.setAAD(aad);
  const dataCt = Buffer.concat([dataCipher.update(params.plaintext, "utf8"), dataCipher.final()]);
  const dataTag = dataCipher.getAuthTag();

  const wrapIv = crypto.randomBytes(IV_BYTES);
  const wrapCipher = crypto.createCipheriv(ALGO, masterKey, wrapIv);
  wrapCipher.setAAD(aad);
  const wrappedDek = Buffer.concat([wrapCipher.update(dek), wrapCipher.final()]);
  const wrapTag = wrapCipher.getAuthTag();

  const wire = {
    v: keyVersion,
    alg: ALGO,
    wiv: wrapIv.toString("base64"),
    wtag: wrapTag.toString("base64"),
    wdek: wrappedDek.toString("base64"),
    div: dataIv.toString("base64"),
    dtag: dataTag.toString("base64"),
    ct: dataCt.toString("base64"),
  };

  return {
    keyVersion,
    kmsKeyId,
    encryptedPayloadB64: Buffer.from(JSON.stringify(wire), "utf8").toString("base64"),
    maskedHint: buildMaskedHint(params.plaintext),
  };
}

export function decryptSecretEnvelope(params: {
  encryptedPayloadB64: string;
  workspaceId: string;
  integrationId: string;
  masterKeyHex?: string;
}): string {
  const masterKey = resolveMasterKey(params.masterKeyHex);
  const aad = Buffer.from(`${params.workspaceId}:${params.integrationId}`, "utf8");
  const wire = JSON.parse(Buffer.from(params.encryptedPayloadB64, "base64").toString("utf8")) as {
    wiv: string;
    wtag: string;
    wdek: string;
    div: string;
    dtag: string;
    ct: string;
  };

  const unwrap = crypto.createDecipheriv(ALGO, masterKey, Buffer.from(wire.wiv, "base64"));
  unwrap.setAAD(aad);
  unwrap.setAuthTag(Buffer.from(wire.wtag, "base64"));
  const dek = Buffer.concat([unwrap.update(Buffer.from(wire.wdek, "base64")), unwrap.final()]);

  const decipher = crypto.createDecipheriv(ALGO, dek, Buffer.from(wire.div, "base64"));
  decipher.setAAD(aad);
  decipher.setAuthTag(Buffer.from(wire.dtag, "base64"));
  const plain = Buffer.concat([decipher.update(Buffer.from(wire.ct, "base64")), decipher.final()]);

  return plain.toString("utf8");
}
