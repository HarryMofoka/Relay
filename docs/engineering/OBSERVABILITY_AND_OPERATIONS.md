# RELAY — Observability & Operations Specification

> **Document Status:** `PROPOSED` (Telemetry Standards, Operational Metrics, Alerting & Runbooks) | `CONFIRMED` (Zero Secrets/PII in Logs)  
> **Last Updated:** 2026-11-28  
> **Owner:** SRE & Platform Engineering  
> **Traceability:** Supports [`UC-012`](../product/USE_CASES.md), [`UC-018`](../product/USE_CASES.md), [`FAILURE_MODES_AND_MITIGATIONS.md`](../security/FAILURE_MODES_AND_MITIGATIONS.md), and [`PRIVACY_AND_DATA_GOVERNANCE.md`](../security/PRIVACY_AND_DATA_GOVERNANCE.md).

---

## 1. Core Observability Mandate (`CONFIRMED` / `PROPOSED`)

RELAY exists to make complex digital workflows observable and recoverable. If an operator cannot answer *"Why is Workflow X stuck at Task 3, what failed, and is retrying safe?"* within 30 seconds, the platform has failed its core mission.

### Mandatory Security & Privacy Rule (`CONFIRMED`)
**Never emit secrets, passwords, cookies, JWTs, OAuth tokens, API keys, KMS plaintexts, private keys, or sensitive personal data into logs, traces, metrics labels, or error tracking payloads.**

All loggers must wrap output through a centralized **Redaction Middleware** stripping sensitive headers (`Authorization`, `Cookie`, `Set-Cookie`, `X-API-Key`), matching credential regexes, and enforcing an allowlist of structured fields.

---

## 2. Structured Logging Standard (`PROPOSED`)

Every API request, worker cycle, state transition, verification check, recovery operation, integration call, AI call, and Solana transaction emits single-line **JSON structured logs** carrying mandatory correlation identifiers:

```json
{
  "timestamp": "2026-11-28T19:42:11.204Z",
  "level": "WARN",
  "service": "relay-worker",
  "module": "recovery_service",
  "event": "task.lease_expired",
  "correlation_id": "0193c9d1-8c2f-7a11-9c00-123456789abc",
  "trace_id": "4bf92f3577b34da6a3ce929d0e0e4736",
  "workspace_id": "0193c8a0-...",
  "workflow_id": "0193c9b2-...",
  "task_id": "0193c9b5-...",
  "attempt_id": "0193c9c9-...",
  "fencing_token": 1,
  "executor_id": "0193c8f1-...",
  "error_code": "EXECUTOR_UNAVAILABLE",
  "side_effect_class": "NONE",
  "duration_ms": 60012
}
```

### Mandatory Tracing & Propagation
- Adopt **OpenTelemetry (OTel)** (`PROPOSED`) with W3C `traceparent` headers across API -> Outbox payload metadata -> Worker -> Outbound Integration / AI / Solana calls so an entire multi-task workflow trace links end-to-end.
- Attach `correlation_id` to every HTTP error response so users and support operators can locate exact logs instantly.

---

## 3. Core Operational Metrics (`PROPOSED`)

> **Cardinality Warning:** Never use unbounded IDs (`workflow_id`, `task_id`, `user_id`) as metric labels; attach them to logs/traces only. Metrics aggregate by low-cardinality dimensions (`workspace_tier`, `executor_type`, `capability_slug`, `provider`, `error_code`, `status`).

| # | Metric Name | Formula / Definition | Operational Purpose |
| :--- | :--- | :--- | :--- |
| 1 | **Workflow Completion Rate** | `completed_workflows / (completed + failed + cancelled_error)` | Primary protocol reliability health indicator |
| 2 | **Workflow Failure Rate** | `failed_workflows / total_terminal_workflows` (sliced by failure category) | Detects systemic platform, AI, or integration regressions |
| 3 | **Average & p95 Execution Time** | Histogram of `completed_at - activated_at` (and per-task `finished_at - ready_at`) | Detects scheduling delays and sluggish executors |
| 4 | **Task Retry Rate** | `retry_attempts / total_attempts` | Early indicator of flaky integrations, bad schemas, or retry storms |
| 5 | **Recovery Success Rate** | `recovery_ops(SUCCEEDED) / total_recovery_ops` | Measures effectiveness of RELAY's core fault-tolerance promise |
| 6 | **Executor Availability** | `% time healthy` & consecutive failure/circuit-breaker gauge per executor | Guides scheduler health and capacity alerts |
| 7 | **API Failure Rate & Latency** | `HTTP 5xx / total` and `p50/p95/p99` latency per route | Control-plane responsiveness (`REQ-NFR-001`) |
| 8 | **Queue / Outbox Latency & Depth** | `now() - oldest_pending_outbox_created_at` & pending count per topic | Detects worker starvation or backlog buildup |
| 9 | **AI Agent Failure & Guardrail Rate** | `failed_agent_attempts / total_agent_attempts` + counters for `AGENT_POLICY_VIOLATION`, `AGENT_LOOP_DETECTED`, `AGENT_BUDGET_EXCEEDED` | Tracks LLM quality, cost safety, and prompt-injection probes |
| 10 | **Verification Rejection Rate** | `verification(FAILED) / total_verifications` (sliced by gate: schema, deterministic, human) | Surfaces capability drift or poor agent adherence |
| 11 | **Cost per Workflow** | Sum of `ai_cost_microusd + solana_fee_lamports` per completed workflow | Monitors unit economics and anomaly spikes |

