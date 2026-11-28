# RELAY — Product Strategy, Economics & Future Evolution

> **Document Status:** `PROPOSED` (Business Model, Cost Analysis & Extension Architecture) | `CONFIRMED` (Digital-First MVP Scope & Physical-World Non-MVP Boundary)  
> **Last Updated:** 2026-11-28  
> **Owner:** Product & Principal Architecture

---

## 1. Strategic Positioning (`PROPOSED`)

RELAY occupies a distinct infrastructure layer between lightweight SaaS automation tools and low-level distributed workflow code frameworks:

| Category | Examples | Strength | Gap RELAY Addresses |
| :--- | :--- | :--- | :--- |
| **No-Code Automation Builders** | Zapier, Make, n8n | Fast SaaS glue for linear triggers | Weak independent verification, fragile partial-failure recovery, unsafe retry semantics, poor multi-party/agent governance |
| **Developer Workflow Orchestrators** | Temporal, Prefect, Airflow | Durable code-level execution | High engineering barrier; lacks natural-language planning, human approval UX, AI agent guardrails, and optional cross-party settlement |
| **AI Agent Frameworks** | LangGraph, CrewAI | Flexible LLM orchestration | Weak deterministic state machines, poor least-privilege credential isolation, high hallucination/loop risk |
| **Project / Task Trackers** | Linear, Jira, Asana | Human coordination UI | No automated execution engine, no schema-verified outputs, no API/agent orchestration |

**RELAY's Moat (`PROPOSED`):** Combining deterministic fault-tolerant execution semantics (leases, fencing tokens, idempotency, partial-graph recovery, independent verification) with an accessible web/PWA control plane, bounded AI planning/execution, and optional verifiable Solana commitments for cross-organizational trust.

---

## 2. Monetization Models Under Evaluation (`PROPOSED` / `UNRESOLVED`)

Monetization **must not distort the initial architecture** (`CONFIRMED` constraint). However, the data model (`Workspaces`, usage metering events, quota enforcement hooks) should support clean evolution across the following tiers:

| Tier / Model | Target Segment | Included Value | Metering / Billing Basis |
| :--- | :--- | :--- | :--- |
| **Free Individual Tier** | Individual users, indie devs evaluating RELAY | Limited monthly workflow runs, basic manual + AI planning, standard executors, limited retention | Hard monthly caps on runs, AI tokens, and storage |
| **Pro / Usage-Based** | Power individuals, small teams | Higher run volumes, priority queue throughput, longer audit retention, custom webhooks | Base monthly seat/workspace fee + metered workflow task executions & AI inference pass-through/markup |
| **Organization / Business Subscriptions** | Growing companies running operational workflows | Multi-workspace RBAC, approval escalation chains, SSO/MFA, extended audit logs, SLA support | Per-workspace / per-seat subscription + included execution/AI bundle |
| **Developer & API Plans** | Teams embedding RELAY as execution infrastructure | High API rate limits, dedicated executor pools, staging workspaces, webhook replay tools | API request + task execution volume |
| **Premium Integrations & Connectors** | Business/Org customers | Managed OAuth connectors, compliance connectors, managed sandboxed executors | Add-on packs or tier inclusion |
| **Enterprise** | Regulated / high-volume organizations | Data residency controls, custom retention/POPIA-GDPR tooling, dedicated isolation, custom SLAs | Annual contract |
| **Protocol / Escrow Settlement Fee (`P2`)** | Cross-organization workflows using Solana escrow | Optional verifiable escrow & conditional milestone settlement | Small transparent protocol fee (basis points or flat fee) only when on-chain settlement is explicitly opted into |

> **Architectural Implication (`PROPOSED`):** Emit structured metering events (`task.executed`, `ai.tokens_consumed`, `storage.bytes_stored`, `solana.tx_submitted`) from Day 1 into internal telemetry/usage counters, while deferring full payment gateway integration until after core execution reliability is proven.

---

## 3. Unit Economics & Cost Drivers (`PROPOSED`)

