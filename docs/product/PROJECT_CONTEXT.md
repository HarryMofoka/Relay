# RELAY — Project Context

> **Document Status:** `CONFIRMED` (Product Vision & Principles) | `PROPOSED` (Scope Phasing & Terminology)  
> **Last Updated:** 2026-11-28  
> **Owner:** Product & Principal Architecture  
> **Source of Truth For:** Product identity, problem space, non-goals, core principles, target personas, and repository baseline.

---

## 1. Evidence Classification Legend

Every claim, requirement, and architectural proposal across the RELAY documentation repository uses the following mandatory status labels (`CONFIRMED` governance rule):

| Label | Meaning |
| :--- | :--- |
| **`CONFIRMED`** | Supported by existing repository code, approved product/architectural decisions, or authoritative external technical documentation. |
| **`PROPOSED`** | A recommended architecture, design, contract, or policy awaiting formal engineering/product approval. |
| **`ASSUMPTION`** | A temporary working assumption that requires empirical validation or stakeholder confirmation before implementation. |
| **`UNRESOLVED`** | An open technical, legal, or product question requiring an explicit decision in [`DECISIONS_LOG.md`](../decisions/DECISIONS_LOG.md). |
| **`IMPLEMENTED`** | Verified directly in repository source code. |
| **`TESTED`** | Verified by actual automated or manual test execution with recorded evidence. |
| **`UNTESTED`** | Implemented in source code, but lacking adequate test validation. |
| **`DEPRECATED`** | Previously supported or proposed, but superseded and no longer recommended. |

---

## 2. Repository Baseline (`CONFIRMED`)

Repository inspection performed on **2026-11-28** confirmed:

- **Workspace Path:** `c:/Users/mofok/OneDrive/Desktop/Relay`
- **Existing Application Code:** None (`0` source files, `0` configuration files, `0` database migrations, `0` Solana programs).
- **Version Control:** No `.git` directory was present at discovery time.
- **Established Design System / Tech Stack:** None selected or implemented in code. All framework, database, runtime, and hosting selections documented in this foundation are explicitly marked `PROPOSED` or `UNRESOLVED` pending approval.

---

## 3. Product Identity (`CONFIRMED`)

| Attribute | Definition |
| :--- | :--- |
| **Product Name** | **RELAY** |
| **Tagline** | *Work that keeps moving.* |
| **Product Category** | Digital Workflow Execution Protocol |
| **Initial Platform** | Responsive Website and Progressive Web App (PWA) |
| **Initial Environment** | Digital workflows (APIs, web apps, documents, human approvals, AI agents) |
| **Blockchain Infrastructure** | Solana, with a custom Rust program strictly where verifiable on-chain coordination provides justified value |
| **Core Operating Premise** | **A workflow should not collapse simply because one of its components fails.** |

---

## 4. Product Vision (`CONFIRMED`)

RELAY is a fault-tolerant digital workflow execution platform that coordinates people, applications, APIs, services, and AI agents to accomplish complex digital outcomes.

Users describe an objective they want completed—or manually author an explicit execution graph. RELAY helps translate that objective into an executable workflow composed of smaller tasks, explicit dependencies, capability requirements, least-privilege permissions, and independent verification conditions.

Individual tasks are executed by authorized human participants, AI agents, or external application/API executors. RELAY acts as the authoritative coordination and execution control plane: it manages the execution lifecycle, enforces state transitions, monitors progress and leases, validates outputs independently, isolates failures, and orchestrates recovery.

When an individual participant, AI agent, external integration, or task fails, RELAY preserves all previously verified work and recovers only the affected subgraph whenever technically safe to do so.

---

## 5. The Problem RELAY Addresses (`CONFIRMED`)

Modern digital workflows frequently span disconnected tools, human reviewers, automated scripts, SaaS APIs, and increasingly autonomous AI agents. A single business process—such as:

1. Information gathering
2. Data processing and normalization
3. Document or artifact generation
4. Independent quality verification
5. Authorized human approval
6. Final publication or settlement

—routinely breaks down in conventional automation platforms because those systems optimize for the happy path rather than partial failure. RELAY specifically targets twelve recurring execution failures:

