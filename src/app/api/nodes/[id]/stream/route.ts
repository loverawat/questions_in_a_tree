import { NextRequest } from "next/server";
import { getNode } from "@/lib/db";
import { subscribe } from "@/lib/claude-runner";
import type { StreamEvent } from "@/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function sseLine(event: StreamEvent): string {
  return `data: ${JSON.stringify(event)}\n\n`;
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const initial = getNode(id);
  if (!initial) {
    return new Response("not found", { status: 404 });
  }

  const encoder = new TextEncoder();
  let unsubscribe: (() => void) | null = null;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (event: StreamEvent) => {
        try {
          controller.enqueue(encoder.encode(sseLine(event)));
        } catch {
          // controller already closed
        }
      };

      send({ type: "status", node: initial });

      const isTerminal = (status: string) =>
        status === "done" || status === "error" || status === "stopped";

      if (isTerminal(initial.status)) {
        controller.close();
        return;
      }

      unsubscribe = subscribe(id, (event) => {
        send(event);
        if (event.type === "status" && isTerminal(event.node.status)) {
          controller.close();
        }
      });

      req.signal.addEventListener("abort", () => {
        unsubscribe?.();
        try {
          controller.close();
        } catch {
          // already closed
        }
      });
    },
    cancel() {
      unsubscribe?.();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
