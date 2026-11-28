# RELAY — Deployment & Infrastructure Architecture

> **Document Status:** `PROPOSED` (Environment Topology, CI/CD Gates, Migration, Backup & Solana Cluster Strategy) | `UNRESOLVED` (Hosting Cloud Provider, Container Platform & Exact Runtime Commands — see [`DECISIONS_LOG.md`](../decisions/DECISIONS_LOG.md))  
> **Anti-Hallucination Notice (`CONFIRMED`):** Zero infrastructure code, Dockerfiles, deployment scripts, or environment files exist in this repository yet. This document defines **conceptual configuration groups and operational standards** rather than fabricated CLI commands or unapproved environment variable names.  
> **Last Updated:** 2026-11-28  
> **Owner:** Platform Engineering & SRE

---

## 1. Environment Topology (`PROPOSED`)

| Environment | Purpose | Data & Isolation | Solana Cluster (`P1`) | Access Control |
| :--- | :--- | :--- | :--- | :--- |
| **Local Development** | Developer & AI agent coding, unit/integration testing | Ephemeral local containerized DB + local S3-compatible mock + local KMS/mock secrets | Local validator (`solana-test-validator`) | Localhost only; zero production credentials |
| **Development (`dev`)** | Shared continuous integration preview of `main` | Synthetic/non-PII test data only; resettable | Solana Devnet | Engineering team via VPN / auth |
| **Testing (`test` / CI)** | Automated PR test suites (API, DB, PWA, Security, Chaos, Solana) | Ephemeral per-run isolated databases destroyed after run | Local validator / Devnet mocks | CI runner ephemeral identities only |
| **Staging (`staging`)** | Production-mirror release candidate verification, load tests, upgrade rehearsals | Isolated managed DB & object storage; synthetic/anonymized data only (never copy raw production PII!) | Solana Devnet (mirroring production upgrade multisig workflow) | Engineering + QA + Product |
| **Production (`prod`)** | Live customer workloads | Dedicated isolated VPC, HA managed DB, encrypted object storage, hardware-backed KMS, WAF | Solana Mainnet-Beta (**only after full external audit & multisig setup**) | Strict least-privilege break-glass IAM with MFA & audit logging |

---

## 2. Build Process & CI/CD Pipeline (`PROPOSED`)

Every merge to the default branch and every release artifact must traverse an automated, reproducible pipeline:

```mermaid
flowchart LR
    PR["Pull Request"] --> G1["1. Static Checks (Lint, Typecheck, Format, Secret Scan)"]
    G1 --> G2["2. Automated Tests (Unit, DB, API, Engine, Security, PWA)"]
    G2 --> G3["3. Supply Chain (Lockfile Verify, SCA/CVE Gate, SAST)"]
    G3 --> MERGE["Merge to Main"]
    MERGE --> BUILD["4. Immutable Build (Pinned SHA Artifacts + Reproducible Solana Build)"]
    BUILD --> STG["5. Deploy Staging (Expand Migrations + Smoke + E2E + Chaos + Lighthouse)"]
    STG --> APPROVE{"6. Manual Release Gate (Automated Tests Green + Change Review)"}
    APPROVE --> PROD["7. Progressive Production Deploy (Rolling/Blue-Green + Health & Error-Rate Guard)"]
```

### Mandatory CI/CD Rules (`CONFIRMED`)
- **Zero Secrets in Repo:** Automated pre-commit & CI secret scanning blocks commits containing tokens, private keys, `.env` files, or cloud credentials.
- **Reproducible Artifacts:** Build once, promote the exact same immutable artifact digest from Staging to Production.
- **No Unreviewed Direct Production Deploys:** Production promotion requires passing Staging E2E/smoke verification and approved change review.

---

## 3. Configuration & Secrets Governance (`PROPOSED`)

> *Note:* Exact environment variable identifiers will be formalized inside a versioned `.env.example` **only after** runtime, database, auth, and cloud providers are approved (`DEC-005`–`DEC-013`).

### Required Configuration Domains (Conceptual)
1. **Core Runtime & Network:** Environment identifier, canonical public HTTPS origin, allowed CORS origins, structured log level, graceful shutdown timeout.
2. **Persistence & Storage:** Primary DB connection URI (TLS mandatory), connection pool bounds, object storage endpoint/bucket/region.
3. **Cryptography & Auth:** Session signing keys, CSRF secret, KMS key ARN/ID for `credentials_metadata` envelope encryption, OIDC/Auth provider parameters (`DEC-008`), VAPID keys (`P1` Web Push).
4. **AI & External Providers:** Provider-agnostic LLM API keys (`DEC-011`), default model profiles, global emergency spend cap, outbound egress proxy address (SSRF isolation).
5. **Observability:** OpenTelemetry collector endpoint, error-tracking ingestion endpoint.
6. **Solana Configuration (`P1`):** Cluster selector (`localnet`/`devnet`/`mainnet-beta`), primary + secondary RPC URLs, verified Program ID, hardware/KMS relayer signer reference (never raw private key files in env vars in Production).

