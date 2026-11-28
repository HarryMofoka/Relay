# RELAY — Website & Progressive Web App (PWA) Architecture

> **Document Status:** `PROPOSED` (PWA Implementation Design) | `CONFIRMED` (Browser Capability Reality Checks via Official Web/Apple/MDN Docs, Offline Honesty Rule) | `UNRESOLVED` (Frontend Framework Selection — see `DEC-006`)  
> **Last Updated:** 2026-11-28  
> **Owner:** Frontend & PWA Architecture  
> **Traceability:** Supports [`USER_FLOWS.md`](../product/USER_FLOWS.md) (Section 9), [`UX_REQUIREMENTS.md`](../design/UX_REQUIREMENTS.md), [`SECURITY_THREAT_MODEL.md`](../security/SECURITY_THREAT_MODEL.md), and [`TEST_CASES.md`](../engineering/TEST_CASES.md) (`TC-PWA-*`).

---

## 1. Platform Requirements & Honest Browser Compatibility (`CONFIRMED` Specs / `PROPOSED` Strategy)

RELAY is designed from day one as a **responsive website and Progressive Web App**, serving desktop browsers, mobile browsers, and installed PWAs via progressive enhancement.

**Critical Engineering Rule (`CONFIRMED`):** Do **not** assume identical PWA behavior across Chrome, Firefox, and Safari/iOS. Every offline, storage, installation, and push feature must degrade gracefully.

### Verified Cross-Browser PWA Capability Matrix (`CONFIRMED` per MDN & Apple WebKit Docs)

| Capability | Chrome / Edge (Desktop & Android) | Firefox (Desktop & Android) | Safari (iOS / iPadOS 16.4+ & macOS) | RELAY Design Adaptation |
| :--- | :--- | :--- | :--- | :--- |
| **Service Worker & Cache API** | Full support | Full support | Full support | Universal app-shell caching with conservative eviction tolerance. |
| **Install Prompt (`beforeinstallprompt`)** | Supported | Partial/Android only | **Not Supported** (Manual Share -> Add to Home Screen) | Provide optional unobtrusive Chromium install trigger + contextual iOS "Add to Home Screen" guide. |
| **Web Push Notifications** | Full support (browser or installed) | Full support | **Supported only when added to Home Screen** (`iOS 16.4+`); requires user gesture; **no silent push** (every push must display visible notification) | Request permission only via user gesture; educate iOS users; **never** make Web Push the sole channel for critical workflow alerts (`REQ-FUNC-024`). |
| **Background Sync API (`SyncManager`)** | Supported | **Not Supported** | **Not Supported** | **Do not rely on `SyncManager` for correctness.** Trigger draft reconciliation on `online` event, `visibilitychange`, and app startup across all browsers. |
| **IndexedDB Persistence** | Generous origin quota; `navigator.storage.persist()` supported | Generous quota | Supported, but stricter quotas (`QuotaExceededError`) and **aggressive eviction** for unpinned/inactive web apps | Store compact, non-sensitive summaries & local drafts only; catch `QuotaExceededError` cleanly; treat server DB as single source of truth. |

---

## 2. Responsive Experience Architecture (`PROPOSED`)

| Surface | Desktop Layout (`>= 1024px`) | Tablet (`768px–1023px`) | Mobile / Installed PWA (`< 768px`) |
| :--- | :--- | :--- | :--- |
| **Primary Navigation** | Left collapsible sidebar + top command/workspace bar | Rail sidebar + top header | Compact top header + fixed bottom tab bar (`Dashboard`, `Approvals`, `Workflows`, `Alerts`, `More`) with >= 44x44 px touch targets |
| **Dashboard** | Multi-column priority grid (Pending Approvals & Failed Workflows pinned top-left; Active Workflows & Health right) | 2-column stacked priority layout | Single-column priority stack: Immediate Attention -> Active Workflows -> Activity |
| **Workflow Graph Visualization** | Interactive pan/zoom DAG canvas with minimap + slide-over Task Inspector panel | DAG canvas with full-height overlay drawer | **Defaults to Simplified Execution List / Dependency Timeline** grouped by stage; optional button to open pan/zoom Graph View so large graphs stay usable on small screens |
| **Workflow Builder** | Split canvas + task config inspector | Tabbed Graph / Inspector | Step-by-step wizard (Objective -> Clarify -> Review Tasks -> Approve & Activate) |
| **Tables (Audit, Executors)** | Dense sortable data tables with sticky headers | Horizontal scroll or condensed columns | Structured card lists displaying key status, actor, timestamp, and expandable detail |
| **Forms, Dialogs & States** | Centered modals or side drawers; clear skeleton loaders, actionable empty states, non-technical error cards with correlation IDs | Adaptive drawers | Full-screen bottom sheets / native-feeling panels respecting `env(safe-area-inset-*)` |

