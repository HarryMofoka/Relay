import { NextResponse } from "next/server";
import { createCorrelationId } from "@/lib/logger";

export function apiJson<T>(data: T, status = 200, correlationId?: string) {
  const cid = correlationId ?? createCorrelationId();
  return NextResponse.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store, private, max-age=0",
      "X-Correlation-ID": cid,
    },
  });
}

export function apiError(
  status: number,
  code: string,
  message: string,
  options?: { details?: Record<string, unknown>; retryable?: boolean; correlationId?: string }
) {
  const cid = options?.correlationId ?? createCorrelationId();
  return NextResponse.json(
    {
      error: {
        code,
        message,
        ...(options?.details ? { details: options.details } : {}),
        correlation_id: cid,
        retryable: options?.retryable ?? status >= 500,
      },
    },
    {
      status,
      headers: {
        "Cache-Control": "no-store, private, max-age=0",
        "X-Correlation-ID": cid,
      },
    }
  );
}