### Secrets Management Rules (`CONFIRMED`)
- Store all Staging and Production secrets in a dedicated **Secrets Manager / KMS** injected at runtime via short-lived workload identity (IAM role / OIDC federation)—never checked into Git or baked into container images.
- Rotate application signing keys and relayer keys on a documented schedule with dual-key overlap to avoid downtime.

---

## 4. Database Migrations Strategy (`PROPOSED`)

Because RELAY runs rolling deployments over active workflows, every schema migration must follow the **Expand-and-Contract Pattern**:
1. **Expand (Backward-Compatible):** Add new nullable columns, new tables, or concurrent indexes (`CREATE INDEX CONCURRENTLY` where supported) while old and new app versions run side by side.
2. **Migrate & Backfill:** Deploy application code writing both old and new representations (if reshaping) and run bounded batched backfills without long table locks.
3. **Contract (Separate Future Release):** Drop obsolete columns/constraints **only after** old application versions are completely drained and rollback window has passed.
4. **Migration Verification:** Every migration is tested in CI against a representative dataset (up + down rollback verification) before reaching Staging.

---

## 5. Runtime Infrastructure Components (`PROPOSED`)

| Component | Deployment Pattern (`PROPOSED`) | Operational Requirement |
| :--- | :--- | :--- |
| **Control-Plane API** | Stateless horizontally scalable replicas behind TLS load balancer & WAF | Graceful `SIGTERM` drain, `/health/live` & `/health/ready` probes, strict security headers |
| **Background Workers** | Stateless horizontally scalable worker pool(s) (same codebase, separate worker entrypoint) | Segregated concurrency pools (Core Scheduler/Lease Reaper vs. External IO/AI/Notifications vs. Solana Reconciler) |
| **Queue / Outbox** | Initially relational DB transactional outbox (`DEC-009`) | Zero extra broker ops at MVP; clean internal interface for future broker extraction |
| **Outbound Egress Proxy** | Isolated network egress gateway for Integration Connectors | Blocks RFC1918/link-local/metadata IPs at network layer in addition to app-level SSRF checks (`THR-INFRA-008`) |
| **PWA & Static Hosting** | HTTPS CDN / edge hosting on first-party origin | `Cache-Control: public, max-age=31536000, immutable` for hashed JS/CSS; **`Cache-Control: no-cache, no-store, must-revalidate` for `sw.js` and `manifest.webmanifest`**; retain previous release static chunk hashes across rolling window |
| **HTTPS & Domain** | Automated TLS 1.2+/1.3 certificates + HSTS (`max-age>=31536000; includeSubDomains`) | Separate sandboxed domain for artifact downloads (`Content-Disposition: attachment`) to isolate cookie/SW origin (`THR-EXEC-006`) |

---

## 6. Backups, Disaster Recovery & Rollback (`PROPOSED`)

### 6.1 Backups & Data Durability
- **Primary Database:** Automated daily encrypted snapshots + continuous Write-Ahead Log (WAL) archiving enabling **Point-In-Time Recovery (PITR)** to any second within a 30-day rolling window, replicated to a separate availability zone/region.
- **Object Storage:** Cross-AZ redundancy + bucket versioning (bounded retention) + lifecycle rules matching [`PRIVACY_AND_DATA_GOVERNANCE.md`](../security/PRIVACY_AND_DATA_GOVERNANCE.md).
- **Restore Drills:** Perform automated/quarterly restore verification drills into an isolated staging environment (an untested backup is not a backup) and ensure POPIA/GDPR erasure tombstones re-apply after any PITR restore.

### 6.2 Proposed Disaster Recovery Targets (`PROPOSED` — Unverified)
- **RPO (Recovery Point Objective):** <= 5 minutes (PITR WAL shipping) for core relational workflow state.
- **RTO (Recovery Time Objective):** <= 60 minutes for full regional failover / restore in production growth tier.

### 6.3 Rollback Procedures
- **Backend / Worker Rollback:** Re-deploy previous immutable container digest immediately (safe because migrations follow Expand-and-Contract).
- **Frontend / PWA Rollback:** Promote previous build manifest and serve an updated `sw.js` with bumped version so clients cleanly fetch the rolled-back hashed bundle (never leave broken `sw.js` cached).
- **Solana Program Rollback (`P1`):** Never mutate live V1 account byte layouts (`FM-BC-010`). If an upgraded program exhibits a flaw, pause new escrows via `ProtocolConfig.paused = true` and deploy verified prior bytecode via multisig authority.

---

## 7. Solana Cluster Progression (`PROPOSED` — `P1-Post-MVP`)

1. **Localnet:** Fast deterministic unit, adversarial, CU-budget, and account-substitution test suites in CI.
2. **Devnet (`Initial Deployment Target`):** End-to-end integration of backend Solana Adapter, Reconciliation Worker, Devnet wallet flows, RPC failover, and multisig upgrade rehearsals.
3. **Mainnet-Beta (Strict Pre-Launch Gate):** Strictly prohibited until: (a) external third-party Solana security audit passes with all critical/high findings resolved, (b) hardware multisig holds upgrade & protocol admin authorities, (c) reproducible build verification passes, and (d) real-time reconciliation & balance pager alerts are live.
