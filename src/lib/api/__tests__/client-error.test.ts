import { describe, expect, it } from "vitest";
import { extractApiError } from "@/lib/api/client-error";

describe("extractApiError client envelope parser", () => {
  it("extracts code and message from RELAY nested { error: { code, message } } envelope", () => {
    expect(
      extractApiError(
        {
          error: {
            code: "ACTIVE_WORKFLOWS_DEPENDENT",
            message: "2 active workflows depend on this integration.",
            correlation_id: "abc",
          },
        },
        "Fallback"
      )
    ).toEqual({
      code: "ACTIVE_WORKFLOWS_DEPENDENT",
      message: "2 active workflows depend on this integration.",
    });
  });

  it("supports flat { code, message } and string { error } payloads with safe fallback", () => {
    expect(
      extractApiError({ code: "RATE_LIMITED", message: "Slow down." }, "Fallback")
    ).toEqual({
      code: "RATE_LIMITED",
      message: "Slow down.",
    });
    expect(extractApiError({ error: "Direct error string" }, "Fallback")).toEqual({
      code: null,
      message: "Direct error string",
    });
    expect(extractApiError({ error: { code: "EMPTY_MSG", message: "   " } }, "Fallback")).toEqual({
      code: "EMPTY_MSG",
      message: "Fallback",
    });
    expect(extractApiError(null, "Network failure")).toEqual({
      code: null,
      message: "Network failure",
    });
  });
});
