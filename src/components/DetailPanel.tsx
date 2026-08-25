"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useTree } from "@/context/TreeContext";
import { AnswerRenderer } from "./AnswerRenderer";
import { QuestionForm } from "./QuestionForm";
import { GeneratingIndicator } from "./GeneratingIndicator";
import { statusMeta } from "@/lib/status";

function useElapsedSeconds(startedAt: string | null, active: boolean) {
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

function timeAgo(iso: string) {
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 5) return "just now";
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  return new Date(iso).toLocaleDateString();
}

const btnBase =
  "text-xs px-2.5 py-1 rounded-md border transition-colors";

export function DetailPanel() {
  const {
    nodes,
    selectedId,
    setSelectedId,
    setMobileView,
    childrenOf,
    createNode,
    stopNode,
    editNode,
    regenerateNode,
    deleteNode,
  } = useTree();
  const node = selectedId ? nodes[selectedId] : null;

  const [composerOpen, setComposerOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [selectionBubble, setSelectionBubble] = useState<{
    x: number;
    y: number;
    text: string;
  } | null>(null);
  const [floatingComposer, setFloatingComposer] = useState<{
    x: number;
    y: number;
    width: number;
    text: string;
    openAbove: boolean;
  } | null>(null);
  const answerRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const scrollSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const generating = node?.status === "generating";
  const elapsed = useElapsedSeconds(node?.startedAt ?? null, generating);

  // Each node remembers its own read position independently (device-local —
  // scroll offsets aren't meaningful across different screen sizes). Restore
  // it whenever we switch to viewing a node, before paint so there's no
  // flash of the wrong scroll position.
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el || !node?.id) return;
    const saved = localStorage.getItem(`qit:scroll:${node.id}`);
    el.scrollTop = saved ? Number(saved) : 0;
  }, [node?.id]);

  // Selecting a different node shouldn't leave a stale bubble/popover from
  // the previous one's answer pointing at a range that no longer applies.
  const [bubbleNodeId, setBubbleNodeId] = useState<string | null | undefined>(node?.id);
  if (bubbleNodeId !== node?.id) {
    setBubbleNodeId(node?.id);
    setSelectionBubble(null);
    setFloatingComposer(null);
  }

  // `selectionchange` (not `mouseup`) so this works for touch-drag text
  // selection on phones/tablets, not just a mouse drag — mouseup never
  // reliably fires for the native long-press-and-drag selection gesture.
  useEffect(() => {
    const handleSelectionChange = () => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed || !answerRef.current || !sel.anchorNode) {
        setSelectionBubble(null);
        return;
      }
      const text = sel.toString().trim();
      if (!text || !answerRef.current.contains(sel.anchorNode)) {
        setSelectionBubble(null);
        return;
      }
      const range = sel.getRangeAt(0);
      const rect = range.getBoundingClientRect();
      const containerRect = answerRef.current.getBoundingClientRect();
      setSelectionBubble({
        x: rect.left - containerRect.left + rect.width / 2,
        y: rect.top - containerRect.top,
        text,
      });
    };
    document.addEventListener("selectionchange", handleSelectionChange);
    return () => document.removeEventListener("selectionchange", handleSelectionChange);
  }, []);

  // Dismiss the inline "ask about this" popover on an outside click/tap or Escape.
  useEffect(() => {
    if (!floatingComposer) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setFloatingComposer(null);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFloatingComposer(null);
    };
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [floatingComposer]);

  if (!node) {
    return (
      <div className="flex-1 flex items-center justify-center text-sm text-[var(--text-faint)] px-6 text-center">
        Select a node to read it, or ask a new question.
      </div>
    );
  }

  const children = childrenOf(node.id);
  const hasAnswerYet = node.answer.trim().length > 0;

  const askAboutSelection = () => {
    if (!selectionBubble || !answerRef.current) return;
    const containerRect = answerRef.current.getBoundingClientRect();
    const width = Math.min(300, containerRect.width - 16);
    const half = width / 2;
    const x = Math.min(Math.max(selectionBubble.x, half + 8), containerRect.width - half - 8);
    // Open above the selection instead of below if there isn't roughly
    // enough room left in the viewport for the popover.
    const selectionTopInViewport = containerRect.top + selectionBubble.y;
    const openAbove = window.innerHeight - selectionTopInViewport < 300;

    setFloatingComposer({ x, y: selectionBubble.y, width, text: selectionBubble.text, openAbove });
    setSelectionBubble(null);
    window.getSelection()?.removeAllRanges();
  };

  const startEdit = async () => {
    if (generating) await stopNode(node.id);
    setEditing(true);
  };

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    if (scrollSaveTimerRef.current) clearTimeout(scrollSaveTimerRef.current);
    scrollSaveTimerRef.current = setTimeout(() => {
      localStorage.setItem(`qit:scroll:${node.id}`, String(el.scrollTop));
    }, 200);
  };

  return (
    <div className="flex-1 flex flex-col h-full min-w-0">
      <div
        className="border-b px-5 py-3 flex items-start justify-between gap-3"
        style={{ borderColor: "var(--border)" }}
      >
        <div className="min-w-0">
          <button
            onClick={() => setMobileView("tree")}
            className="md:hidden text-[10px] mb-1 px-2 py-1 -ml-2 rounded-md"
            style={{ color: "var(--text-dim)" }}
          >
            ← Tree
          </button>
          <div className="text-[10px] uppercase tracking-wide text-[var(--text-faint)] mb-0.5">
            Level {node.level} · {timeAgo(node.updatedAt)}
          </div>
          <div className="text-sm font-medium">{node.question}</div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
          {generating && (
            <button
              onClick={() => stopNode(node.id)}
              className={btnBase}
              style={{ borderColor: "var(--border)", color: "var(--text-dim)" }}
            >
              Stop
            </button>
          )}
          {!generating && (
            <button
              onClick={() => regenerateNode(node.id)}
              className={btnBase}
              style={{ borderColor: "var(--border)", color: "var(--text-dim)" }}
            >
              Regenerate
            </button>
          )}
          <button
            onClick={startEdit}
            className={btnBase}
            style={{ borderColor: "var(--border)", color: "var(--text-dim)" }}
          >
            Edit
          </button>
          <button
            onClick={() => {
              if (confirm("Delete this question and all of its follow-ups?")) {
                deleteNode(node.id);
              }
            }}
            className={btnBase}
            style={{ borderColor: "var(--border)", color: "var(--red)" }}
          >
            Delete
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-4" ref={scrollRef} onScroll={handleScroll}>
        {node.highlightedText && (
          <div
            className="text-xs mb-3 px-3 py-2 rounded-md border-l-2"
            style={{
              borderColor: "var(--accent)",
              background: "var(--bg-elevated)",
              color: "var(--text-dim)",
            }}
          >
            <span className="opacity-60">Follow-up about: </span>&ldquo;{node.highlightedText}&rdquo;
          </div>
        )}

        {editing && (
          <div className="mb-4">
            <QuestionForm
              initialQuestion={node.question}
              submitLabel="Save & regenerate"
              onCancel={() => setEditing(false)}
              onSubmit={async (q) => {
                await editNode(node.id, q);
                setEditing(false);
              }}
            />
          </div>
        )}

        {node.status === "error" && (
          <div
            className="mb-3 px-3 py-2 rounded-md border text-sm"
            style={{ borderColor: "var(--red)", color: "var(--red)", background: "#f26d6d14" }}
          >
            {node.errorMessage || "Something went wrong."}
          </div>
        )}

        {generating && !hasAnswerYet && <GeneratingIndicator startedAt={node.startedAt} />}

        {hasAnswerYet && (
          <div className="relative" ref={answerRef}>
            <AnswerRenderer text={node.answer} />
            {selectionBubble && (
              <button
                onClick={askAboutSelection}
                className="absolute z-10 -translate-x-1/2 -translate-y-full text-xs px-2.5 py-1 rounded-md shadow-lg whitespace-nowrap"
                style={{
                  left: selectionBubble.x,
                  top: selectionBubble.y - 8,
                  background: "var(--accent)",
                  color: "#0b0d12",
                }}
              >
                Ask about this
              </button>
            )}
            {floatingComposer && (
              <div
                ref={popoverRef}
                className={`absolute z-20 rounded-lg border shadow-xl p-3 ${
                  floatingComposer.openAbove ? "-translate-y-full" : ""
                }`}
                style={{
                  left: floatingComposer.x - floatingComposer.width / 2,
                  width: floatingComposer.width,
                  top: floatingComposer.openAbove
                    ? floatingComposer.y - 10
                    : floatingComposer.y + 10,
                  background: "var(--bg-card)",
                  borderColor: "var(--border)",
                }}
              >
                <QuestionForm
                  highlightedText={floatingComposer.text}
                  submitLabel="Ask"
                  onCancel={() => setFloatingComposer(null)}
                  onSubmit={async (q) => {
                    await createNode(node.id, q, floatingComposer.text);
                    setFloatingComposer(null);
                  }}
                />
              </div>
            )}
          </div>
        )}

        {generating && hasAnswerYet && (
          <div className="mt-3 flex items-center gap-2 text-xs text-[var(--text-faint)]">
            <span
              className="w-1.5 h-1.5 rounded-full generating-ring"
              style={{ background: "var(--accent)" }}
            />
            <span className="shimmer-text">Generating…</span>
            <span>{node.startedAt ? `${elapsed}s` : ""}</span>
          </div>
        )}

        {node.status === "stopped" && (
          <div className="mt-3 text-xs" style={{ color: "var(--amber)" }}>
            Generation stopped{hasAnswerYet ? " — showing the partial answer." : "."}
          </div>
        )}

        <div className="mt-5">
          {composerOpen ? (
            <QuestionForm
              submitLabel="Ask"
              onCancel={() => setComposerOpen(false)}
              onSubmit={async (q) => {
                await createNode(node.id, q, null);
                setComposerOpen(false);
              }}
            />
          ) : (
            <button
              onClick={() => setComposerOpen(true)}
              className="text-xs px-3 py-1.5 rounded-md border"
              style={{ borderColor: "var(--border)", color: "var(--text-dim)" }}
            >
              + Ask a follow-up
            </button>
          )}
        </div>

        {children.length > 0 && (
          <div className="mt-6">
            <div className="text-[10px] uppercase tracking-wide text-[var(--text-faint)] mb-2">
              Follow-ups ({children.length})
            </div>
            <div className="flex flex-col gap-1.5">
              {children.map((c) => {
                const meta = statusMeta(c.status);
                return (
                  <button
                    key={c.id}
                    onClick={() => setSelectedId(c.id)}
                    className="flex items-center justify-between gap-2 text-left text-xs px-3 py-2 rounded-md border transition-colors"
                    style={{ borderColor: "var(--border)", background: "var(--bg-elevated)" }}
                  >
                    <span className="truncate">{c.question}</span>
                    <span
                      className="flex items-center gap-1 shrink-0"
                      style={{ color: meta.color }}
                    >
                      <span
                        className={`inline-block w-1.5 h-1.5 rounded-full ${
                          c.status === "generating" ? "generating-ring" : ""
                        }`}
                        style={{ background: meta.color }}
                      />
                      {meta.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
