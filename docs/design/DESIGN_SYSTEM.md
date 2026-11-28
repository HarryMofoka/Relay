# RELAY — Design System Specification

> **Document Status:** `CONFIRMED` (Public Website Visual Identity: Obsidian & Molten Solar Ember) | `PROPOSED` (Authenticated Console Semantic Token Architecture & Component System)  
> **Repository Check (`CONFIRMED`):** Public website typography (`Anta`, `Plus Jakarta Sans`, `JetBrains Mono`), obsidian/molten-ember color tokens, logo mark (`public/icon.svg`), and responsive hero/section layout are implemented in `src/app/globals.css`, `src/app/layout.tsx`, and `src/components/*` as of 2026-11-29. Authenticated console dual-theme tokens remain `PROPOSED` ahead of Phase 2.  
> **Last Updated:** 2026-11-29  
> **Owner:** Product Design & Frontend Architecture

---

## 1. Visual Identity & Aesthetic Direction (`CONFIRMED` — Public Site / `PROPOSED` — Console)

RELAY must look and feel like a **polished, trustworthy, modern AI & workflow infrastructure product**—comparable in clarity, restraint, and precision to systems-grade engineering platforms, never a flashy crypto, Web3, or blockchain dashboard.

### Public Website Visual Palette & Typography (`CONFIRMED`)
- **Canvas & Surfaces:** Pure Obsidian `#000000` canvas, `#080706` / `#0A0806` elevated dark cards, warm ember hairline borders (`rgba(255, 150, 70, 0.16–0.28)`), and frosted ember-glass controls (`rgba(220, 110, 40, 0.16)` / `rgba(255, 150, 70, 0.20)`).
- **Molten Solar Ember Accents:** Primary luminous amber `#FF9646`, deep molten ember `#DC6E28` / `#C9440C`, warm gold highlight `#FAD53E`, and crisp white `#FFFFFF` primary pills with `#030103` dark ink.
- **Brand Mark (`public/icon.svg`):** Round white circular emblem with a clean four-point sparkle cut-out.
- **Typography:**
  - **Display (`--font-anta`):** `Anta` (weight `400`) — rounded futuristic geometric display font used for hero lockup, navigation wordmark, section headings, and KPI figures.
  - **UI & Body (`--font-sans`):** `Plus Jakarta Sans` — legible contemporary sans-serif for dense copy, labels, and interactive cards.
  - **Technical & Telemetry (`--font-mono`):** `JetBrains Mono` — used for task keys, fencing tokens, JSON manifests, audit digests, and telemetry consoles.
- **Non-Blockchain & Plain-Language Copy Rule:** Public marketing copy, badges, code examples, iconography, and previews explain resilient workflow automation (AI agents, people, and external APIs) in plain business/product language—strictly avoiding both crypto/blockchain terms (`wallet`, `on-chain`, `Solana`, `Web3`) and crypto-adjacent or protocol-heavy terms that confuse non-blockchain visitors (`contracts`, `tokens`, `epochs`, `vaults`, `pools`, `proof`, `signed`, `checksum`, `tamper-evident`, `append-only`, `DAG`, `ACID`, `non-idempotent`).

### Core Visual Principles
1. **Clarity over decoration:** Dense operational information (task status, failure reason, side-effect warnings, approver deadlines) must be scannable in under 2 seconds.
2. **Strong visual hierarchy:** Separate primary actionable alerts (pending approvals, failed/recovering tasks) from secondary operational metrics via crisp surface contrast, typography scale, and spacing—never flashing animations.
3. **Calm precision:** Favor neutral architectural surfaces with purposeful semantic accents reserved strictly for state, focus, and primary CTAs.
4. **Honest visual semantics:** Offline status, unconfirmed local drafts, AI-proposed (unapproved) steps, and external side-effect risks each carry unmistakable visual treatments so users never mistake provisional state for verified state.
5. **Dual Theme Readiness (`PROPOSED`):** Architecture all surfaces via CSS custom properties supporting both **Light Mode** and **Dark Mode** respecting `prefers-color-scheme` with an explicit user override, guaranteeing WCAG 2.1 AA contrast in both themes.