1. **External API unavailability:** Upstream services experience downtime, timeouts, or rate limits mid-workflow.
2. **Invalid AI agent output:** Probabilistic agents return malformed JSON, hallucinated facts, or constraint-violating artifacts.
3. **Participant abandonment:** A human assignee or external agent claims a task and disappears without completing it.
4. **Duplicate task execution:** Retries, network hiccups, or race conditions cause the same task to execute twice.
5. **Stuck workflows:** Missing timeouts, unhandled edge states, or lost events leave workflows permanently stalled with no actionable diagnosis.
6. **Delayed approvals:** Workflows wait indefinitely on unresponsive approvers without escalation or expiration policies.
7. **Unverified upstream dependencies:** A dependency is marked complete despite producing defective output, poisoning downstream tasks.
8. **Unexpected service responses:** Schema drift, silent partial errors, or unexpected HTTP responses corrupt execution logic.
9. **Lost execution context:** Server restarts, worker crashes, or client disconnections discard intermediate state.
10. **Unsafe retries causing duplicate side effects:** Naive retries re-trigger non-idempotent actions (e.g., duplicate charges, duplicate emails, duplicate record creation).
11. **Loss of completed work on partial failure:** Failure at step 4 of 6 forces operators to restart from step 1, wasting time, compute, and budget.
12. **Split-brain state disagreement:** Clients, workers, integrations, and registries disagree on the authoritative state of a workflow or task.

RELAY provides a single authoritative execution and coordination protocol designed around the assumption that failures **will** occur, making them observable, contained, verifiable, and recoverable.

---

## 6. What RELAY Is Not (`CONFIRMED`)

To prevent scope creep and architectural dilution, RELAY explicitly rejects becoming any of the following:

- **Not a conventional task manager** (e.g., personal to-do lists or manual checklists without execution semantics).
- **Not a simple project management dashboard** (e.g., Kanban boards or Gantt charts lacking durable state machines and verification).
- **Not a basic AI chatbot** (conversational UX may assist planning, but AI is never the execution authority).
- **Not a generic AI agent directory** (agent discovery serves verified capability matching, not unvetted marketplace browsing).
- **Not a visual automation builder with blockchain bolted on** (every Solana interaction must justify its latency, cost, and complexity).
- **Not a blockchain transaction explorer** (users should never need to inspect raw on-chain signatures during ordinary workflows).
- **Not a decentralized payment application** (conditional escrow/settlement is an optional execution primitive, not a consumer wallet).
- **Not an "everything on-chain" protocol** (ordinary task execution, private payloads, and rapid state transitions belong off-chain).

---

## 7. Core Product & Engineering Principles (`CONFIRMED`)

All product specifications, architecture decisions, and code changes must conform to these fifteen principles:

1. **Reliability over unnecessary complexity:** Choose boring, proven, transactional primitives over distributed hype.
2. **Clear execution states:** Every workflow and task resides in one explicit, server-authoritative state machine state at any moment.
3. **Recoverability by design:** Preserve verified work; isolate failed subgraphs; model retries, reassignment, and compensation explicitly.
4. **Explicit permissions and authorization:** Default-deny, workspace-scoped, capability-scoped least privilege for humans, integrations, and AI agents.
5. **Verifiable execution:** Never treat an executor's self-report or AI confidence score as proof of completion.
6. **Minimal unnecessary blockchain interaction:** Use Solana strictly for verifiable commitments, conditional escrow, settlement, and tamper-evident audit anchors where off-chain databases alone are insufficient.
7. **Human control over important decisions:** Humans approve AI-generated workflow plans before execution and retain explicit override/approval gates for sensitive actions.
8. **Transparent failure reporting:** Surface exact failure causes, affected downstream tasks, side-effect risk, and recovery options without obscuring errors.
9. **Secure handling of data and credentials:** Never expose raw user credentials to AI agents, never log secrets, and never place PII or secrets on-chain.
10. **Strong separation between planning and execution:** Planning proposes structured DAGs; the deterministic execution engine validates and runs them.
11. **Progressive enhancement for web and PWA:** Deliver full core utility across desktop and mobile browsers, enhancing with offline drafts, installability, and push where supported without relying on unsupported browser APIs.
12. **Accessibility and usability:** Keyboard-first navigation, WCAG 2.1 AA contrast and semantics, screen-reader clarity, and legible mobile views for complex workflow graphs.
13. **Modular and extensible architecture:** Clean internal domain boundaries enabling evolution from modular monolith to selectively scaled services—and eventually physical-world task extensions—without premature distribution.
14. **Predictable behavior:** Deterministic state transitions, explicit idempotency contracts, and strict schema enforcement.
15. **Honest representation of system capabilities:** Never misrepresent offline queued actions as confirmed, never promise impossible "true exactly-once" external execution, and never claim unbuilt features exist.