---

## 3. PWA Installation & Manifest (`PROPOSED`)

### Web App Manifest (`manifest.webmanifest`)
- `name`: `"RELAY — Digital Workflow Execution"`
- `short_name`: `"RELAY"`
- `start_url`: `"/dashboard?source=pwa"`
- `scope`: `"/"`
- `display`: `"standalone"` (fallback `"minimal-ui"`)
- `orientation`: `"any"`
- `background_color` & `theme_color`: Aligned with approved tokens in [`DESIGN_SYSTEM.md`](../design/DESIGN_SYSTEM.md) (`UNRESOLVED` exact hex until design tokens approved).
- `icons`: Maskable and standard PNG icons (`192x192`, `512x512`) + Apple Touch Icon (`180x180`) in `<head>` + monochrome badge icon for notifications.
- **Installation UX Policy:** Never trigger intrusive full-screen install modals on first landing. Surface a subtle install option inside the app shell or user menu once the user is authenticated and engaged.

---

## 4. Service Worker Architecture (`PROPOSED`)

### Responsibilities & Caching Strategy
1. **Static Assets (Hashed JS/CSS/Fonts/Icons):** `CacheFirst` with immutable build hashes; old cache buckets purged during the `activate` lifecycle event.
2. **Application Shell / Navigation Routes:** `NetworkFirst` with bounded timeout fallback to cached app shell / offline page (`/offline`) so users get fresh HTML when online and instant boot when offline.
3. **API Responses — STRICT NO-INDISCRIMINATE-CACHE RULE (`CONFIRMED`):**
   - **Never** let the Service Worker blindly cache authenticated `/api/v1/*` HTTP responses in Cache Storage!
   - Sensitive endpoints (`/auth/*`, `/integrations/*`, `/approvals/*`, `/audit/*`, artifact downloads) **always** use `NetworkOnly` with `Cache-Control: no-store`.
   - Non-sensitive workflow summaries intended for offline viewing are stored **explicitly by application code in IndexedDB** under clear workspace namespaces with timestamps, making redaction, quota management, and logout purging deterministic.

### Safe Service Worker Lifecycle & Update Management
- On new deployment, the new Service Worker installs in the background and enters the `waiting` state—**do not call `skipWaiting()` blindly mid-session**, which can cause mismatched chunk hashes or lost form state.
- Application detects the waiting worker and renders a non-blocking banner: *"RELAY update available — Reload to apply"*.
- Upon user click, client sends `SKIP_WAITING`, waits for `controllerchange`, and cleanly reloads.
- If a critical security patch or breaking API mismatch occurs (`426 Upgrade Required` / client version header check), the UI prompts an immediate reload before further mutations.

---

## 5. Offline Behavior Boundary (`CONFIRMED` Policy / `PROPOSED` Design)

**Golden Rule (`CONFIRMED`):** Never silently present a locally queued or drafted action as a confirmed server-side operation (`REQ-PWA-004`).

### Explicitly Offline-Capable vs. Connectivity-Dependent Matrix

| Action | Offline Capable? | Implementation & UX Rule |
| :--- | :--- | :--- |
| Boot app shell & view navigation | **Yes** | Served from Service Worker static cache; persistent **Offline** badge visible in header. |
| View previously synced non-sensitive workflow summaries | **Yes (Read-Only)** | Read from workspace-scoped IndexedDB; display exact `"Last synced: HH:MM — Offline"` timestamp. |
| View previously opened non-sensitive task details & synced execution timeline | **Yes (Read-Only)** | Explicitly bounded (no secret fields, no uncached artifacts); stale warning shown. |
| Author or edit a local workflow objective/draft | **Yes (Local Unconfirmed)** | Saved to IndexedDB `local_drafts` with badge `"Saved on this device only — Not synced"`. |
| Create authoritative server workflow / Activate workflow | **No** | Disabled offline (except saving as local draft); requires live server validation & authorization. |
| Claim task / Submit execution result | **No** | Blocked offline; prevents stale leases and split-brain state. |
| Submit Human Approval (`APPROVE`/`REJECT`) | **No** | **Strictly requires online server verification** to prevent stale-context approvals and honor revocation/deadlines. |
| Trigger external integrations / Manage credentials | **No** | Requires online server-side KMS & integration proxy. |
| Sign or settle Solana transactions (`P1`) | **No** | Requires live RPC blockhash and authoritative server reconciliation. |

