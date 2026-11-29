import { describe, expect, it, afterEach } from "vitest";
import { buildBackendUrl, getBackendBaseUrl, getBackendHealth } from "../client";

describe("Vercel Services internal backend binding client", () => {
  const originalBackendUrl = process.env.BACKEND_URL;

  afterEach(() => {
    if (originalBackendUrl === undefined) {
      delete process.env.BACKEND_URL;
    } else {
      process.env.BACKEND_URL = originalBackendUrl;
    }
  });

  it("returns null gracefully when BACKEND_URL is not injected (e.g. build time or standalone local dev)", async () => {
    delete process.env.BACKEND_URL;
    expect(getBackendBaseUrl()).toBeNull();
    expect(buildBackendUrl("api/v1/health")).toBeNull();
    expect(await getBackendHealth()).toEqual({ bound: false, reachable: false });
  });

  it("constructs internal service URLs cleanly using new URL(..., process.env.BACKEND_URL)", () => {
    process.env.BACKEND_URL = "https://backend.internal.vercel.app";
    expect(buildBackendUrl("api/v1/health")?.toString()).toBe(
      "https://backend.internal.vercel.app/api/v1/health"
    );
    expect(buildBackendUrl("/api/v1/executor/tasks/claim")?.toString()).toBe(
      "https://backend.internal.vercel.app/api/v1/executor/tasks/claim"
    );
  });

  it("preserves any base path prefix present on BACKEND_URL", () => {
    process.env.BACKEND_URL = "https://backend.internal.vercel.app/rust";
    expect(buildBackendUrl("api/v1/health")?.toString()).toBe(
      "https://backend.internal.vercel.app/rust/api/v1/health"
    );
  });
});
