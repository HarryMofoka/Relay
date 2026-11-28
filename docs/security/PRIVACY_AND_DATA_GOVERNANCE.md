# RELAY — Privacy & Data Governance

> **Document Status:** `PROPOSED` (Data Governance Framework, POPIA/GDPR Controls & Audit Compatibility Architecture) | `CONFIRMED` (Zero PII / Zero Secrets on Public Blockchains)  
> **Last Updated:** 2026-11-28  
> **Owner:** Security, Privacy & Principal Architecture  
> **Regulatory Scope:** Designed to align with **South Africa's Protection of Personal Information Act (POPIA)** and the **EU/UK General Data Protection Regulation (GDPR)** where applicable.  
> *Disclaimer:* This is an engineering and data governance specification, not formal legal advice; qualified legal counsel should validate final privacy notices, Data Processing Agreements (DPAs), and Information Officer registrations prior to production launch.

---

## 1. Data Classification Framework (`PROPOSED`)

Every data asset handled by RELAY falls into one of four mandatory classification tiers:

| Tier | Classification | Examples | Storage & Handling Mandate |
| :--- | :--- | :--- | :--- |
| **Tier 0** | **Public** | Marketing pages, public documentation, public capability catalog schemas, public Solana program IDs (`P1`) | Cacheable at CDN/PWA; no encryption restrictions. |
| **Tier 1** | **Internal / Operational Metadata** | Workflow UUIDs, task state transitions, latency metrics, aggregate counts, sanitized error codes | Authenticated workspace access; structured logging allowed after redaction. |
| **Tier 2** | **Confidential (Personal & Business Data)** | User PII (email, display name, hashed IP), workflow objectives, task input/output payloads, uploaded documents/artifacts, AI prompts & completions, approval rationales | Encrypted at rest (AES-256) & in transit (TLS 1.2+); strict tenant/workspace isolation; zero public blockchain exposure; retention & erasure schedules enforced. |
| **Tier 3** | **Restricted / Secret** | Password hashes, session tokens, integration OAuth tokens & API keys, webhook HMAC secrets, KMS keys, VAPID private keys | KMS envelope encryption; never returned to browser; never passed to LLMs/AI agents; never written to logs, IndexedDB, Cache Storage, or Solana. |

---

## 2. Domain-Specific Data Handling Rules (`PROPOSED`)

### 2.1 Personal Information (PII)
- **Data Minimization:** Collect only attributes necessary to operate authentication, workspaces, notifications, and billing (email, display name, role, security timestamps). Avoid collecting national IDs, sensitive special personal information (POPIA Section 26 / GDPR Article 9), or unnecessary profile fields.
- **Purpose Limitation:** User identity data is processed strictly for operating RELAY workflows, security, billing, and user-requested notifications—never sold or shared for advertising.

### 2.2 Workflow Data & File Storage
- Workflow inputs, task outputs, and files stored in Object Storage belong legally to the Customer/Workspace (RELAY acts as **Operator** under POPIA / **Data Processor** under GDPR for workspace workflow content, and **Responsible Party / Controller** for account/security metadata).
- Server-side encryption (AES-256 / KMS) mandatory on object storage buckets; access granted strictly via time-limited pre-signed URLs (<= 5 min TTL) after server-side workspace authorization.

### 2.3 Credentials & Secrets
- Stored exclusively as KMS envelope-encrypted ciphertext in `credentials_metadata`; plaintext exists transiently in server memory only inside the Credential Proxy during an authorized task invocation, and is wiped upon integration disconnect.

### 2.4 AI Prompts & Outputs (`PROPOSED`)
- **Zero-Training Vendor Policy:** Any external LLM provider integrated into RELAY (`DEC-011`) **must** be contracted under enterprise API terms guaranteeing **zero model training on customer prompts/outputs** and minimal/zero provider retention.
- **Context Minimization:** Only the explicit task input fields declared in `input_mapping` are transmitted to an LLM—never entire workspace databases or credentials.
- **Transparency & Consent:** Users are explicitly informed when invoking AI-assisted planning or AI agent executors, and may always run workflows in 100% Manual / non-AI mode (`UC-003`).