---

## 6. Offline Queues & Synchronization Protocol (`PROPOSED`)

Offline synchronization in RELAY is intentionally narrow (**local drafts and non-authoritative user notes/read-receipts only** — never authoritative approvals or execution mutations) to avoid impossible distributed conflicts:

1. **Queue Storage:** IndexedDB `sync_queue` stores `{ local_op_id, workspace_id, user_id, entity_type, payload, idempotency_key, base_version, created_at, retry_count }`.
2. **Sync Triggers:** Runs on `window.addEventListener('online')`, `document.addEventListener('visibilitychange')` (returning to foreground), and explicit user **"Sync Now"** click (works identically across Chrome, Firefox, and Safari/iOS).
3. **Authentication Check First:** Before draining the queue, client calls `GET /api/v1/auth/me`. If `401 Unauthorized` (session expired while offline), sync pauses immediately, preserves the local queue securely (or clears if user switches accounts), and prompts re-authentication.
4. **Duplicate Prevention:** Every queued creation/update sends its persisted `Idempotency-Key` so dropped responses on flaky mobile networks never create duplicate drafts.
5. **Conflict Detection & Reconciliation:**
   - **Server is always authoritative (`CONFIRMED`).**
   - Updates carry `expected_version`. If server returns `409 VERSION_CONFLICT` (e.g., a teammate modified the same draft online), client does **not** overwrite server data; it shows a side-by-side resolution prompt: *"Keep Server Version"*, *"Save My Changes as New Draft"*, or *"Overwrite Draft"*.
6. **Stale Data Handling:** Upon reconnect, client invalidates in-memory/IndexedDB workflow summaries and re-fetches fresh authoritative snapshots.

---

## 7. Web Push Notifications (`PROPOSED` — `P1-Post-MVP`)

- **Permission Timing:** Request `Notification.requestPermission()` **strictly** inside an explicit user click handler (never on page load).
- **Subscription Management:** Uses standard Web Push Protocol with VAPID keys. Client sends endpoint + public keys to `POST /api/v1/notifications/push-subscriptions`.
- **Expiry & Cleanup:** When push service returns HTTP `404` or `410 Gone`, Notification Worker marks subscription `EXPIRED` and stops retrying; client periodically verifies `registration.pushManager.getSubscription()` on app launch to re-sync rotated keys.
- **Zero Sensitive Data in Push Payloads (`CONFIRMED`):** Push notifications carry only generic actionable alerts (e.g., *"Approval needed on Workflow #A19 — Tap to review"*), **never** confidential task outputs, PII, secrets, or financial figures, because OS lock screens and push relay servers are untrusted display/transit surfaces.
- **Redundancy Guarantee:** Because users can deny push, use unsupported browsers, or leave Safari unpinned, Web Push is strictly an **additive convenience channel** alongside the persistent in-app Notification Inbox and Email alerts.

---

## 8. PWA Security Architecture (`PROPOSED`)

| Security Area | Required Control |
| :--- | :--- |
| **Transport (HTTPS)** | Service Workers require Secure Contexts (`HTTPS` + HSTS with `includeSubDomains`). |
| **Service Worker Scope** | Restrict SW script to root `/` hosted on first-party origin with strict `Content-Type: application/javascript`, `Cache-Control: no-cache`, and `Service-Worker-Allowed` hygiene. |
| **Token & Session Storage** | **Do not store long-lived session tokens or refresh tokens in `localStorage` or `IndexedDB`** (vulnerable to XSS exfiltration). Prefer server-validated `HttpOnly; Secure; SameSite=Lax` cookies (`DEC-008`) paired with CSRF protection (`SameSite` + synchronizer token / custom header check). |
| **Content Security Policy (CSP)** | Strict nonce/hash-based `script-src` (no `'unsafe-inline'`, no `'unsafe-eval'`), `object-src 'none'`, `frame-ancestors 'none'` (clickjacking defense), `worker-src 'self'`, `connect-src` restricted to first-party API & approved object-storage upload origin. |
| **IndexedDB & Shared-Device Hygiene** | Store only non-sensitive workflow summaries & active drafts; **purge all IndexedDB stores and Cache Storage user data immediately on Logout or Account Switch**, and offer a manual "Clear Local Device Data" button in settings. |
| **Dependency & Supply Chain Security** | Lockfiles pinned, automated SCA scanning (`npm audit` / Dependabot / OSV), Subresource Integrity (SRI) for any third-party assets (prefer self-hosting fonts/assets). |
