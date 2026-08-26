"use client";

import { useState } from "react";

export function NewFolderForm({
  onSubmit,
  onCancel,
}: {
  onSubmit: (name: string) => Promise<void> | void;
  onCancel: () => void;
}) {
  const [name, setName] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const submit = async () => {
    const trimmed = name.trim();
    if (!trimmed || submitting) return;
    setSubmitting(true);
    try {
      await onSubmit(trimmed);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex items-center gap-2">
      <input
        autoFocus
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") submit();
          if (e.key === "Escape") onCancel();
        }}
        placeholder="Folder name"
        className="flex-1 rounded-md px-3 py-1.5 text-sm outline-none border"
        style={{ background: "var(--bg-elevated)", borderColor: "var(--accent)", color: "var(--text)" }}
      />
      <button
        onClick={onCancel}
        className="text-xs px-2.5 py-1.5 rounded-md border"
        style={{ borderColor: "var(--border)", color: "var(--text-dim)" }}
      >
        Cancel
      </button>
      <button
        onClick={submit}
        disabled={!name.trim() || submitting}
        className="text-xs px-2.5 py-1.5 rounded-md font-medium disabled:opacity-40"
        style={{ background: "var(--accent)", color: "#0b0d12" }}
      >
        {submitting ? "Creating…" : "Create"}
      </button>
    </div>
  );
}
