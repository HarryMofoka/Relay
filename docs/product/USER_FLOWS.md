# RELAY — User Flows & Experience Journeys

> **Document Status:** `PROPOSED` (Detailed UX Flows) | `CONFIRMED` (Human Approval Gate, Wallet-Free Onboarding, Offline Honesty)  
> **Last Updated:** 2026-11-28  
> **Owner:** Product Design & Principal Architecture  
> **Traceability:** Implements journeys for [`USE_CASES.md`](./USE_CASES.md), [`PWA_ARCHITECTURE.md`](../architecture/PWA_ARCHITECTURE.md), and [`UX_REQUIREMENTS.md`](../design/UX_REQUIREMENTS.md).

---

## 1. Public Website Journey

### Objective
Enable first-time visitors, returning users, mobile visitors, and users relying on assistive technology to rapidly understand what RELAY does, why fault-tolerant workflow execution matters, how their data is protected, and how to enter the application.

### Flow Steps
1. **Landing & Value Proposition:** Visitor lands on `/` and sees concise messaging ("RELAY — Work that keeps moving") explaining digital workflow coordination, failure recovery, and human-in-the-loop control—without jargon or blockchain hype.
2. **Use-Case Exploration:** Visitor explores interactive examples (e.g., research -> draft -> verify -> human approve -> publish) demonstrating how a failed step recovers without restarting the whole pipeline.
3. **Security & Trust Inspection:** Visitor reviews `/security` and `/privacy` explaining least-privilege agents, independent verification, POPIA/GDPR data governance, and optional selective Solana anchors.
4. **Conversion / Re-entry:**
   - *First-time visitor:* Clicks **Get Started** -> enters Registration (`Section 2`).
   - *Returning visitor with active session:* Sees direct **Open Dashboard** CTA (or auto-redirects from `/login` to `/dashboard`).
   - *Mobile visitor:* Responsive single-column layout with sticky bottom or compact header CTA; no forced PWA install modal blocking content.
   - *Accessibility:* Skip-to-content link, semantic landmarks (`<header>`, `<main>`, `<nav>`, `<footer>`), full keyboard reachability, and static fallbacks for animated diagrams (`prefers-reduced-motion`).

```mermaid
flowchart TD
    A["Visitor arrives on RELAY website"] --> B{"Active session?"}
    B -- "Yes" --> C["Show 'Open Dashboard' CTA"]
    B -- "No" --> D["Explore value prop & interactive recovery demo"]
    D --> E["Review Use Cases & Security/Trust docs"]
    E --> F{"Choose Action"}
    F -- "Create Account" --> G["Authentication: Register"]
    F -- "Sign In" --> H["Authentication: Login"]
    C --> I["Enter RELAY Web/PWA App"]
    G --> I
    H --> I
```

---

## 2. Authentication Journey

> **Architecture Note (`UNRESOLVED` — `DEC-008`):** Specific auth provider and credential methods (Passkeys/WebAuthn, OAuth/OIDC, or Email+Password) are awaiting final decision. The flows below define required behavior independent of provider.

### Sub-Journeys
- **Account Registration:** User provides email + chosen credential (password meeting NIST/OWASP length rules, passkey, or OIDC SSO). Backend enforces rate limits, creates account in `UNVERIFIED_EMAIL` state, sends time-limited verification link/code, and prevents workflow activation until email is verified.
- **Email Verification:** User clicks signed, single-use, short-lived verification link. Expired links offer a rate-limited resend flow without leaking whether an email exists.
- **Login:** User authenticates -> if MFA is enabled (`P1` / org-enforced), prompts for TOTP/WebAuthn second factor -> issues secure server-validated session (HttpOnly, Secure, SameSite cookie or approved token architecture).
- **Logout:** User clicks **Sign Out** -> backend revokes server-side session record -> client clears in-memory state, IndexedDB workspace cache, and service worker user-data caches.
- **Password Reset (if password auth selected):** Generic confirmation message ("If an account exists, a reset link has been sent") -> single-use short-lived token -> invalidates **all** existing sessions upon password change -> sends security alert email.
- **Session Expiry:** When a session expires mid-use, API returns `401 Unauthorized`. Client preserves unsaved form/draft state in memory or local draft storage, displays a non-destructive re-authentication modal/screen, and resumes context after sign-in.
- **Account Recovery:** Recovery codes (for MFA loss) or verified identity recovery flow; strictly rate-limited and logged in security audit trail.
- **Unauthorized Access:** Authenticated user requesting an unauthorized workspace/resource receives `403 Forbidden` with an actionable "Request Access or Switch Workspace" screen—never revealing whether the target ID exists in another workspace.
- **Suspicious Login Activity:** Impossible travel, burst failed logins, or new-device logins trigger step-up verification/cooldown and dispatch a security notification email with a one-click "Revoke All Sessions" path.

