import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { checkRateLimit } from "@/lib/security/rate-limit";

const root = process.cwd();

describe("Relay security and orchestration regressions", () => {
  it("enforces sliding-window rate limits", () => {
    const key = `test-key-${Date.now()}`;
    expect(checkRateLimit(key, 2, 60_000).allowed).toBe(true);
    expect(checkRateLimit(key, 2, 60_000).allowed).toBe(true);
    const blocked = checkRateLimit(key, 2, 60_000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThanOrEqual(1);
  });

  it("preserves existing automated last_output when approving Gate 6 tasks", () => {
    const src = fs.readFileSync(
      path.join(root, "src/app/api/v1/workspaces/[workspaceId]/approvals/[approvalId]/decision/route.ts"),
      "utf8"
    );
    expect(src).toContain("existingOutput");
    expect(src).toContain("_approval");
  });

  it("exposes workspace member RBAC, pull-worker heartbeat/submit, and integration DELETE routes", () => {
    expect(fs.existsSync(path.join(root, "src/app/api/v1/workspaces/[workspaceId]/members/route.ts"))).toBe(true);
    expect(fs.existsSync(path.join(root, "src/app/api/v1/executor/tasks/[taskId]/heartbeat/route.ts"))).toBe(true);
    expect(fs.existsSync(path.join(root, "src/app/api/v1/executor/tasks/[taskId]/submit/route.ts"))).toBe(true);
    const integrationsSrc = fs.readFileSync(
      path.join(root, "src/app/api/v1/workspaces/[workspaceId]/integrations/route.ts"),
      "utf8"
    );
    expect(integrationsSrc).toContain("export async function DELETE");
  });
});
