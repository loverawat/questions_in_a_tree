import type { NodeStatus } from "@/types";

export function statusMeta(status: NodeStatus) {
  switch (status) {
    case "pending":
      return { label: "Queued", color: "var(--text-faint)" };
    case "generating":
      return { label: "Generating", color: "var(--accent)" };
    case "done":
      return { label: "Done", color: "var(--green)" };
    case "error":
      return { label: "Error", color: "var(--red)" };
    case "stopped":
      return { label: "Stopped", color: "var(--amber)" };
  }
}
