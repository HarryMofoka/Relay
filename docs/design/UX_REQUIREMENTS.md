# RELAY — User Experience & Accessibility Requirements

> **Document Status:** `PROPOSED` (Screen-Level UX Specifications & Accessibility Standards) | `CONFIRMED` (Wallet-Free Onboarding, Explicit AI Plan Approval, Honest Offline UX, WCAG 2.1 AA Target)  
> **Last Updated:** 2026-11-28  
> **Owner:** Product Design & Frontend Engineering  
> **Traceability:** Pairs with [`DESIGN_SYSTEM.md`](./DESIGN_SYSTEM.md), [`USER_FLOWS.md`](../product/USER_FLOWS.md), and [`PWA_ARCHITECTURE.md`](../architecture/PWA_ARCHITECTURE.md).

---

## 1. Screen-by-Screen UX Requirements (All 14 Core Surfaces) (`PROPOSED`)

### 1.1 Landing Page (`/`)
- **Primary Goal:** Communicate RELAY's value (*"Work that keeps moving — fault-tolerant digital workflow execution"*) in plain language within 5 seconds.
- **Required Elements:** Concise hero headline + CTA; interactive/step-by-step visual showing a 5-step workflow recovering from Step 3 failure while keeping Steps 1–2 intact; clear positioning cards (Teams, Developers, AI Agents); transparent Security & Privacy summary link; direct **Open Dashboard** CTA for already-authenticated visitors.
- **Anti-Patterns Forbidden:** No crypto/wallet jargon on the primary hero; no blocking PWA install popups on first load.

### 1.2 Authentication (`/login`, `/register`, `/verify-email`, `/reset-password`)
- **Requirements:** Clear form labels (never placeholder-only labels), inline accessible error messages (`aria-describedby`), generic login failure copy to prevent email enumeration, password visibility toggle with accessible label, rate-limit countdown feedback, clear MFA/passkey prompt when active, and non-destructive re-authentication modal when an active session expires mid-work.

### 1.3 Onboarding (`/onboarding`)
- **Requirements:** Zero blockchain knowledge or wallet connection required (`REQ-BC-001`). 3-step skippable flow: (1) Role/Workspace setup, (2) 3-card interactive concept overview (Workflows -> Independent Verification -> Partial Failure Recovery), (3) Launch a safe built-in **Sandbox Example Workflow** or jump directly to **Create First Workflow**.

### 1.4 Dashboard (`/dashboard`)
- **Information Hierarchy (Strict Top-to-Bottom Priority):**
  1. **Requires Your Attention:** Pending Human Approvals (with deadline timer) and `RECOVERING`/`FAILED` workflows requiring operator action.
  2. **Quick Actions:** Prominent **+ Create Workflow**, workspace switcher, status filter bar.
  3. **Active Workflows:** Live status, verified task fraction (`3 / 5 verified`), active step label, last update timestamp.
  4. **Recent Activity & Health Strip:** Recent verifications/recoveries, Executor & Integration health indicators (`Healthy` / `Auth Expired`), workspace usage meter.
- **Empty State:** For brand-new workspaces, present the guided Sandbox Example Workflow alongside **Create Workflow** rather than an empty table.

### 1.5 Workflow Builder (`/workflows/new` & `/workflows/:id/edit`)
- **Dual Mode:** Seamless toggle between **AI-Assisted Planning** and **Manual Builder** (`UC-002`, `UC-003`).
- **AI Planning UX:** Objective input -> clarifying question cards (if planner detects gaps) -> visual review of proposed DAG + **Pre-Flight Risk & Permission Summary** highlighting every external integration accessed, every `NON_IDEMPOTENT_EXTERNAL` task, any `UNRESOLVED_CAPABILITY` placeholders, and estimated budgets.
- **Explicit Approval Gate (`CONFIRMED`):** Primary button reads **"Approve Plan & Activate"** (distinct from **"Save Draft"**) and remains disabled if any validation error or unresolved capability exists.
- **Mobile Adaptation:** Guided step-by-step wizard rather than cramped split-pane canvas.

### 1.6 Workflow Graph & Execution View (`/workflows/:id`)
- **Desktop (`>= 1024px`):** Interactive pan/zoom DAG canvas (`DagGraphCanvas`) with fit-to-screen, zoom controls, topological stage alignment, click-to-inspect side drawer, and one-click **"Highlight Blocked Downstream Tasks"** when a node fails.
- **Mobile (`< 768px`) & Accessibility Toggle:** Defaults to **`StageTimelineList`** (clean sequential/grouped stage list showing dependencies as readable chips), with an explicit toggle to switch between **List View** and **Graph View** on any device (`REQ-PWA-002`).
- **Live Updates:** Real-time SSE transition updates announce status changes politely via `aria-live="polite"` without stealing keyboard focus.

### 1.7 Task Details Inspector (Drawer / `/workflows/:id/tasks/:taskId`)
- **Structured Tabs:**
  - *Overview:* Description, current state badge, capability version, side-effect classification badge, deadline & active lease countdown, assigned executor.
  - *Inputs & Outputs:* Verified mapped inputs, submitted JSON output & downloadable artifact references (with SHA-256 display).
  - *Verification:* Ordered list of verification gates (Schema, Rules, External Check, Human Approval) with pass/fail diagnostic details.
  - *Attempts & Recovery:* Chronological attempt history (`Attempt #1`..`#N`, `fencing_token`, duration, normalized redacted error code, `correlation_id`, recovery actions taken) + authorized operator controls (**Retry**, **Reassign Executor**, **Compensate**, **Abort**).

