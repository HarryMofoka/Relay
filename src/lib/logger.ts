import crypto from "crypto";

export type LogLevel = "debug" | "info" | "warn" | "error";

export interface LogEntry {
  timestamp: string;
  level: LogLevel;
  event: string;
  correlation_id: string;
  workspace_id?: string;
  actor_id?: string;
  meta?: Record<string, unknown>;
}

const SENSITIVE_KEY_PATTERN =
  /(password|passwd|secret|token|authorization|cookie|api[_-]?key|private[_-]?key|credential|encrypted_payload|service_role|jwt|bearer|refresh)/i;

const SENSITIVE_VALUE_PATTERNS: RegExp[] = [
  /Bearer\s+[A-Za-z0-9._~+/=-]+/gi,
  /\bsk-[A-Za-z0-9_-]{12,}\b/g,
  /\bsb_secret_[A-Za-z0-9_-]{8,}\b/g,
  /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{6,}\b/g,
];

function redactString(value: string): string {
  let out = value;
  for (const pattern of SENSITIVE_VALUE_PATTERNS) {
    out = out.replace(pattern, "[REDACTED]");
  }
  return out;
}

/**
 * Recursively redacts any secret keys, JWTs, Bearer headers, or API keys
 * before structured logs are emitted (enforces INV-008 & OBSERVABILITY_AND_OPERATIONS.md).
 */
export function redactSecrets<T>(input: T, depth = 0): T {
  if (depth > 8 || input === null || input === undefined) {
    return input;
  }

  if (typeof input === "string") {
    return redactString(input) as unknown as T;
  }

  if (Array.isArray(input)) {
    return input.map((item) => redactSecrets(item, depth + 1)) as unknown as T;
  }

  if (typeof input === "object") {
    const result: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(input as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        result[key] = "[REDACTED]";
      } else {
        result[key] = redactSecrets(val, depth + 1);
      }
    }
    return result as T;
  }

  return input;
}

export function createCorrelationId(): string {
  return crypto.randomUUID();
}

export function formatLogEntry(
  level: LogLevel,
  event: string,
  options?: {
    correlationId?: string;
    workspaceId?: string;
    actorId?: string;
    meta?: Record<string, unknown>;
  }
): LogEntry {
  return {
    timestamp: new Date().toISOString(),
    level,
    event,
    correlation_id: options?.correlationId ?? createCorrelationId(),
    ...(options?.workspaceId ? { workspace_id: options.workspaceId } : {}),
    ...(options?.actorId ? { actor_id: options.actorId } : {}),
    ...(options?.meta ? { meta: redactSecrets(options.meta) } : {}),
  };
}

export const logger = {
  debug(event: string, options?: Parameters<typeof formatLogEntry>[2]) {
    if (process.env.NODE_ENV === "production") return;
    console.debug(JSON.stringify(formatLogEntry("debug", event, options)));
  },
  info(event: string, options?: Parameters<typeof formatLogEntry>[2]) {
    console.info(JSON.stringify(formatLogEntry("info", event, options)));
  },
  warn(event: string, options?: Parameters<typeof formatLogEntry>[2]) {
    console.warn(JSON.stringify(formatLogEntry("warn", event, options)));
  },
  error(event: string, options?: Parameters<typeof formatLogEntry>[2]) {
    console.error(JSON.stringify(formatLogEntry("error", event, options)));
  },
};