| Cost Driver | Behavior | Risk if Unbounded | Architectural Control |
| :--- | :--- | :--- | :--- |
| **AI Inference (Planner + Agents)** | Variable per input/output token; highest marginal cost | Prompt loops or massive context payloads bankrupt unit economics | Hard per-workflow & per-workspace token/USD budgets, context truncation, model tiering, loop breakers |
| **Executor & Worker Compute** | Scales with concurrent active runs and polling/dispatch frequency | Runaway workflows or retry storms saturate worker pools | Per-workspace concurrency caps, fair-share scheduling queues, exponential backoff + retry budgets |
| **Database & Audit Storage** | Grows monotonically with workflow events, attempts, and logs | Uncapped payload logging bloats relational DB and degrades queries | Store large artifacts in object storage (not DB rows); enforce payload size limits and tiered retention policies |
| **Object / Artifact Storage** | Scales with generated files/documents | Free accounts abusing RELAY as free cloud storage | Per-workspace storage quotas, artifact TTLs, pre-signed upload size caps |
| **External API & Notification Delivery** | Email, SMS (if ever added), Web Push relay, third-party API quotas | Notification loops or spam trigger provider blocks & bills | Notification deduplication/throttling; tenant-supplied API keys for third-party SaaS |
| **Solana RPC & Transaction Fees** | RPC compute units + SOL rent/priority fees | High-frequency unnecessary on-chain writes burn RPC budget and SOL | Keep ordinary execution 100% off-chain; batch or anchor only high-value commitments/escrows (`DEC-003`) |
| **Support & Incident Operations** | Human engineering hours diagnosing stuck workflows | Opaque failures create unsustainable support burden | Self-service diagnostics, transparent error codes, clean recovery UI |

---

## 4. Risks of Unlimited Execution & Abuse (`PROPOSED`)

Offering unrestricted free execution creates severe financial and security hazards:
1. **AI Token Laundering:** Attackers abuse free AI planning/agent tasks as a free LLM proxy -> mitigated via strict auth verification, rate limits, workspace token budgets, and structured-plan-only planner prompts.
2. **Webhook / SSRF Amplification:** Attackers register malicious workflows to DDoS external targets -> mitigated via domain/IP egress controls, per-target rate limits, and workspace run quotas.
3. **Infinite Retry / Fan-Out Bombs:** Maliciously crafted DAGs with thousands of parallel tasks or circular external webhooks exhaust worker queues -> mitigated via max tasks per workflow, max fan-out concurrency, and global/workspace retry budgets.
4. **Storage & Audit Flooding:** Repeatedly creating and failing workflows to bloat databases -> mitigated via creation rate limits, payload ceilings, and retention pruning for free tiers.

---

## 5. Future Expansion: Physical-World Workflows (`PROPOSED` — Explicitly Out of MVP)

> **Scope Guardrail (`CONFIRMED`):** Physical-world workflow features **must NOT be built into the initial MVP**. RELAY begins exclusively with digital workflows.

However, because RELAY's architecture separates **Tasks** from **Capabilities**, treats **Humans as first-class Executors**, enforces **Independent Verification Gates**, and supports **Optional Conditional Escrow**, future physical-world extensions can plug cleanly into existing primitives without core engine rewrites:

| Future Physical-World Capability | Clean Extension Point in RELAY's Digital Architecture | What NOT to Build in MVP |
| :--- | :--- | :--- |
| **Physical Deliveries & Couriers** | Modeled as a `Capability` (`physical_delivery:v1`) with `NON_IDEMPOTENT_EXTERNAL` side effects and long-lived leases/deadlines. | No GPS tracking, route optimization, or fleet management in MVP. |
| **Equipment Handovers** | Modeled as a multi-party `Approval` + dual-attestation verification gate (sender handoff + recipient receipt). | No NFC/BLE hardware integrations or inventory tables in MVP. |
| **Field Repairs & Maintenance** | Modeled as a task assigned to a verified `HUMAN` executor with structured evidence output (photos, checklist JSON). | No field-service dispatch calendar or geospatial indexing in MVP. |
| **Real-World Inspections** | Modeled as an independent `VerificationGate` assigned to a separate inspector executor decoupled from the worker. | No custom computer-vision inspection pipelines in MVP. |
| **Offline Evidence Exchange** | Extends the PWA's local draft/artifact staging pattern to signed timestamped evidence bundles uploaded on reconnect. | No peer-to-peer BLE/QR offline cryptographic handover protocol in MVP. |
| **Physical-World Verification & Dispute Escrow** | Extends `DISPUTED` task state + optional Solana conditional escrow (`SMART_CONTRACT_SPEC.md`) to release funds upon verified delivery/inspection attestation. | No decentralized arbitration court or physical oracle network in MVP. |

### Extension Hygiene Rule (`CONFIRMED`)
Keep core schemas generic enough (e.g., `executor_type`, extensible `verification_policy` JSON, `side_effect_class`, artifact hash references) that future physical-world modules require **additive** capability adapters rather than breaking changes—without adding a single unused physical-world column, screen, or table to the MVP.