---

## 2. Semantic Design Token Architecture (`PROPOSED`)

> *Governance Rule:* Components must consume **semantic tokens** (`--color-surface-elevated`, `--color-status-failed-fg`) rather than raw hex values so final brand colors can be approved and updated cleanly without refactoring UI components.

### 2.1 Surface, Text & Border Tokens
- **Surfaces:** `--surface-canvas` (page backdrop), `--surface-primary` (cards/panels), `--surface-elevated` (modals/popovers/selected nodes), `--surface-subtle` (table headers, code blocks, muted banners), `--surface-offline-bar` (high-visibility offline indicator).
- **Text Hierarchy:** `--text-primary` (>= 7:1 preferred / >= 4.5:1 minimum against canvas), `--text-secondary` (>= 4.5:1), `--text-muted` (labels/timestamps, >= 4.5:1), `--text-inverse` (on primary buttons).
- **Borders & Focus:** `--border-subtle` (hairline dividers), `--border-strong` (inputs/selected cards), `--focus-ring` (high-contrast 2px solid + 2px offset visible on all keyboard-focusable controls).
- **Brand Accent (`CONFIRMED` Public Site — Molten Solar Ember `#FF9646` / `#DC6E28` / `#FAD53E`):** `--accent-primary`, `--accent-primary-hover`, `--accent-subtle-bg`.

### 2.2 State-Machine Semantic Mapping (`PROPOSED`)

**Accessibility Rule (`CONFIRMED`):** Color must **never** be the sole indicator of workflow or task state. Every state badge combines **Semantic Color + Distinct Icon + Explicit Text Label**.

| Workflow / Task State Group | Semantic Token Family | Required Icon Cue | Visual Treatment |
| :--- | :--- | :--- | :--- |
| `DRAFT`, `PENDING`, `READY` | `--status-neutral-*` | Hollow circle / Queue icon | Subtle outline or muted neutral pill; clearly non-running |
| `VALIDATING`, `ASSIGNED`, `ACCEPTED`, `RUNNING`, `SUBMITTED`, `VERIFYING` | `--status-active-*` (Info/Blue) | Solid progress / Spinner (static dot under `prefers-reduced-motion`) | Clear active indicator; distinct sub-label for `Verifying` |
| `PAUSED`, `RETRYABLE_FAILURE`, `RECOVERING`, `DISPUTED`, `Approval Pending` | `--status-warning-*` (Amber) | Pause / Refresh / Clock / Alert triangle | High-visibility attention state signaling wait or active recovery |
| `VERIFIED`, `COMPLETED`, `APPROVED` | `--status-success-*` (Green) | Checkmark / Shield-check | Calm, authoritative completion confirmation |
| `FAILED`, `PERMANENT_FAILURE`, `EXPIRED`, `REJECTED` | `--status-danger-*` (Red) | X-circle / Octagon alert | Unmistakable failure badge paired with concise error code |
| `CANCELLING`, `CANCELLED` | `--status-cancelled-*` (Muted slate/strikethrough) | Slash / Stop icon | Clearly terminated; never mistaken for `COMPLETED` |
| **Provisional / Local Draft / AI Unapproved** | `--status-provisional-*` | Dashed border + Sparkle (AI) or Device icon (Local) | Visually distinct dashed border communicating "Not yet active/authoritative" |
| **External Side-Effect Warning (`NON_IDEMPOTENT_EXTERNAL`)** | `--badge-side-effect-*` | External-bolt / Caution badge | Prominent badge shown on Workflow Review, Task Inspector, and Recovery dialogs |

---

## 3. Typography, Spacing & Layout Grid (`PROPOSED`)

