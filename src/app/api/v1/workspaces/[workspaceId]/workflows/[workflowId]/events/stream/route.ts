import { getAuthenticatedSession } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/**
 * GET /api/v1/workspaces/[workspaceId]/workflows/[workflowId]/events/stream
 * Live Server-Sent Events (SSE) stream backed by `workflow_events.sequence_num`
 * supporting `Last-Event-ID` resume and clean disconnect cleanup.
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ workspaceId: string; workflowId: string }> }
) {
  const { workspaceId, workflowId } = await context.params;
  const { supabase, user, workspaces } = await getAuthenticatedSession();
  if (!user) return new Response("Unauthorized", { status: 401 });
  if (!workspaces.some((w) => w.workspace_id === workspaceId)) {
    return new Response("Not Found", { status: 404 });
  }

  const lastIdHeader = request.headers.get("last-event-id");
  let cursor = lastIdHeader ? Number.parseInt(lastIdHeader, 10) || 0 : 0;
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      let closed = false;

      const send = (chunk: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          closed = true;
        }
      };

      const pollEvents = async () => {
        if (closed) return;
        const { data } = await supabase
          .from("workflow_events")
          .select("event_id, sequence_num, task_id, event_type, actor_type, payload, occurred_at")
          .eq("workspace_id", workspaceId)
          .eq("workflow_id", workflowId)
          .gt("sequence_num", cursor)
          .order("sequence_num", { ascending: true })
          .limit(25);

        for (const ev of data ?? []) {
          cursor = Math.max(cursor, ev.sequence_num);
          send(`id: ${ev.sequence_num}\nevent: workflow_event\ndata: ${JSON.stringify(ev)}\n\n`);
        }
      };

      send(`event: connected\ndata: ${JSON.stringify({ workflow_id: workflowId, cursor })}\n\n`);
      await pollEvents();

      const interval = setInterval(() => {
        if (closed) {
          clearInterval(interval);
          return;
        }
        send(`: keepalive ${Date.now()}\n\n`);
        void pollEvents();
      }, 3000);

      request.signal.addEventListener("abort", () => {
        closed = true;
        clearInterval(interval);
        try {
          controller.close();
        } catch {
          // already closed
        }
      });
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