---

## 4. Subsystem Monitoring Coverage (`PROPOSED`)

| Subsystem | Key Telemetry Signals |
| :--- | :--- |
| **Error Tracking** | Grouped exception telemetry (redacted stack traces + release SHA + `correlation_id`) alerting on new exception signatures. |
| **Queue & Worker Health** | Worker liveness heartbeats, OOM/restart counts, active lease count, lease expiry rate, dead-letter queue size. |
| **Integration Health** | Per-provider HTTP status distribution, p95 response time, circuit breaker states (`CLOSED`/`OPEN`/`HALF_OPEN`), `AUTH_EXPIRED` count. |
| **AI Usage Monitoring** | Input/output token velocity per model & workspace, repair-loop frequency, budget threshold crossings (50%/80%/100%). |
| **Solana Transaction Monitoring (`P1`)** | Pending confirmation count, expired blockhash retry rate, confirmation-to-finality latency, RPC slot lag, relayer SOL balance, PDA reconciliation drift count. |
| **Immutable Audit Trail** | Separate from volatile operational logs: durable `audit_logs` table with integrity checks (`UC-018`). |

---

## 5. Alerting Matrix & Escalation (`PROPOSED` Thresholds)

| Alert | Trigger Condition (`PROPOSED` Starting Threshold) | Severity | Immediate Action / Runbook |
| :--- | :--- | :--- | :--- |
| **Workflows Stuck Beyond Threshold** | > 0 `ACTIVE` workflows with `READY` tasks undispatched > 5 min (or active idle past SLA) | `SEV-2` (High) | Inspect Scheduler & Outbox Relay health, check DB locks, run reconciliation sweep. |
| **Repeated Executor Failures** | Circuit breaker `OPEN` on critical capability or executor failure rate > 25% over 10 min | `SEV-2` | Inspect executor endpoint/health, verify fallback routing, notify affected workspace owners. |
| **Queue / Outbox Backlog** | `outbox_oldest_pending_age > 60s` or dead-letter count spikes | `SEV-2` | Scale stateless worker replicas, check slow downstream connectors or DB lock contention. |
| **Unusual Retry Volume** | Workspace or global retry rate > 20% over 15 min | `SEV-2` | Identify shared failing integration or recent deploy regression; engage circuit breaker/rate cap. |
| **Integration Outage** | Provider 5xx/timeout > 50% over 5 min | `SEV-3` (Ops) | Confirm circuit breaker open; publish status banner for affected integration. |
| **Abnormal AI Cost / Resource Consumption** | Hourly LLM spend > 3x baseline or DB CPU/pool > 85% | `SEV-1` / `SEV-2` | Verify hard workspace spend caps firing; inspect noisy-neighbor tenant; shed/throttle abusive workspace. |
| **Security Events** | Any `AGENT_POLICY_VIOLATION` burst, `SSRF_BLOCKED_ENDPOINT`, cross-tenant probe spike, Solana upgrade-authority tx, or auth brute-force spike | `SEV-1` (Security) | Follow security incident response: isolate principal/agent/workspace, revoke credentials, preserve audit evidence. |
| **Solana Reconciliation Drift / Low Relayer SOL (`P1`)** | Any unexpected DB vs finalized PDA mismatch OR relayer SOL < warning threshold | `SEV-1` (Drift) / `SEV-2` (SOL) | Pause affected anchor queue; inspect on-chain PDA directly; top up relayer wallet. |

---

## 6. Operator Diagnostics & Runbook Principles (`PROPOSED`)

- **No Blind Production DB Edits:** Operational repairs (retrying dead-lettered jobs, reassigning stuck tasks, reconciling Solana anchors) must execute through **audited admin commands/endpoints**, never ad-hoc SQL `UPDATE` statements.
- **Incident Postmortems:** Every `SEV-1` or `SEV-2` incident produces a blameless postmortem mapping back to [`FAILURE_MODES_AND_MITIGATIONS.md`](../security/FAILURE_MODES_AND_MITIGATIONS.md) and adding a regression test in [`TEST_CASES.md`](./TEST_CASES.md).
