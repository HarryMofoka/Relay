/**
 * Extracts `{ code, message }` cleanly from RELAY's standardized `/api/v1` error envelope
 * (`{ error: { code, message, ... } }`) with backward-compatible fallback for flat shapes.
 */
export function extractApiError(
  payload: unknown,
  fallbackMessage: string
): { code: string | null; message: string } {
  if (!payload || typeof payload !== "object") {
    return { code: null, message: fallbackMessage };
  }
  const obj = payload as {
    code?: unknown;
    message?: unknown;
    error?: { code?: unknown; message?: unknown } | string;
  };

  if (obj.error && typeof obj.error === "object") {
    const code = typeof obj.error.code === "string" ? obj.error.code : null;
    const message =
      typeof obj.error.message === "string" && obj.error.message.trim().length > 0
        ? obj.error.message
        : fallbackMessage;
    return { code, message };
  }

  const code = typeof obj.code === "string" ? obj.code : null;
  const message =
    typeof obj.message === "string" && obj.message.trim().length > 0
      ? obj.message
      : typeof obj.error === "string" && obj.error.trim().length > 0
      ? obj.error
      : fallbackMessage;
  return { code, message };
}
