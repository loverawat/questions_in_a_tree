"use client";

import { useState } from "react";

export function QuestionForm({
  initialQuestion = "",
  highlightedText,
  submitLabel = "Ask",
  autoFocus = true,
  onSubmit,
  onCancel,
}: {
  initialQuestion?: string;
  highlightedText?: string | null;
  submitLabel?: string;
  autoFocus?: boolean;
  onSubmit: (question: string) => Promise<void> | void;
  onCancel?: () => void;
}) {
  const [question, setQuestion] = useState(initialQuestion);
  const [submitting, setSubmitting] = useState(false);

  const submit = async () => {
    const trimmed = question.trim();
    if (!trimmed || submitting) return;
    setSubmitting(true);
    try {
      await onSubmit(trimmed);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col gap-2">
      {highlightedText && (
        <div
          className="text-xs px-3 py-2 rounded-md border-l-2"
          style={{
            borderColor: "var(--accent)",
            background: "var(--bg-elevated)",
            color: "var(--text-dim)",
          }}
        >
          <span className="opacity-60">Regarding: </span>&ldquo;{highlightedText}&rdquo;
        </div>
      )}
      <textarea
        autoFocus={autoFocus}
        value={question}
        onChange={(e) => setQuestion(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
            e.preventDefault();
            submit();
          }
        }}
        placeholder="Ask a question…"
        rows={3}
        className="w-full resize-none rounded-lg px-3 py-2 text-sm outline-none border"
        style={{ background: "var(--bg-elevated)", borderColor: "var(--border)", color: "var(--text)" }}
      />
      <div className="flex items-center justify-between">
        <span className="text-[10px] text-[var(--text-faint)]">⌘/Ctrl + Enter to submit</span>
        <div className="flex gap-2">
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="text-xs px-3 py-1.5 rounded-md border"
              style={{ borderColor: "var(--border)", color: "var(--text-dim)" }}
            >
              Cancel
            </button>
          )}
          <button
            type="button"
            onClick={submit}
            disabled={!question.trim() || submitting}
            className="text-xs px-3 py-1.5 rounded-md font-medium disabled:opacity-40"
            style={{ background: "var(--accent)", color: "#0b0d12" }}
          >
            {submitting ? "Sending…" : submitLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
