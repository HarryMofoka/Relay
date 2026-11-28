# RELAY — Performance & Scalability Architecture

> **Document Status:** `PROPOSED` (Design Targets, Bottleneck Analysis & Phased Scaling Roadmap)  
> **Honesty Notice (`CONFIRMED`):** All numerical figures below are **`PROPOSED` engineering targets**, NOT measured production benchmarks (zero application code exists yet).  
> **Last Updated:** 2026-11-28  
> **Owner:** Principal Software Architect & Performance Engineering

---

## 1. Scaling Philosophy (`CONFIRMED` Principle)

**Do not prematurely introduce distributed infrastructure (Kafka, Kubernetes multi-cluster meshes, sharded NoSQL) before measured load justifies the complexity.**

A well-indexed relational database + stateless Modular Monolith API + horizontally scalable worker pool comfortably handles tens of thousands of tasks per hour while preserving strong ACID guarantees for state machines and leases. Every scaling layer below is triggered strictly by observable saturation thresholds (`Section 4`).

---

## 2. Proposed Performance Targets (`PROPOSED` — Unverified)

| Metric | MVP Target (Phase 2) | Growth Target (Phase 4–5) | Notes |
| :--- | :--- | :--- | :--- |
| **Synchronous Control-Plane API (p95)** | < 300 ms | < 150 ms | Excludes async AI inference, external APIs, and Solana RPC |
| **Task Ready-to-Dispatch Scheduling Latency (p95)** | < 2.0 s | < 500 ms | Time from dependency completion to executor dispatch |
| **DAG Validation Time (200 tasks / 1,000 tasks)** | < 50 ms (200 tasks) | < 250 ms (1,000 tasks) | O(V + E) iterative Kahn's algorithm |
| **Concurrent Active Workflows** | 100 – 500 | 10,000+ | Across multi-tenant workspaces with fairness caps |
| **Sustained Task Throughput** | 20 – 50 tasks/sec | 500+ tasks/sec | Partitioned worker pools |
| **Frontend Time-to-Interactive / LCP (4G Mobile)** | LCP < 2.5 s; INP < 200 ms | LCP < 1.8 s; INP < 100 ms | Verified via Lighthouse CI |
| **Workflow Graph Render (200 nodes)** | 60 fps pan/zoom; < 300 ms layout | Virtualized list + viewport culling up to 1,000+ nodes | Defaults to virtualized list on mobile |

---

## 3. Bottleneck Analysis & Practical Mitigations (`PROPOSED`)

### 3.1 Large Workflow Graphs & Thousands of Tasks
- **Risk:** Fetching a 1,000-task workflow with all attempt logs in a single monolithic JSON response bloats DB I/O, network bandwidth, and browser memory.
- **Mitigation:**
  - Separate **Workflow Graph Summary** (`task_id`, `task_key`, `status`, `edges` — lightweight payload) from **On-Demand Task Detail** (`inputs`, `outputs`, `attempts`, `verifications` fetched only when user inspects a task).
  - Paginate task lists and audit logs with cursor pagination.
  - Enforce explicit MVP workflow size bounds (proposed: 200 tasks max in MVP; expandable to 2,000+ after chunked/virtualized UI is verified).

### 3.2 Concurrent Workflow Execution & Database Contention
- **Risk:** Multiple worker processes polling `tasks` and `outbox_events` cause row-lock contention, deadlocks, or index bloat under high write concurrency.
- **Mitigation:**
  - Use `SELECT ... FOR UPDATE SKIP LOCKED` on narrowly indexed partial indexes (e.g., `INDEX idx_tasks_ready ON tasks (priority DESC, next_retry_at) WHERE status = 'READY'`).
  - Enforce **consistent lock ordering** (`workflows` -> `tasks` -> `assignments`) across every transaction to prevent DB deadlocks.
  - Keep transactions strictly short (pure DB state reads/writes only — **never** hold a DB transaction open while making an HTTP call to an LLM, external API, or Solana RPC!).
  - Partition high-volume append-only tables (`workflow_events`, `audit_logs`, `outbox_events`) by time range once row counts exceed tens of millions, and vacuum/prune expired `idempotency_keys` & processed outbox rows routinely.

### 3.3 High Event Volumes & Queue Throughput
- **Risk:** Chatty progress updates and retry bursts saturate the relational outbox table.
- **Mitigation:**
  - Heartbeats update `assignments.lease_expires_at` and `execution_attempts.last_heartbeat_at` directly without generating noisy `workflow_events` or `audit_logs` on every heartbeat.
  - Batch outbox polling (`LIMIT 50` per worker claim) and isolate slow external subscribers (email, webhooks, Solana) onto dedicated worker pools so slow notifications never starve task scheduling.

### 3.4 Long-Running Workflows (Days / Weeks)
- **Risk:** Workflows paused on multi-day human approvals or weekly schedules consume open worker threads or in-memory timers.
- **Mitigation:**
  - **Zero in-memory timers or sleeping threads.** Waiting workflows consume zero compute—only indexed DB rows (`expires_at`, `next_retry_at`) scanned cheaply by the periodic Lease/Deadline Reaper every few seconds.

### 3.5 Executor Scaling, API Rate Limits & AI Provider Limits
- **Risk:** Fan-out bursts trip external SaaS `429` limits or LLM TPM/RPM quotas, causing cascading retries.
- **Mitigation:**
  - Per-workspace concurrent task caps and per-integration outbound token-bucket rate limiters.
  - LLM request queueing with provider fallback routing (`DEC-011`) and adaptive `Retry-After` deferral.
  - Stateless pull-worker executors scale horizontally independently of RELAY's control plane.

### 3.6 Browser Rendering Performance & PWA Storage Limits
- **Risk:** Rendering hundreds of SVG/DOM graph nodes freezes mobile browsers; caching large payloads triggers Safari `QuotaExceededError` or eviction.
- **Mitigation:**
  - On mobile (`< 768px`) and large graphs (`> 100` nodes), default to a **virtualized stage/dependency list**; on desktop graph canvas, apply viewport culling (render visible nodes/edges only) and memoized layout calculations (computed in a Web Worker for large DAGs).
  - Cap IndexedDB summary cache strictly (e.g., most recent 50 workflow summaries, compact metadata only — never binary artifacts) with LRU eviction and graceful `QuotaExceededError` fallback.

---

## 4. Phased Scaling Triggers (When to Evolve Infrastructure) (`PROPOSED`)

| Trigger Signal (Measured, Not Guessed) | Architectural Evolution Step |
| :--- | :--- |
| API CPU > 65% sustained | Add stateless API container replicas behind load balancer. |
| Outbox/dispatch lag > 2s under normal load | Scale stateless Worker replicas and split pools (Core Scheduler vs. External IO/AI/Notifications). |
| DB read queries (dashboards/audit exports) contend with engine writes | Add read replica(s) strictly for non-authoritative read queries (`GET /audit`, analytics); keep all state-machine writes on primary. |
| Relational outbox throughput approaches primary DB write IOPS ceiling (> ~500–1,000 tasks/sec) | Introduce dedicated low-latency job/event broker (e.g., Redis Streams / NATS JetStream / RabbitMQ) fed by transactional outbox relay (`DEC-009`). |
| AI / Integration execution requires strict multi-tenant runtime isolation | Extract Agent Orchestrator & Integration Connector workers into dedicated sandboxed services with independent egress VPCs. |
