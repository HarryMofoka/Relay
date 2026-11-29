import crypto from "crypto";
import type { DependencyDraft, TaskDraft } from "@/lib/engine/types";

export const HASH_DOMAINS = {
  WORKFLOW: "RELAY:WORKFLOW:V1",
  TASK: "RELAY:TASK:V1",
  RESULT: "RELAY:RESULT:V1",
  EVIDENCE: "RELAY:EVIDENCE:V1",
} as const;

export type HashDomain = (typeof HASH_DOMAINS)[keyof typeof HASH_DOMAINS];

/**
 * Deterministic RFC 8785 §3.2.3 UTF-16 code-unit comparator.
 * Never use `localeCompare()` for cryptographic preimages because locale collation
 * varies across OS/ICU builds and diverges from Rust's `encode_utf16()` order.
 */
function compareCodeUnits(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * Deterministic RFC 8785-style canonical JSON serialization.
 * Recursively sorts object keys by UTF-16 code units, omits undefined values,
 * normalizes -0 to 0, and rejects non-finite numbers so TS and Rust match bit-for-bit.
 */
export function canonicalizeJson(value: unknown): string {
  if (value === null) return "null";

  const t = typeof value;
  if (t === "boolean") return value ? "true" : "false";
  if (t === "string") return JSON.stringify(value);
  if (t === "number") {
    if (!Number.isFinite(value as number)) {
      throw new Error("Canonical JSON does not permit NaN or Infinity.");
    }
    const normalized = Object.is(value, -0) ? 0 : (value as number);
    return JSON.stringify(normalized);
  }
  if (t === "bigint") {
    return JSON.stringify(String(value));
  }

  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) {
      throw new Error("Canonical JSON does not permit invalid Date values.");
    }
    return JSON.stringify(value.toISOString());
  }

  if (Array.isArray(value)) {
    return `[${value.map((item) => (item === undefined ? "null" : canonicalizeJson(item))).join(",")}]`;
  }

  if (t === "object") {
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record)
      .filter((k) => record[k] !== undefined)
      .sort(compareCodeUnits);
    const entries = keys.map((k) => `${JSON.stringify(k)}:${canonicalizeJson(record[k])}`);
    return `{${entries.join(",")}}`;
  }

  throw new Error(`Unsupported canonical JSON value type: ${t}`);
}

/**
 * Computes domain-separated SHA-256 digest:
 * SHA-256( ASCII(domain) || 0x00 || UTF-8(canonicalJson(payload)) )
 */
export function domainSha256Bytes(domain: HashDomain, payload: unknown): Uint8Array {
  const canonical = canonicalizeJson(payload);
  const hash = crypto.createHash("sha256");
  hash.update(Buffer.from(domain, "ascii"));
  hash.update(Buffer.from([0x00]));
  hash.update(Buffer.from(canonical, "utf8"));
  return new Uint8Array(hash.digest());
}

export function domainSha256Hex(domain: HashDomain, payload: unknown): string {
  return Buffer.from(domainSha256Bytes(domain, payload)).toString("hex");
}

/**
 * Lossless UUIDv4 string -> 16-byte big-endian array for Solana `workflow_id: [u8; 16]`.
 */
export function uuidToBytes16(uuid: string): Uint8Array {
  const cleaned = uuid.trim().toLowerCase().replace(/-/g, "");
  if (!/^[0-9a-f]{32}$/.test(cleaned)) {
    throw new Error(`Invalid UUID format: "${uuid}"`);
  }
  return new Uint8Array(Buffer.from(cleaned, "hex"));
}