---

## 8. Target Users (`CONFIRMED`)

| User Group | Primary Goal | Key RELAY Capabilities Needed |
| :--- | :--- | :--- |
| **Individual Users** | Coordinate multi-step digital outcomes without manually babysitting every step or losing progress on errors. | Objective-driven AI planning, clear review/approval UI, readable mobile/PWA status, automatic recovery. |
| **Business Users** | Reliably run repeatable operations combining automated steps, team approvals, and external SaaS tools. | Approval gates, escalation/timeouts, audit trails, workspace permissions, transparent notifications. |
| **Developers** | Connect custom APIs, internal services, and webhooks as trustworthy, schema-validated executors. | Capability registration API, webhook/callback contracts, idempotency keys, SDK/API documentation, testing tools. |
| **AI Agent Developers** | Register specialized autonomous agents to execute scoped tasks with verifiable outputs and bounded resource risk. | Agent identity & scoped tokens, input/output schemas, lease/heartbeat protocol, token/cost guardrails. |
| **Organizations** | Coordinate cross-departmental workflows and external service providers under strict governance and privacy controls. | Multi-tenant workspaces, RBAC, immutable audit logs, credential isolation, optional verifiable on-chain settlement. |
| **Workflow Operators** | Monitor live workflow health, diagnose stuck or failed executions, trigger safe manual recovery or compensation. | Operational dashboard, execution timelines, retry/reassign controls, dead-letter inspection, alerting. |

---

## 9. Shared Domain Glossary (`PROPOSED`)

- **Workflow:** A versioned, workspace-owned directed acyclic graph (DAG) of tasks, dependencies, policies, and verification rules created to achieve a defined objective.
- **Task:** An atomic unit of work within a workflow specifying required capability, input/output schemas, permissions, retry policy, deadline, and verification criteria.
- **Capability:** A typed, versioned declaration of an operation an executor can perform (schema contract + permission requirements + side-effect classification). Distinct from a task.
- **Executor:** An authenticated human participant, registered AI agent, or external application/service integration authorized to claim and execute tasks matching its registered capabilities.
- **Execution Attempt:** A single bounded invocation of a task by an assigned executor under a time-limited **Execution Lease** with a unique **Fencing Token** and **Idempotency Key**.
- **Verification Gate:** An independent validation check (schema check, deterministic rule, automated test, external confirmation, independent verifier, or human approval) required before a task transitions to `VERIFIED` / `COMPLETED`.
- **Recovery Operation:** A tracked, audited action (retry, backoff, executor reassignment, fallback branch, compensation, or manual intervention) performed to restore progress after failure while preserving verified upstream tasks.
- **Compensating Action:** A forward-executing corrective operation designed to undo or offset the business effect of an already-executed non-reversible external side effect.
- **Commitment Anchor:** An optional cryptographic digest (e.g., SHA-256 hash of a workflow manifest or verification milestone) committed to the Solana program without revealing sensitive off-chain payloads.

---

## 10. Related Documentation

- Functional and non-functional requirements: [`PRODUCT_REQUIREMENTS.md`](./PRODUCT_REQUIREMENTS.md)
- Detailed use cases (`UC-001`–`UC-020`): [`USE_CASES.md`](./USE_CASES.md)
- End-to-end UX journeys: [`USER_FLOWS.md`](./USER_FLOWS.md)
- Business model & long-term evolution: [`PRODUCT_STRATEGY.md`](./PRODUCT_STRATEGY.md)
- Architectural decisions & unresolved choices: [`DECISIONS_LOG.md`](../decisions/DECISIONS_LOG.md)
- Live repository state: [`CURRENT_STATE.md`](../status/CURRENT_STATE.md)