### 1.8 Executor Management (`/executors`)
- **Requirements:** Tabular (desktop) / Card (mobile) catalog of Human, App Service, and AI Agent executors showing `trust_status` (`Pending Approval`, `Verified`, `Suspended`, `Revoked`), live `health_status`, bound capabilities, active concurrency, and clear **Approve / Suspend / Revoke** governance actions. Registration wizard displays issued API credentials **once** with copy confirmation.

### 1.9 Agent Management (`/agents` — `P1-Post-MVP`)
- **Requirements:** Dedicated security-first view for `AI_AGENT` executors highlighting: explicit **Tool Allowlist** (showing empty/default-deny clearly), hard **Max Iterations**, **Max Tokens/Spend per Attempt**, version hash, verification pass rate, guardrail trigger history (`AGENT_POLICY_VIOLATION`, `AGENT_LOOP_DETECTED`), and a prominent one-click **Emergency Revoke** action.

### 1.10 Integration Management (`/integrations`)
- **Requirements:** Shows connected services, granted OAuth scopes, connection health (`Healthy`, `Auth Expired`, `Degraded`), circuit-breaker indicator, and bound workflows.
- **Security UX:** Displays masked credential hint only (`...a8f2`) — never plaintext secrets. **Test Connection** shows live check latency/result; **Disconnect** checks for `ACTIVE` dependent workflows and displays an explicit warning list before confirming.

### 1.11 Execution History & Audit Log (`/workflows/:id/audit` & `/audit`)
- **Requirements:** Reverse-chronological filterable timeline (filter by date range, action type, actor, task ID, `correlation_id`). Clearly distinguishes normal transitions, approvals, permission mutations, recoveries, and optional Solana commitment anchor links (`P1`, showing cluster + confirmation status). Strictly read-only UI (no edit/delete buttons).

### 1.12 Approval Interface (`/approvals` & `/approvals/:id`)
- **Requirements:** Dedicated decision workspace free of distractions. Clearly presents:
  1. What workflow and task is paused waiting on this decision.
  2. Exact submitted output / evidence preview and upstream context.
  3. Downstream impact & side-effect warning (*"Approving unlocks Task 5: Publish to CMS [External Write]"*).
  4. Deadline countdown and escalation policy notice.
  5. Clear **Approve** and **Reject** controls separated visually, with mandatory rationale field on **Reject** (and optional rationale on **Approve**).
- **Offline Guard (`CONFIRMED`):** If device is offline, both buttons are visibly disabled with clear helper text: *"You are offline. Reconnect to submit an authoritative approval decision."*

### 1.13 Notifications (`/notifications` & Header Bell Drawer)
- **Requirements:** Persistent in-app inbox categorized by severity (`Critical`, `Warning`, `Info`) with unread filter, mark-all-read, and direct deep links to the exact approval or failed task. Preferences panel lets users toggle Email and optional Web Push (`P1`) per event category, displaying plain-language iOS Safari Home-Screen instructions when Web Push requires installation.

### 1.14 Settings (`/settings`)
- **Sections:** Profile & Security (active sessions with "Revoke All", MFA `P1`), Workspace & Members/RBAC (`UC-015`), Quotas & AI Spend Caps, Privacy & Data Governance (Data Export, Account Deletion with clear POPIA/GDPR audit explanation), and **Device & PWA Storage** (sync status, local draft count, "Clear Local Cached Data" button, install guide).

---

## 2. Accessibility Requirements (WCAG 2.1 Level AA Mandatory Baseline) (`CONFIRMED` Target / `PROPOSED` Verification)

| Accessibility Area | Mandatory Engineering & Design Standard |
| :--- | :--- |
| **Keyboard Navigation** | 100% of interactive flows (including Dashboard, Workflow Builder, Stage List, DAG node selection, Approval decisions, Modals, and Drawers) must be operable via keyboard alone (`Tab`, `Shift+Tab`, `Enter`, `Space`, `Escape`, arrow keys for menus/DAG nodes). Provide a visible **"Skip to main content"** link on first `Tab`. |
| **Focus Management** | Never strip `:focus-visible` outlines. Trap focus inside open modals/drawers and deterministically return focus to the triggering element upon close. Move focus logically on route navigation and error summaries. |
| **Semantic HTML & Landmarks** | Use native interactive elements (`<button>`, `<a href>`, `<input>`, `<fieldset>`, `<table>`) and proper landmarks (`<header>`, `<nav>`, `<main>`, `<aside>`, `<footer>`) with one logical `<h1>` per page and non-skipped heading hierarchy. |
| **Color Contrast** | Minimum `4.5:1` contrast ratio for normal text and `3:1` for large text, icons, status borders, and focus indicators across both Light and Dark themes. Never communicate status, errors, or graph edge types via color alone. |
| **Screen Reader Compatibility** | Accessible names (`aria-label` / `aria-labelledby`) on all icon buttons; `aria-invalid` + `aria-describedby` on form errors; `aria-live="polite"` for live workflow state updates and toast confirmations; `aria-live="assertive"` strictly for critical offline/session-expired alerts; full keyboard & screen-reader parity in `StageTimelineList` for complex DAG workflows. |
| **Zoom, Reflow & Reduced Motion** | Full usability at `200%` browser zoom and `320px` CSS viewport width without horizontal overflow (except optional pan/zoom DAG canvas which always offers the reflowing List View alternative); respect `prefers-reduced-motion`. |
