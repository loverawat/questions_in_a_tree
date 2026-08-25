"use client";

import { useEffect, useRef, useState } from "react";
import { useTree } from "@/context/TreeContext";
import { AnswerRenderer } from "./AnswerRenderer";
import { QuestionForm } from "./QuestionForm";
import { GeneratingIndicator } from "./GeneratingIndicator";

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
  const [composerHighlight, setComposerHighlight] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [selectionBubble, setSelectionBubble] = useState<{
    x: number;
    y: number;
    text: string;
  } | null>(null);
  const answerRef = useRef<HTMLDivElement>(null);
  const generating = node?.status === "generating";
  const elapsed = useElapsedSeconds(node?.startedAt ?? null, generating);

  // Selecting a different node shouldn't leave a stale bubble from the
  // previous one's answer pointing at a range that no longer applies.
  const [bubbleNodeId, setBubbleNodeId] = useState<string | null | undefined>(node?.id);
  if (bubbleNodeId !== node?.id) {
    setBubbleNodeId(node?.id);
    setSelectionBubble(null);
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
    if (!selectionBubble) return;
    setComposerHighlight(selectionBubble.text);
    setComposerOpen(true);
    setSelectionBubble(null);
    window.getSelection()?.removeAllRanges();
  };

  const startEdit = async () => {
    if (generating) await stopNode(node.id);
    setEditing(true);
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

      <div className="flex-1 overflow-y-auto px-5 py-4">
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
              highlightedText={composerHighlight}
              submitLabel="Ask"
              onCancel={() => {
                setComposerOpen(false);
                setComposerHighlight(null);
              }}
              onSubmit={async (q) => {
                await createNode(node.id, q, composerHighlight);
                setComposerOpen(false);
                setComposerHighlight(null);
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
              {children.map((c) => (
                <button
                  key={c.id}
                  onClick={() => setSelectedId(c.id)}
                  className="text-left text-xs px-3 py-2 rounded-md border truncate transition-colors"
                  style={{ borderColor: "var(--border)", background: "var(--bg-elevated)" }}
                >
                  {c.question}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