### 2.5 Execution Logs & Observability
- Application logs and traces must pass through automated secret & PII redaction (`REQ-NFR-005`). Logs record `workspace_id`, `workflow_id`, `task_id`, `attempt_id`, and `correlation_id`—not raw task payloads or user emails.

### 2.6 Public Blockchain Boundary (`CONFIRMED` Hard Invariant)
- **NEVER place personal information, emails, names, IP addresses, workflow objectives, raw outputs, or credentials on Solana** (`REQ-BC-003`).
- On-chain accounts store strictly opaque 16-byte UUIDs, public keys, numeric escrow amounts, status enums, and salted/domain-separated cryptographic hashes (`SHA-256`).
- Because public blockchains are immutable and globally visible, keeping PII 100% off-chain ensures right-to-erasure / POPIA Section 24 deletion requests never collide with immutable ledger records.

---

## 3. POPIA (South Africa) & GDPR Compliance Mapping (`CONFIRMED` Legal Structure / `PROPOSED` Engineering Controls)

| Regulatory Requirement | POPIA (South Africa) | GDPR (EU / UK) | RELAY Engineering Control (`PROPOSED`) |
| :--- | :--- | :--- | :--- |
| **Lawful Processing & Consent** | Sections 11 & 18 (consent, contract necessity, legitimate interest, transparent notification) | Articles 6, 7 & 13 | Explicit signup privacy notice; granular opt-in for non-essential emails/Web Push; explicit user toggle before enabling AI or Solana features. |
| **Storage Limitation / Retention** | **Section 14:** Do not retain longer than necessary unless required by law (e.g., Companies Act, Tax Admin Act), lawful purpose/proof, contract, or consent. | Article 5(1)(e) | Published Data Retention Schedule (`Section 4`) + automated scheduled pruning jobs per workspace tier. |
| **Deletion / Destruction & De-Identification** | **Section 14(5) & Section 24:** Destroy/delete/de-identify so it **cannot be reconstructed in intelligible form** when inaccurate, excessive, unlawful, or no longer authorized under Sec 14 (subordinate to statutory retention laws). | **Article 17 (Right to Erasure):** Broad deletion right on withdrawal of consent / no longer needed, subject to legal/defense exemptions. | Self-service account/workspace deletion workflow; irreversible PII scrub + KMS key destruction (crypto-shredding); statutory financial/audit exemptions handled via pseudonymization & restricted processing. |
| **Access & Portability** | Section 23 (Access) | Articles 15 & 20 (Access & Data Portability) | Machine-readable JSON/CSV export (`P1`) of user profile, workflows, tasks, and workspace audit logs. |
| **Security Safeguards & Breach Notification** | Sections 19–22 (Reasonable technical safeguards; notify Information Regulator & data subjects as soon as reasonably possible) | Articles 32–34 (72-hour supervisory authority notification) | Encryption, RBAC, audit trails, incident response playbook, breach telemetry alerting. |
| **Cross-Border Data Transfers** | **Section 72:** Transfer outside South Africa requires adequate protection law, binding corporate rules/agreement (DPA), or consent. | Chapter V (Adequacy / SCCs) | Transparent subprocessor register; DPAs/SCCs with cloud, database, email, and LLM vendors; regional deployment architecture (`Section 6`). |
| **Processing Restriction (Proof)** | **Section 14(6):** Restrict processing of records kept solely for proof/audit. | Article 18 | Archived/compliance audit records isolated from operational analytics and non-auditor roles. |

---

## 4. Data Retention & Erasure Schedule (`PROPOSED`)