```mermaid
flowchart TD
    A["User visits /login or /register"] --> B{"Auth Action"}
    B -- "Register" --> C["Submit credentials + rate-limit check"]
    C --> D["Send single-use email verification"]
    D --> E["Verify email -> Active Account"]
    B -- "Login" --> F["Validate credentials"]
    F -- "Invalid / Burst" --> G["Increment lockout/cooldown + generic error"]
    F -- "Valid" --> H{"MFA or Suspicious Login?"}
    H -- "Yes" --> I["Complete MFA / Step-up Verification"]
    H -- "No" --> J["Create Server Session + Audit Log"]
    I --> J
    J --> K{"First-time user?"}
    K -- "Yes" --> L["First-Time Onboarding"]
    K -- "No" --> M["Dashboard"]
    E --> L
```

---

## 3. First-Time Onboarding Journey

### Design Principles (`CONFIRMED`)
- Users must understand RELAY **without any blockchain knowledge**.
- **Never force wallet connection** during registration or standard onboarding (`REQ-BC-001`).

### Flow Steps
1. **Welcome & Role Selection:** Brief 1-screen welcome asking how the user expects to use RELAY (Individual, Business/Team, Developer/Agent Builder) to tailor starter examples.
2. **Workspace Setup:** Auto-creates a default Personal Workspace (or prompts for Team Workspace name).
3. **Interactive Concept Primer (Skippable, < 60 seconds):** Visualizes 3 core concepts in plain language:
   - *Workflow & Tasks:* Breaking an outcome into ordered or parallel steps.
   - *Executors & Verification:* Humans, apps, or AI agents do work; RELAY checks results before moving forward.
   - *Recovery:* If Step 3 fails, Steps 1 & 2 stay safe while Step 3 retries or reassigns.
4. **Guided Example Workflow:** Offers a safe sandbox example workflow (e.g., "Summarize brief -> Quality check -> Human approval -> Export report") that users can inspect or run immediately with zero external setup.
5. **Optional Integration Setup:** Explicitly skippable step to connect an API/webhook or external tool later.
6. **First Real Workflow Creation:** Direct CTA into **Create Your First Workflow** (`Section 5`).

---

## 4. Dashboard Journey

The dashboard is an **operational command surface**, not a decorative analytics showcase. Information hierarchy strictly prioritizes **what needs attention right now**.

### Priority Layout Order
1. **Requires Immediate Attention Banner / Queue (Top Priority):**
   - Pending Human Approvals assigned to the current user (with deadline countdown).
   - Workflows in `RECOVERING` or `FAILED` state requiring operator decision (e.g., ambiguous side effect, exhausted retries, expired integration token).
2. **Quick Action Bar:** Primary **+ Create Workflow** CTA, Workspace switcher, Global search/filter, Notification bell with unread badge.
3. **Active Workflows List / Cards:** Live status badge, progress indicator (`3/5 tasks verified`), current active/blocked task, last updated timestamp.
4. **Recent Activity & Recovery Feed:** Chronological stream of verifications, recoveries, approvals, and state transitions.
5. **Secondary Summaries (Collapsible / Secondary Tab on Mobile):** Completed workflows, Failed workflows archive, Executor & Integration health indicators (`Healthy` / `Degraded` / `Auth Expired`), and Workspace usage/AI budget meter.

---

## 5. Workflow Creation Journey (Critical Path)

> **Mandatory Safety Boundary (`CONFIRMED`):** RELAY must **never** silently activate or execute an AI-generated workflow simply because the AI produced a plan. Explicit human review and approval is mandatory (`DEC-002`).

