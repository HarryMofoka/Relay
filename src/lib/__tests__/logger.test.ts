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
        signing_key: "ed25519-priv-xyz",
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
    expect(redacted.nested.signing_key).toBe("[REDACTED]");
    expect(redacted.nested.encrypted_payload).toBe("[REDACTED]");
    expect(redacted.nested.safe_status).toBe("ACTIVE");
  });

  it("scrubs Bearer, Basic, OpenAI, Gemini API keys, and Postgres DSNs in free-text & event", () => {
    const entry = formatLogEntry("warn", "webhook.failed?key=AIzaSyTestFakeKey1234567890abc", {
      workspaceId: "ws_1",
      meta: {
        message:
          "Failed with Bearer mySecretToken999, sk-proj_abcdef1234567890, and postgresql://postgres:superpass@db.example.com:5432/postgres",
      },
    });

    expect(entry.event).not.toContain("AIzaSyTestFakeKey1234567890abc");
    expect(entry.meta?.message).not.toContain("mySecretToken999");
    expect(entry.meta?.message).not.toContain("sk-proj_abcdef1234567890");
    expect(entry.meta?.message).not.toContain("superpass");
    expect(entry.meta?.message).toContain("[REDACTED]");
    expect(entry.correlation_id).toBeTruthy();
  });

  it("fails closed past max recursion depth and safely handles circular references and Error objects", () => {
    // Deeply nested secret beyond depth 8 must NOT be returned raw
    let deep: Record<string, unknown> = { secret: "top_secret_leaf" };
    for (let i = 0; i < 12; i++) {
      deep = { child: deep };
    }
    const serializedDeep = JSON.stringify(redactSecrets(deep));
    expect(serializedDeep).not.toContain("top_secret_leaf");
    expect(serializedDeep).toContain("[MAX_DEPTH_REDACTED]");

    // Circular object must not throw in JSON.stringify
    const circular: Record<string, unknown> = { ok: true, err: new Error("Bearer leakToken123") };
    circular.self = circular;
    const redactedCircular = redactSecrets(circular);
    const json = JSON.stringify(redactedCircular);
    expect(json).toContain("[CIRCULAR]");
    expect(json).not.toContain("leakToken123");
  });
});
