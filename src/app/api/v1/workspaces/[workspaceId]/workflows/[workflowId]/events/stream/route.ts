import { getAuthenticatedSession } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * GET /api/v1/workspaces/[workspaceId]/workflows/[workflowId]/events/stream
 * Live Server-Sent Events (SSE) stream backed by `workflow_events.sequence_num`.
 * - Verifies workflow existence before opening the stream.
 * - Starts from the latest sequence_num on fresh connections (prevents initial replay storms),
 *   while honoring `Last-Event-ID` on reconnects so zero live events are dropped.
 * - Uses an in-flight guard and stream `cancel()` cleanup to prevent overlapping polls or leaks.
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ workspaceId: string; workflowId: string }> }
) {
  const { workspaceId, workflowId } = await context.params;
  if (!UUID_REGEX.test(workspaceId) || !UUID_REGEX.test(workflowId)) {
    return new Response("Not Found", { status: 404 });
  }

  const { supabase, user, workspaces } = await getAuthenticatedSession();
  if (!user) return new Response("Unauthorized", { status: 401 });
  if (!workspaces.some((w) => w.workspace_id === workspaceId)) {
    return new Response("Not Found", { status: 404 });
  }

  // Confirm workflow exists inside this tenant before holding an SSE stream open
  const { data: wf } = await supabase
    .from("workflows")
    .select("workflow_id")
    .eq("workspace_id", workspaceId)
    .eq("workflow_id", workflowId)
    .maybeSingle();
  if (!wf) return new Response("Not Found", { status: 404 });

  const lastIdHeader = request.headers.get("last-event-id");
  let cursor = 0;

  if (lastIdHeader && /^\d+$/.test(lastIdHeader.trim())) {
    cursor = Number.parseInt(lastIdHeader.trim(), 10);
  } else {
    // Fresh connection: start from the current head sequence so initial open does not
    // replay 25 historical rows and trigger an HTTP reload storm in the browser.
    const { data: latest } = await supabase
      .from("workflow_events")
      .select("sequence_num")
      .eq("workspace_id", workspaceId)
      .eq("workflow_id", workflowId)
      .order("sequence_num", { ascending: false })
      .limit(1)
      .maybeSingle();
    cursor = latest?.sequence_num ?? 0;
  }

  const encoder = new TextEncoder();
  let interval: ReturnType<typeof setInterval> | null = null;
  let closed = false;

  const cleanup = () => {
    closed = true;
    if (interval) {
      clearInterval(interval);
      interval = null;
    }
  };

  const stream = new ReadableStream({
    async start(controller) {
      let inFlight = false;

      const send = (chunk: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          cleanup();
        }
      };

      const pollEvents = async () => {
        if (closed || inFlight) return;
        inFlight = true;
        try {
          const { data, error } = await supabase
            .from("workflow_events")
            .select("event_id, sequence_num, task_id, event_type, actor_type, payload, occurred_at")
            .eq("workspace_id", workspaceId)
            .eq("workflow_id", workflowId)
            .gt("sequence_num", cursor)
            .order("sequence_num", { ascending: true })
            .limit(50);

          if (error) {
            // Stop cleanly if membership was revoked or session expired
            cleanup();
            try {
              controller.close();
            } catch {
              // ignore
            }
            return;
          }

          for (const ev of data ?? []) {
            cursor = Math.max(cursor, ev.sequence_num);
            send(`id: ${ev.sequence_num}\nevent: workflow_event\ndata: ${JSON.stringify(ev)}\n\n`);
          }
        } catch {
          // Swallow transient poll error without crashing the runtime
        } finally {
          inFlight = false;
        }
      };

      send(`event: connected\ndata: ${JSON.stringify({ workflow_id: workflowId, cursor })}\n\n`);

      interval = setInterval(() => {
        if (closed) {
          cleanup();
          return;
        }
        send(`: keepalive ${Date.now()}\n\n`);
        void pollEvents();
      }, 3000);

      request.signal.addEventListener("abort", () => {
        cleanup();
        try {
          controller.close();
        } catch {
          // already closed
        }
      });
    },
    cancel() {
      cleanup();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