### 3.1 Typography Scale (`CONFIRMED` — `Anta` Display + `Plus Jakarta Sans` UI + `JetBrains Mono`)
- **Display Family (`--font-anta`):** `Anta` (400) for hero lockup, navigation wordmark, major section headings, and KPI figures.
- **UI Sans Family (`--font-sans`):** `Plus Jakarta Sans` with system UI fallback stack for crisp legibility and fast LCP without layout shift.
- **Monospace Family (`--font-mono`):** `JetBrains Mono`, mandatory for `workflow_id`, `task_key`, capability semver (`document.generate_pdf@1.2.0`), JSON schemas, SHA-256 digests, `correlation_id`, Solana signatures/PDAs (`P1`), and error codes. Apply `font-variant-numeric: tabular-nums` to all counts, latencies, timestamps, and spend figures so tables align cleanly.
- **Type Scale:** `12px` (metadata/badges), `14px` (dense operational UI/tables), `16px` (body/mobile inputs — avoids iOS Safari auto-zoom on input focus!), `20px` (section headings), `24px–32px` (page titles/marketing headers).

### 3.2 Spacing, Breakpoints & Touch Targets
- **Spacing Grid:** Base `4px` scale (`4, 8, 12, 16, 20, 24, 32, 48, 64px`).
- **Responsive Breakpoints:**
  - `mobile`: `< 768px` (single column, bottom nav bar, Stage/Dependency list default)
  - `tablet`: `768px – 1023px` (rail nav, 2-column grid, overlay drawers)
  - `desktop`: `>= 1024px` (collapsible sidebar, split DAG canvas + inspector)
  - `wide`: `>= 1440px` (max readable prose/content widths preserved; canvas uses full width)
- **Touch Targets (`CONFIRMED` WCAG/Mobile Standard):** Minimum `44 x 44 CSS px` interactive hit area on all mobile touch controls, with `>= 8px` gap between destructive and constructive buttons (e.g., **Reject** vs. **Approve**).

### 3.3 Motion & Reduced Motion
- Subtle, purposeful transitions (`150ms–200ms ease-out`) strictly for drawer slides, focus transitions, and graph panning.
- Mandatory `@media (prefers-reduced-motion: reduce)` support disabling spinners/pulse animations and replacing animated transitions with instant state swaps.

---

## 4. Core Component Inventory (`PROPOSED`)

| Component | Primary Role | Key Built-In States / Safeguards |
| :--- | :--- | :--- |
| **`StatusBadge`** | Displays Workflow/Task/Executor/Integration state | Color + Icon + Label; tooltip/screen-reader description |
| **`WorkflowNodeCard`** | Renders a task inside Desktop DAG canvas or Mobile List | Task title, capability badge, executor type icon, state badge, side-effect warning pill, attempt count (`Attempt 2/3`) |
| **`DagGraphCanvas`** | Interactive desktop visualization of task dependencies | Pan/zoom, fit-to-view, minimap (for > 25 nodes), keyboard node traversal, highlight upstream/downstream impact path on failure |
| **`StageTimelineList`** | Accessible & mobile-first topological view of a workflow | Groups tasks by topological depth/stage; expandable dependency chips; zero horizontal scroll |
| **`ApprovalCard` / `ApprovalBar`** | Human-in-the-loop review surface | Displays evidence artifacts, upstream inputs, side-effect warnings, deadline countdown, disabled offline explanation, explicit rationale input |
| **`DiagnosticErrorCard`** | Transparent failure & recovery panel | Shows normalized error code, redacted summary, `correlation_id` (copy button), affected downstream tasks, side-effect safety notice, clear recovery actions |
| **`OfflineSyncBanner`** | Honest connectivity & PWA sync indicator | Distinguishes `Offline (Read-Only)`, `Local Drafts Pending Sync (N)`, `Sync Conflict`, and `Update Available — Reload` |
| **`EmptyStatePanel`** | Actionable guidance when lists/dashboards have zero items | Concise explanation + single clear primary CTA (e.g., "Create your first workflow" or "Try Guided Example") |
| **`ConfirmationModal`** | High-impact action guard (Cancel Workflow, Revoke Agent, Retry Non-Idempotent Task) | Explicit consequence checklist, optional typed/checkbox acknowledgment for risky actions |
| **`JsonSchemaViewer`** | Read-only / form rendering of structured inputs, outputs & diffs | Syntax-highlighted collapsible tree, secret fields never rendered, safe text escaping (zero `innerHTML`) |
