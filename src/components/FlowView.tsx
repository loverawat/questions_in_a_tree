"use client";

import { useState } from "react";
import { useTree } from "@/context/TreeContext";
import { TreeCanvas } from "./TreeCanvas";
import { DetailPanel } from "./DetailPanel";

export function FlowView() {
  const { flows, activeFlowId, closeFlow, renameFlow } = useTree();
  const flow = flows.find((f) => f.id === activeFlowId);
  const [renaming, setRenaming] = useState(false);
  const [value, setValue] = useState("");

  if (!flow) return null;

  const startRename = () => {
    setValue(flow.name);
    setRenaming(true);
  };

  const commitRename = () => {
    const trimmed = value.trim();
    setRenaming(false);
    if (trimmed && trimmed !== flow.name) renameFlow(flow.id, trimmed);
  };

  return (
    <div className="flex flex-col h-full">
      <header
        className="flex items-center gap-3 px-5 py-3 border-b shrink-0"
        style={{ borderColor: "var(--border)" }}
      >
        <button
          onClick={closeFlow}
          className="text-xs px-2.5 py-1 rounded-md border shrink-0"
          style={{ borderColor: "var(--border)", color: "var(--text-dim)" }}
        >
          ← All flows
        </button>
        {renaming ? (
          <input
            autoFocus
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onBlur={commitRename}
            onKeyDown={(e) => {
              if (e.key === "Enter") commitRename();
              if (e.key === "Escape") setRenaming(false);
            }}
            className="text-sm font-medium rounded-md px-2 py-1 outline-none border min-w-0 flex-1 max-w-sm"
            style={{ background: "var(--bg-elevated)", borderColor: "var(--accent)", color: "var(--text)" }}
          />
        ) : (
          <button
            onClick={startRename}
            className="text-sm font-medium truncate hover:underline min-w-0"
            title="Rename this tree flow"
          >
            {flow.name}
          </button>
        )}
      </header>
      <div className="flex flex-1 min-h-0">
        <TreeCanvas />
        <div
          className="w-[440px] shrink-0 border-l flex flex-col"
          style={{ borderColor: "var(--border)" }}
        >
          <DetailPanel />
        </div>
      </div>
    </div>
  );
}
