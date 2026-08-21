"use client";

import { useState } from "react";
import { useTree, type FlowSummary } from "@/context/TreeContext";
import { NewFlowForm } from "./NewFlowForm";

function timeAgo(iso: string) {
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 5) return "just now";
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.round(h / 24);
  if (d < 7) return `${d}d ago`;
  return new Date(iso).toLocaleDateString();
}

function flowStatusMeta(flow: FlowSummary) {
  if (flow.hasActive) return { label: "Active", color: "var(--accent)", pulse: true };
  if (flow.hasError) return { label: "Needs attention", color: "var(--red)", pulse: false };
  if (flow.status === "stopped") return { label: "Stopped", color: "var(--amber)", pulse: false };
  return { label: "Done", color: "var(--green)", pulse: false };
}

function FlowCard({
  flow,
  onOpen,
  onDelete,
  onRename,
}: {
  flow: FlowSummary;
  onOpen: () => void;
  onDelete: () => void;
  onRename: (name: string) => void;
}) {
  const [renaming, setRenaming] = useState(false);
  const [value, setValue] = useState(flow.name);
  const meta = flowStatusMeta(flow);

  const commitRename = () => {
    const trimmed = value.trim();
    setRenaming(false);
    if (trimmed && trimmed !== flow.name) onRename(trimmed);
    else setValue(flow.name);
  };

  return (
    <div
      className="rounded-xl border px-4 py-3.5 transition-colors"
      style={{ background: "var(--bg-card)", borderColor: "var(--border)" }}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          {renaming ? (
            <input
              autoFocus
              value={value}
              onChange={(e) => setValue(e.target.value)}
              onBlur={commitRename}
              onKeyDown={(e) => {
                if (e.key === "Enter") commitRename();
                if (e.key === "Escape") {
                  setValue(flow.name);
                  setRenaming(false);
                }
              }}
              className="w-full rounded-md px-2 py-1 text-sm outline-none border"
              style={{ background: "var(--bg-elevated)", borderColor: "var(--accent)", color: "var(--text)" }}
            />
          ) : (
            <button
              onClick={onOpen}
              className="text-sm font-medium text-left truncate block hover:underline"
              style={{ color: "var(--text)" }}
            >
              {flow.name}
            </button>
          )}
          {flow.name !== flow.question && (
            <div className="text-xs text-[var(--text-faint)] truncate mt-0.5">{flow.question}</div>
          )}
        </div>
        <span className="flex items-center gap-1 text-[10px] shrink-0 mt-0.5" style={{ color: meta.color }}>
          <span
            className={`inline-block w-1.5 h-1.5 rounded-full ${meta.pulse ? "generating-ring" : ""}`}
            style={{ background: meta.color }}
          />
          {meta.label}
        </span>
      </div>

      <div className="flex items-center justify-between mt-3">
        <span className="text-[10px] text-[var(--text-faint)]">
          {flow.nodeCount} node{flow.nodeCount === 1 ? "" : "s"} · updated {timeAgo(flow.updatedAt)}
        </span>
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setRenaming(true)}
            className="text-[11px] px-2 py-1 rounded-md border"
            style={{ borderColor: "var(--border)", color: "var(--text-dim)" }}
          >
            Rename
          </button>
          <button
            onClick={onDelete}
            className="text-[11px] px-2 py-1 rounded-md border"
            style={{ borderColor: "var(--border)", color: "var(--red)" }}
          >
            Delete
          </button>
          <button
            onClick={onOpen}
            className="text-[11px] px-2.5 py-1 rounded-md font-medium"
            style={{ background: "var(--accent)", color: "#0b0d12" }}
          >
            Open
          </button>
        </div>
      </div>
    </div>
  );
}

export function FlowListView() {
  const { flows, createNode, openFlow, deleteNode, renameFlow } = useTree();

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="max-w-2xl mx-auto px-6 py-10">
        <h1 className="text-lg font-medium mb-1">Questions in a Tree</h1>
        <p className="text-sm text-[var(--text-faint)] mb-5">
          Every question you ask starts its own tree flow, saved on disk. Open one to keep
          reading or branching, or start a new one below — flows keep generating in the
          background no matter which one you have open.
        </p>

        <div
          className="rounded-xl border px-4 py-3.5 mb-8"
          style={{ background: "var(--bg-card)", borderColor: "var(--border)" }}
        >
          <NewFlowForm
            onSubmit={async (name, question) => {
              await createNode(null, question, null, name || null);
            }}
          />
        </div>

        {flows.length > 0 && (
          <>
            <div className="text-[10px] uppercase tracking-wide text-[var(--text-faint)] mb-2">
              Saved tree flows ({flows.length})
            </div>
            <div className="flex flex-col gap-2.5">
              {flows.map((flow) => (
                <FlowCard
                  key={flow.id}
                  flow={flow}
                  onOpen={() => openFlow(flow.id)}
                  onDelete={() => {
                    if (confirm(`Delete "${flow.name}" and all of its follow-ups?`)) {
                      deleteNode(flow.id);
                    }
                  }}
                  onRename={(name) => renameFlow(flow.id, name)}
                />
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
