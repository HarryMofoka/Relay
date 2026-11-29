# RELAY — Canonical Serialization & Domain-Separated Hashing Specification

> **Document Status:** `CONFIRMED` (Authoritative Cross-Language Commitment Spec)  
> **Last Updated:** 2026-11-29  
> **Applies To:** TypeScript (`src/lib/canonical/hash.ts`), Rust Backend (`backend/src/canonical/mod.rs`), and Solana Coordination Program (`programs/relay-coordination/`)

---

## 1. Canonical JSON Serialization (RFC 8785 Subset)

Before hashing any structured payload for off-chain persistence or Solana commitment verification, RELAY serializes the payload into deterministic UTF-8 bytes using **Canonical JSON**:

1. **Object Keys:** All object keys are sorted lexicographically by UTF-16 code unit / ASCII byte order (`a < b`). Undefined properties are omitted.
2. **No Whitespace:** Zero insignificant spaces, tabs, or newlines outside string literals.
3. **Arrays:** Element order is preserved unless the specific domain payload defines an explicit sort (e.g., `tasks` sorted by `task_key`, `dependencies` sorted by `upstream->downstream`).
4. **Numbers:** Only finite numbers are permitted (`NaN`, `Infinity`, `-Infinity` are rejected). `-0` serializes as `0`.
5. **Encoding:** Standard UTF-8 byte array (`Buffer.from(str, "utf8")` / `str.as_bytes()`).

---

## 2. Domain-Separated SHA-256 Construction

Every 32-byte commitment is computed with a mandatory ASCII domain prefix followed by a single null separator byte (`0x00`) to make cross-domain hash collisions cryptographically impossible:

```text
digest_32 = SHA-256( ASCII(DOMAIN_PREFIX) || 0x00 || canonical_utf8_bytes )
```

| Domain Prefix | Target On-Chain Field | Canonical Preimage Structure |
| :--- | :--- | :--- |
| **`RELAY:WORKFLOW:V1`** | `WorkflowAccount.definition_hash` | `{ dependencies: [{ downstream_task_key, upstream_task_key }] (sorted), name, objective, tasks: [{ capability_slug, executor_type, lease_duration_sec, max_attempts, side_effect_class, task_key, title }] (sorted by task_key) }` — excludes mutable runtime status & PII |
| **`RELAY:TASK:V1`** | `ExecutionAttestation.task_id_hash` | `{ task_id, workflow_id }` (lowercase canonical UUID strings) |
| **`RELAY:RESULT:V1`** | `ExecutionAttestation.result_hash` | `{ artifact_refs: [{ byte_size, object_key, sha256 }] (sorted by object_key), payload }` |
| **`RELAY:EVIDENCE:V1`** | `ExecutionAttestation.evidence_hash` | `{ gates: [{ gate_name, outcome, verifier_type }] (sorted by gate_name), task_id, verified_outcome }` (zero PII or raw credentials) |

---

## 3. UUID to 16-Byte Solana Seed Encoding

PostgreSQL `workflow_id` (UUIDv4, 32 hex chars without hyphens) encodes directly into Solana's `workflow_id: [u8; 16]` big-endian byte array (`Buffer.from(uuid.replace(/-/g, ""), "hex")`), guaranteeing lossless 1:1 round-trip between PostgreSQL and `WorkflowAccount` PDAs (`["workflow", owner, workflow_id]`).