### Sequence Steps
1. User selects **Create Workflow**.
2. User enters a plain-language objective (or selects **Manual Builder** to skip AI).
3. If AI-assisted: RELAY analyzes the objective and identifies missing parameters (e.g., target recipient, approval policy, deadline, or required integration).
4. User answers clarifying prompts (or skips optional ones).
5. AI Planner generates a structured workflow proposal adhering to the plan schema.
6. RELAY renders the proposed **Task Graph** (visual DAG on desktop; structured dependency list on mobile).
7. RELAY clearly displays per-task execution requirements: assigned capability, executor type, required permissions, side-effect warning badges (`External Write`), verification gates, and estimated AI/runtime cost.
8. **Human Review & Modification:** User inspects every task, adds/removes tasks, edits inputs, inserts human approval gates, or replaces unresolved capabilities.
9. **Explicit Approval Boundary:** User reviews the pre-flight summary (integrations accessed, permissions granted, side-effect tasks) and explicitly clicks **Approve & Activate** (or **Save as Ready** without starting).
10. **Deterministic Validation (`VALIDATING`):** Workflow engine verifies DAG acyclicity, schema compatibility, capability existence, and user authorization—independent of the AI planner.
11. Workflow transitions to `READY` -> `ACTIVE` (if immediate launch chosen) and becomes eligible for task scheduling.

```mermaid
sequenceDiagram
    actor User
    participant UI as Web/PWA Client
    participant API as Backend API
    participant AI as AI Planner
    participant Val as Deterministic Validator
    participant Eng as Workflow Engine

    User->>UI: Click "Create Workflow" & enter objective
    UI->>API: POST /api/v1/workflows (DRAFT)
    API-->>UI: workflow_id (DRAFT)
    User->>UI: Request AI Plan
    UI->>API: POST /workflows/{id}/plan
    API->>AI: Objective + Authorized Capability Metadata
    alt Missing critical details
        AI-->>API: Clarifying questions
        API-->>UI: Display questions
        User->>UI: Submit answers
        UI->>API: POST /workflows/{id}/plan (with answers)
        API->>AI: Refined prompt
    end
    AI-->>API: Structured Workflow Proposal JSON
    API->>Val: Validate proposal schema & capabilities
    Val-->>API: Validation warnings / unresolved items
    API-->>UI: Render Proposal Graph + Risk & Permission Summary
    User->>UI: Edit tasks, add approval gates, review risks
    User->>UI: Explicitly click "Approve & Activate"
    UI->>API: POST /workflows/{id}/activate (Idempotency-Key)
    API->>Val: Final deterministic DAG & permission validation
    alt Validation Passed
        Val-->>Eng: Transition DRAFT -> VALIDATING -> READY -> ACTIVE
        Eng-->>UI: Workflow ACTIVE (Execution Started)
    else Validation Failed
        Val-->>UI: 422 Validation Errors (Remain in DRAFT)
    end
```

---

## 6. Workflow Execution Journey

```mermaid
sequenceDiagram
    participant Eng as Workflow Engine
    participant Sch as Task Scheduler
    participant Reg as Executor Registry
    participant Exe as Assigned Executor
    participant Ver as Verification Service
    participant Aud as Audit Log

    Eng->>Eng: Workflow transitions READY -> ACTIVE
    Eng->>Sch: Evaluate tasks with all dependencies COMPLETED -> READY
    Sch->>Reg: Query authorized, healthy executors for Capability
    Reg-->>Sch: Compatible executor candidate
    Sch->>Eng: Atomic lock: Task READY -> ASSIGNED (Lease + Fencing Token)
    Eng->>Exe: Dispatch execution request + scoped inputs + Idempotency Key
    Exe->>Eng: Acknowledge (ASSIGNED -> ACCEPTED -> RUNNING)
    loop While Running
        Exe->>Eng: Heartbeat (extend lease within deadline)
    end
    Exe->>Eng: Submit result (attempt_id, fencing_token, payload/artifact)
    Eng->>Ver: Task RUNNING -> SUBMITTED -> VERIFYING
    Ver->>Ver: Run schema checks, deterministic rules, external/human checks
    alt Verification Passed
        Ver-->>Eng: VerificationRecord(PASSED)
        Eng->>Aud: Log task.verified & task.completed
        Eng->>Eng: Task VERIFIED -> COMPLETED; unlock downstream tasks
        opt All terminal tasks COMPLETED
            Eng->>Aud: Log workflow.completed
            Eng->>Eng: Workflow ACTIVE -> COMPLETED
        end
    else Verification Failed
        Ver-->>Eng: VerificationRecord(FAILED + diagnostics)
        Eng->>Eng: Trigger Failure & Recovery Journey
    end
```