| Data Category | Proposed Default Retention | End-of-Life Action | Statutory / Lawful Override |
| :--- | :--- | :--- | :--- |
| **Active User Account PII** | Lifetime of account | Immediate de-identification/scrub upon verified deletion request (`users.status = DEIDENTIFIED`, `email_normalized = NULL`, `display_name = NULL`) | Active disputes/fraud holds temporarily restrict deletion with documented justification |
| **Sessions & Idempotency Keys** | Sessions: configurable TTL (e.g., 7–30d); Idempotency: 24–72h | Hard delete via scheduled TTL sweep | None |
| **Integration Secrets (`credentials_metadata`)** | Active integration lifetime | Immediate cryptographic wipe on disconnect/rotation | None |
| **Workflow Definitions, Task Payloads & Artifacts** | Configurable by workspace tier (e.g., 90d Free; 1–7y Business/Enterprise) or upon workspace deletion | Delete object storage blobs + purge DB payloads after grace period | Customer legal hold (Enterprise `P2`) |
| **Observability / Application Logs** | 30–90 days rolling | Automated log index expiration | Security incident snapshot (restricted access) |
| **Immutable Audit Logs (`audit_logs`)** | 1–7 years per compliance tier | Archive to encrypted cold storage; purge after statutory window | POPIA Sec 14(1)(a)-(b) & Sec 14(6) (lawful compliance, security & proof); contains zero inline raw PII (`Section 5`) |
| **Billing & Financial Records (`billing_records`)** | 5–7 years (aligns with SA Tax Administration Act 5-year statutory rule) | Hard delete / anonymize after statutory period expires | Statutory tax/accounting law overrides user deletion requests |

---

## 5. Reconciling Deletion Requests with Immutable Audit Logs (`PROPOSED` — `DEC-016`)

A classic distributed systems conflict arises when a user exercises POPIA Section 24 / GDPR Article 17 deletion, while security and compliance require **tamper-evident, append-only audit logs** (`UC-018`).

RELAY resolves this cleanly **by architecture from Day 1**:

1. **Indirect Pseudonymized References in `audit_logs`:** Audit rows store `actor_id` (an opaque UUID) and `action`/`resource_id`—they **never copy** the user's raw email, full name, phone number, or raw IP address into `audit_logs`.
2. **PII Isolated in `users`:** The link between `actor_id` and a living natural person exists exclusively in `users` (and encrypted backups with bounded expiration).
3. **Upon Verified User Deletion Request:**
   - All active sessions, MFA secrets, and personal API keys are immediately destroyed.
   - The `users` row is irreversibly scrubbed (`email_normalized = NULL`, `display_name = "Deleted User"`, `password_hash = NULL`, `status = DEIDENTIFIED`).
   - Any per-user/workspace encryption key protecting strictly personal artifacts is destroyed (**crypto-shredding**, satisfying POPIA Section 14(5)'s "prevents reconstruction in an intelligible form").
   - Historical `audit_logs` and `approvals` remain structurally intact and cryptographically unbroken (preserving hash-chain integrity and workflow accountability) referencing an anonymous, non-reconstructible `actor_id` (`Deleted User`), with restricted access under POPIA Section 14(6).
4. **Backup Rotation Hygiene:** Database backups expire on a bounded rolling window (e.g., 30 days) and maintain a tombstone list applied if point-in-time restoration ever occurs so erased users are never resurrected.

---

## 6. Encryption, Third-Party Sharing & Data Residency (`PROPOSED`)

- **Encryption in Transit:** TLS 1.2+ (prefer TLS 1.3) for all client, webhook, database, object storage, and RPC links; HSTS enforced.
- **Encryption at Rest:** Managed storage encryption (AES-256) for DB, backups, and object storage, plus application-layer **KMS Envelope Encryption** for `credentials_metadata` (and optional per-workspace CMKs in Enterprise `P2`).
- **Third-Party Subprocessors:** Maintain a public, versioned Subprocessor Register (hosting, DB, object storage, transactional email, LLM providers, optional RPC providers) with signed DPAs and POPIA Section 72 / GDPR Chapter V transfer safeguards.
- **Data Residency (`UNRESOLVED` — `DEC-012` / Hosting):** Design infrastructure-as-code so RELAY can be deployed regionally (e.g., South Africa `af-south-1` and/or EU `eu-west-1`/`eu-central-1`) for regulated customers as demand grows, keeping DB, object storage, and worker compute co-located in-region.
