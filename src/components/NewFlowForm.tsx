"use client";

import { useState } from "react";

export function NewFlowForm({
  onSubmit,
  onCancel,
  autoFocus = true,
}: {
  onSubmit: (name: string, question: string) => Promise<void> | void;
  onCancel?: () => void;
  autoFocus?: boolean;
}) {
  const [name, setName] = useState("");
  const [question, setQuestion] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const submit = async () => {
    const q = question.trim();
    if (!q || submitting) return;
    setSubmitting(true);
    try {
      await onSubmit(name.trim(), q);
      setName("");
      setQuestion("");
    } finally {
      setSubmitting(false);
    }
  };

  const fieldStyle = {
    background: "var(--bg-elevated)",
    borderColor: "var(--border)",
    color: "var(--text)",
  };

  return (
    <div className="flex flex-col gap-2">
      <input
        autoFocus={autoFocus}
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="Name this tree flow (optional)"
        className="w-full rounded-lg px-3 py-2 text-sm outline-none border"
        style={fieldStyle}
      />
      <textarea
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
        style={fieldStyle}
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
            {submitting ? "Creating…" : "Start tree flow"}
          </button>
        </div>
      </div>
    </div>
  );
}
