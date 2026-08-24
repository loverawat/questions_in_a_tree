"use client";

import { memo, useEffect, useState } from "react";
import { Handle, Position } from "@xyflow/react";
import type { TreeNode } from "@/types";
import { useTree } from "@/context/TreeContext";

function statusMeta(status: TreeNode["status"]) {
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

function useElapsed(startedAt: string | null, active: boolean) {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    if (!active || !startedAt) return;
    const start = new Date(startedAt).getTime();
    const tick = () => setElapsed(Math.max(0, Math.round((Date.now() - start) / 1000)));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [active, startedAt]);
  return elapsed;
}

function NodeCardImpl({ id, data }: { id: string; data: { node: TreeNode } }) {
  const { node } = data;
  const { selectedId, setSelectedId, setMobileView } = useTree();
  const meta = statusMeta(node.status);
  const generating = node.status === "generating";
  const elapsed = useElapsed(node.startedAt, generating);
  const selected = selectedId === id;

  const preview =
    generating && node.answer ? node.answer.slice(-90).replace(/\s+/g, " ") : null;

  return (
    <div
      onClick={() => {
        setSelectedId(id);
        setMobileView("detail");
      }}
      className={`w-[240px] rounded-xl border px-3.5 py-3 cursor-pointer transition-colors ${
        generating ? "generating-ring" : ""
      }`}
      style={{
        background: "var(--bg-card)",
        borderColor: selected ? "var(--accent)" : "var(--border)",
      }}
    >
      {node.parentId && (
        <Handle type="target" position={Position.Top} style={{ background: "var(--border)" }} />
      )}
      <div className="flex items-center justify-between mb-1.5">
        <span className="text-[10px] uppercase tracking-wide text-[var(--text-faint)]">
          Level {node.level}
        </span>
        <span className="flex items-center gap-1 text-[10px]" style={{ color: meta.color }}>
          <span
            className="inline-block w-1.5 h-1.5 rounded-full"
            style={{ background: meta.color }}
          />
          {meta.label}
          {generating && ` · ${elapsed}s`}
        </span>
      </div>
      <div className="text-[13px] leading-snug line-clamp-3" style={{ color: "var(--text)" }}>
        {node.question}
      </div>
      {preview && (
        <div className="mt-1.5 text-[11px] line-clamp-2 shimmer-text">{preview}</div>
      )}
      <Handle
        type="source"
        position={Position.Bottom}
        style={{ background: "var(--border)" }}
      />
    </div>
  );
}

export const NodeCard = memo(NodeCardImpl);