export function bytes16ToUuid(bytes: Uint8Array): string {
  if (bytes.length !== 16) {
    throw new Error(`Expected 16 bytes for UUID, got ${bytes.length}`);
  }
  const hex = Buffer.from(bytes).toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/**
 * Computes `RELAY:WORKFLOW:V1` definition commitment (`WorkflowAccount.definition_hash`).
 */
export function hashWorkflowDefinition(params: {
  name: string;
  objective: string;
  tasks: Pick<
    TaskDraft,
    | "taskKey"
    | "title"
    | "capabilitySlug"
    | "executorType"
    | "sideEffectClass"
    | "maxAttempts"
    | "leaseDurationSec"
  >[];
  dependencies: Pick<DependencyDraft, "upstreamTaskKey" | "downstreamTaskKey">[];
}): { hex: string; bytes: Uint8Array; canonical: string } {
  // Deduplicate dependency edges so duplicate rows never perturb manifest_sha256,
  // and sort deterministically by UTF-16 code units to match backend/src/engine/mod.rs.
  const seenEdges = new Set<string>();
  const uniqueDeps: { downstream_task_key: string; upstream_task_key: string }[] = [];
  for (const d of params.dependencies) {
    const edgeKey = `${d.upstreamTaskKey}\0${d.downstreamTaskKey}`;
    if (seenEdges.has(edgeKey)) continue;
    seenEdges.add(edgeKey);
    uniqueDeps.push({
      downstream_task_key: d.downstreamTaskKey,
      upstream_task_key: d.upstreamTaskKey,
    });
  }
  uniqueDeps.sort((a, b) => {
    const up = compareCodeUnits(a.upstream_task_key, b.upstream_task_key);
    return up !== 0 ? up : compareCodeUnits(a.downstream_task_key, b.downstream_task_key);
  });

  const payload = {
    dependencies: uniqueDeps,
    name: params.name.trim(),
    objective: params.objective.trim(),
    tasks: [...params.tasks]
      .sort((a, b) => compareCodeUnits(a.taskKey, b.taskKey))
      .map((t) => ({
        capability_slug: t.capabilitySlug,
        executor_type: t.executorType,
        lease_duration_sec: t.leaseDurationSec ?? 60,
        max_attempts:
          t.maxAttempts ?? (t.sideEffectClass === "NON_IDEMPOTENT_EXTERNAL" ? 1 : 3),
        side_effect_class: t.sideEffectClass,
        task_key: t.taskKey,
        title: t.title.trim(),
      })),
  };

  const canonical = canonicalizeJson(payload);
  const bytes = domainSha256Bytes(HASH_DOMAINS.WORKFLOW, payload);
  return { hex: Buffer.from(bytes).toString("hex"), bytes, canonical };
}

/**
 * Computes `RELAY:TASK:V1` task identity hash (`ExecutionAttestation.task_id_hash`).
 */
export function hashTaskIdentity(params: {
  workflowId: string;
  taskId: string;
}): { hex: string; bytes: Uint8Array } {
  const payload = {
    task_id: params.taskId.trim().toLowerCase(),
    workflow_id: params.workflowId.trim().toLowerCase(),
  };
  const bytes = domainSha256Bytes(HASH_DOMAINS.TASK, payload);
  return { hex: Buffer.from(bytes).toString("hex"), bytes };
}

/**
 * Computes `RELAY:RESULT:V1` output commitment (`ExecutionAttestation.result_hash`).
 */
export function hashExecutionResult(params: {
  payload: Record<string, unknown>;
  artifactRefs?: { objectKey: string; sha256: string; byteSize: number }[];
}): { hex: string; bytes: Uint8Array } {
  const normalized = {
    artifact_refs: [...(params.artifactRefs ?? [])]
      .map((a) => ({
        byte_size: a.byteSize,
        object_key: a.objectKey,
        sha256: a.sha256.toLowerCase(),
      }))
      .sort((a, b) => compareCodeUnits(a.object_key, b.object_key)),
    payload: params.payload,
  };
  const bytes = domainSha256Bytes(HASH_DOMAINS.RESULT, normalized);
  return { hex: Buffer.from(bytes).toString("hex"), bytes };
}

/**
 * Computes `RELAY:EVIDENCE:V1` verification evidence digest (`ExecutionAttestation.evidence_hash`).
 */
export function hashVerificationEvidence(params: {
  taskId: string;
  verifiedOutcome: "SUCCESS" | "FAILURE";
  gates: { gateName: string; verifierType: string; outcome: string }[];
}): { hex: string; bytes: Uint8Array } {
  const normalized = {
    gates: [...params.gates]
      .map((g) => ({
        gate_name: g.gateName,
        outcome: g.outcome,
        verifier_type: g.verifierType,
      }))
      .sort((a, b) => {
        const byName = compareCodeUnits(a.gate_name, b.gate_name);
        if (byName !== 0) return byName;
        const byVerifier = compareCodeUnits(a.verifier_type, b.verifier_type);
        return byVerifier !== 0 ? byVerifier : compareCodeUnits(a.outcome, b.outcome);
      }),
    task_id: params.taskId.trim().toLowerCase(),
    verified_outcome: params.verifiedOutcome,
  };
  const bytes = domainSha256Bytes(HASH_DOMAINS.EVIDENCE, normalized);
  return { hex: Buffer.from(bytes).toString("hex"), bytes };
}
