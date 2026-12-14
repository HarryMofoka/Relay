# Architecture — Relay Workflow Platform

## Overview

Relay is a multi-service TypeScript/Next.js 16 PWA, Supabase PostgreSQL 17, Rust Axum, and Solana Anchor workflow execution platform.

## Key Enhancements & Hardening

- **Gate 6 Approval Output Preservation:** Approving `requireHumanApproval` tasks merges `_approval` metadata alongside `tasks.last_output` rather than discarding upstream automated outputs.
- **Workspace Member RBAC (`/api/v1/workspaces/[workspaceId]/members`):** `OWNER`/`ADMIN` endpoints for inviting members, updating roles (blocking `OWNER` escalation), and revoking memberships.
- **Pull-Worker Lifecycle (`/api/v1/executor/tasks/[taskId]/heartbeat` & `submit`):** Fencing-token-checked (`INV-003`) lease renewal and result submission.
- **Integrations Vault:** Added `DELETE` handler with active-workflow guard and `revoke_integration_credentials` RPC cleanup.
- **Security, Resilience & SEO:** Sliding-window rate limiter (`src/lib/security/rate-limit.ts`), CSP headers in `next.config.ts`, `error.tsx`/`global-error.tsx`, `/terms`, `/privacy`, `robots.ts`, and `sitemap.ts`.
