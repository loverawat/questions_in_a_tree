"use client";

import { useEffect, useRef, useState } from "react";
import { useTree } from "@/context/TreeContext";
import { TreeCanvas } from "./TreeCanvas";
import { DetailPanel } from "./DetailPanel";

// Desktop-only (md+) split between the tree canvas and the detail panel.
// Mobile keeps its own separate tree/detail toggle (TreeContext.mobileView)
// entirely untouched — none of this ever renders below md.
const MIN_DETAIL_WIDTH = 320;
const MIN_CANVAS_WIDTH = 240;
const DEFAULT_DETAIL_WIDTH = 520;
const WIDTH_STORAGE_KEY = "qit:detailWidth";
const COLLAPSED_STORAGE_KEY = "qit:canvasCollapsed";

export function FlowView() {
  const { flows, activeFlowId, closeFlow, renameFlow, mobileView } = useTree();
  const flow = flows.find((f) => f.id === activeFlowId);
  const [renaming, setRenaming] = useState(false);
  const [value, setValue] = useState("");

  const [detailWidth, setDetailWidth] = useState(DEFAULT_DETAIL_WIDTH);
  const [collapsed, setCollapsed] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);

  // Restore the per-device preference once on mount. Can't use a lazy
  // useState initializer instead: localStorage isn't available during SSR,
  // so reading it there would make the client's first render mismatch what
  // the server produced. Reading post-mount in an effect is the correct
  // fix, not a rule violation, despite what the linter assumes here.
  useEffect(() => {
    const savedWidth = localStorage.getItem(WIDTH_STORAGE_KEY);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (savedWidth) setDetailWidth(Number(savedWidth));
    setCollapsed(localStorage.getItem(COLLAPSED_STORAGE_KEY) === "1");
  }, []);

  useEffect(() => {
    const onMouseMove = (e: MouseEvent) => {
      if (!draggingRef.current || !containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const raw = rect.right - e.clientX;
      const max = Math.max(MIN_DETAIL_WIDTH, rect.width - MIN_CANVAS_WIDTH);
      const next = Math.min(Math.max(raw, MIN_DETAIL_WIDTH), max);
      setDetailWidth(next);
      setCollapsed(false);
    };
    const onMouseUp = () => {
      if (!draggingRef.current) return;
      draggingRef.current = false;
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      localStorage.setItem(WIDTH_STORAGE_KEY, String(detailWidth));
      localStorage.setItem(COLLAPSED_STORAGE_KEY, "0");
    };
    document.addEventListener("mousemove", onMouseMove);
    document.addEventListener("mouseup", onMouseUp);
    return () => {
      document.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("mouseup", onMouseUp);
    };
  }, [detailWidth]);

  const startDrag = (e: React.MouseEvent) => {
    e.preventDefault();
    draggingRef.current = true;
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
  };

  const toggleCollapse = () => {
    const next = !collapsed;
    setCollapsed(next);
    localStorage.setItem(COLLAPSED_STORAGE_KEY, next ? "1" : "0");
  };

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
      <div ref={containerRef} className="flex flex-1 min-h-0 overflow-hidden">
        <div className={`${mobileView === "tree" ? "flex" : "hidden"} md:flex flex-1 min-w-0 h-full overflow-hidden`}>
          {/* Remount on becoming visible: fitView measures the container at
              mount time, which is wrong if it was mounted while hidden
              (display:none) on a narrow screen. */}
          <TreeCanvas key={mobileView} />
        </div>

        {/* Drag to resize, double-click to snap the canvas closed for a
            max-width reading view (and again to restore it). Desktop only —
            contributes no width at all below md, mobile's tree/detail
            toggle is unaffected. */}
        <div
          onMouseDown={startDrag}
          onDoubleClick={toggleCollapse}
          className="hidden md:flex w-1.5 shrink-0 cursor-col-resize items-center justify-center transition-colors hover:bg-[var(--accent-soft)]"
          style={{ borderLeft: "1px solid var(--border)" }}
          title="Drag to resize · double-click to toggle the tree"
        />

        <div
          className={`${mobileView === "detail" ? "flex" : "hidden"} md:flex flex-col w-full md:!w-[var(--detail-w)] md:shrink-0 h-full`}
          style={{ "--detail-w": collapsed ? "100%" : `${detailWidth}px` } as React.CSSProperties}
        >
          <DetailPanel />
        </div>
      </div>
    </div>
  );
}
