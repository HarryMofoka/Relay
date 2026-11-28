import { describe, expect, it } from "vitest";
import { formatLogEntry, redactSecrets } from "@/lib/logger";

describe("Structured Redacting Logger (INV-008)", () => {
  it("redacts sensitive keys recursively without losing safe metadata", () => {
    const input = {
      workflow_id: "wf_123",
      headers: {
        Authorization: "Bearer super-secret-jwt-value",
        Cookie: "sb-access-token=abc123",
        "x-correlation-id": "corr-1",
      },
      nested: {
        api_key: "sk-live-1234567890abcdef",
        encrypted_payload: "base64data",
        safe_status: "ACTIVE",
      },
    };

    const redacted = redactSecrets(input);
    expect(redacted.workflow_id).toBe("wf_123");
    expect(redacted.headers.Authorization).toBe("[REDACTED]");
    expect(redacted.headers.Cookie).toBe("[REDACTED]");
    expect(redacted.headers["x-correlation-id"]).toBe("corr-1");
    expect(redacted.nested.api_key).toBe("[REDACTED]");
    expect(redacted.nested.encrypted_payload).toBe("[REDACTED]");
    expect(redacted.nested.safe_status).toBe("ACTIVE");
  });

  it("scrubs raw Bearer tokens, API keys, and JWTs embedded inside free-text messages", () => {
    const entry = formatLogEntry("warn", "webhook.failed", {
      workspaceId: "ws_1",
      meta: {
        message:
          "Failed calling endpoint with Bearer mySecretToken999 and sk-proj_abcdef1234567890",
      },
    });

    expect(entry.meta?.message).not.toContain("mySecretToken999");
    expect(entry.meta?.message).not.toContain("sk-proj_abcdef1234567890");
    expect(entry.meta?.message).toContain("[REDACTED]");
    expect(entry.correlation_id).toBeTruthy();
  });
});