---

## 7. Failure and Recovery Journey

### End-to-End Scenario: 5-Task Workflow Where Task 3 Fails
Consider a 5-task workflow:
- `T1`: Gather research data (`COMPLETED`)
- `T2`: Normalize dataset (`COMPLETED`, depends on `T1`)
- `T3`: Generate draft report via AI Agent A (depends on `T2`) -> **Agent A becomes unavailable mid-run**
- `T4`: Human quality approval (depends on `T3`)
- `T5`: Publish final report via external CMS API (depends on `T4`)

### Recovery Steps
1. **Detection:** Agent A stops sending heartbeats; Lease Reaper detects expired lease on `T3` (or receives connection/503 error).
2. **Failure Recording:** RELAY records `Attempt #1` failed (`EXECUTOR_UNAVAILABLE`), logs audit event, and marks `T3` as `EXPIRED` / `RETRYABLE_FAILURE`.
3. **Preservation of Completed Work:** `T1` and `T2` remain `COMPLETED` with their verified outputs locked and untouched.
4. **Impact Analysis:** Engine inspects DAG: `T4` and `T5` are downstream of `T3` and remain `PENDING`; workflow transitions `ACTIVE` -> `RECOVERING`.
5. **Safety Evaluation:** Engine checks `T3` side-effect class (`NONE` — pure document synthesis) and retry budget (`1/3` used) -> confirms safe to retry/reassign.
6. **Alternative Executor Evaluation:** Recovery Service queries Capability Registry for another authorized executor supporting `generate_report:v1` (e.g., AI Agent B or an authorized Human Author).
7. **Permission & Compatibility Check:** Verifies Agent B holds workspace authorization and matching input/output schemas.
8. **Reassignment (or Human Escalation):**
   - If compatible Agent B is healthy -> revokes Agent A's lease, creates `Attempt #2` with incremented `fencing_token`, assigns `T3` to Agent B.
   - If no automated replacement exists -> notifies operator with one-click options: **Retry**, **Assign to Human**, **Modify Task**, or **Cancel Workflow**.
9. **Replacement Execution:** Agent B executes `T3` using preserved verified outputs from `T2`.
10. **Independent Verification:** Verification Service validates Agent B's report against schema and quality rules.
11. **Resumption:** `T3` becomes `COMPLETED`; workflow returns `RECOVERING` -> `ACTIVE`; `T4` transitions `PENDING` -> `READY` and notifies the human approver.
12. **Audit Recording:** Complete `RecoveryOperation` timeline links `T3` Attempt #1 failure, lease revocation, reassignment to Agent B, and verification pass.

```mermaid
flowchart TD
    A["T1 & T2 COMPLETED (Preserved)"] --> B["T3 RUNNING on Agent A"]
    B --> C["Agent A crashes / lease expires"]
    C --> D["Detect failure & record Attempt #1 EXPIRED"]
    D --> E["Workflow -> RECOVERING; T4 & T5 remain PENDING"]
    E --> F{"Safe to retry? (Side-effect & budget check)"}
    F -- "No (Ambiguous external side effect / budget exhausted)" --> G["Task -> PERMANENT_FAILURE / Operator Review"]
    F -- "Yes" --> H{"Healthy alternate executor available?"}
    H -- "Yes" --> I["Verify permissions & assign T3 to Agent B (new fencing token)"]
    H -- "No" --> J["Backoff retry on Agent A OR escalate to Operator"]
    I --> K["Agent B executes T3 using preserved T2 output"]
    K --> L{"Independent verification passes?"}
    L -- "Yes" --> M["T3 COMPLETED -> Workflow ACTIVE -> Unlock T4 & T5"]
    L -- "No" --> F
    G --> N{"Operator Action"}
    N -- "Manual Fix / Reassign" --> I
    N -- "Compensate / Cancel" --> O["Execute Compensation / Workflow CANCELLED or FAILED"]
```

### When Automatic Recovery Is Impossible (`CONFIRMED` Honest Boundary)
Automatic recovery **must halt** and require human intervention when:
- A task with `NON_IDEMPOTENT_EXTERNAL` side effects timed out with unknown external state (retrying risks duplicate charges, emails, or external records).
- Required integration credentials expired (`401`) or were revoked.
- All eligible executors failed deterministically due to invalid upstream business semantics or missing permissions.
- Retry budgets or workspace spend caps are exhausted.
- A required human approval was explicitly rejected with `TERMINATE_ON_REJECT`.

---

## 8. Human Approval Journey

```mermaid
sequenceDiagram
    participant Eng as Workflow Engine
    participant Notif as Notification Service
    actor Reviewer as Authorized Approver
    actor Backup as Escalation Approver
    participant UI as Web/PWA App

    Eng->>Eng: Create Approval(PENDING, deadline)
    Eng->>Notif: Dispatch approval.requested (In-App + Email + optional Push)
    Notif-->>Reviewer: Notification with deep link (no sensitive payload in Push/Email)
    alt Reviewer responds before deadline
        Reviewer->>UI: Open approval screen (authenticated, online)
        UI-->>Reviewer: Display verified inputs, submitted output, diff/risk summary
        Reviewer->>UI: Submit APPROVE or REJECT + rationale
        UI->>Eng: POST /approvals/{id}/decision (Idempotency-Key)
        Eng->>Eng: Verify role, pending state, audit log
        Eng-->>UI: Decision confirmed; downstream unlocked or failure policy applied
    else Approval deadline expires
        Eng->>Notif: Escalate to Backup Approver or Operator
        Notif-->>Backup: Escalation alert
        Note over Eng: Never auto-approve on timeout by default
    end
```

---

## 9. Mobile and PWA Journey

### Full Lifecycle on Mobile Browsers & Installed PWAs
1. **Discovery & Installation:**
   - *Android/Desktop Chromium:* When installability criteria are met, RELAY surfaces a subtle, non-intrusive "Install RELAY App" banner in settings/header using `beforeinstallprompt` (never hijacking first paint).
   - *iOS Safari:* Because Safari does not fire `beforeinstallprompt`, RELAY detects iOS Safari and offers an optional help sheet explaining *Share -> Add to Home Screen*.
2. **App Launch & Responsive Navigation:** Launches in `standalone` display mode with bottom navigation bar (`Dashboard`, `Approvals`, `Workflows`, `Notifications`, `More`) sized for touch targets (>= 44x44 CSS px).
3. **Mobile Dashboard & Monitoring:** Prioritizes pending approvals and failed workflows first. Workflow detail defaults to a **Simplified Execution Timeline / Step List** with an optional pan/zoom DAG canvas toggle.
4. **Mobile Workflow Creation:** Step-by-step wizard (Objective -> Clarify -> Review Task List -> Approve & Start) avoiding cramped desktop multi-pane builders.
5. **Notifications:** In-app notification center works everywhere. Web Push is requested strictly on explicit user gesture (e.g., toggling "Enable Push Alerts" in settings). On iOS, UI explains that Push requires Home Screen installation (`CONFIRMED` iOS 16.4+ requirement).
6. **Network Interruptions & Offline Access:**

| Capability | Available Offline? | Exact Behavior |
| :--- | :--- | :--- |
| App shell & navigation | **Yes** | Loaded from Service Worker cache; persistent **Offline Mode** status pill displayed. |
| View previously synced non-sensitive workflow summaries | **Yes (Read-Only)** | Served from local IndexedDB with visible "Last synced: [time] — May be stale" indicator. |
| Draft new workflow objectives locally | **Yes (Unconfirmed)** | Stored in local IndexedDB drafts labeled "Local Draft — Pending Sync". Never shown as server-saved. |
| Activate workflows / Claim tasks / Submit Human Approvals | **No (Blocked)** | Controls disabled with clear message: "Connection required for authoritative actions." |
| Trigger external integrations / Solana settlement | **No (Blocked)** | Requires live authenticated server confirmation. |

7. **Reconnection & Synchronization:**
   - On `online` event (and on app foreground resume, since iOS Safari does **not** support `SyncManager` Background Sync), client verifies session validity.
   - If session expired while offline -> prompts re-login while preserving local drafts safely.
   - Syncs queued local drafts with `Idempotency-Key` and optimistic version check; on conflict, prompts user to resolve rather than silently overwriting.
8. **App Updates:** Service Worker detects new release in background and displays a non-disruptive toast: *"A new version of RELAY is ready — Reload to update"*, avoiding mid-form page reloads.
9. **Uninstallation & Data Cleanup:** Before uninstalling—or on explicit Sign Out—users can clear all local caches/IndexedDB data; explicit Sign Out always purges workspace caches automatically to protect shared devices.
