"use client";

import { useState } from "react";
import { useTree } from "@/context/TreeContext";
import { TreeCanvas } from "./TreeCanvas";
import { DetailPanel } from "./DetailPanel";
import { QuestionForm } from "./QuestionForm";

export function AppShell() {
  const { order, loading, createNode } = useTree();
  const [newTreeOpen, setNewTreeOpen] = useState(false);

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center text-sm text-[var(--text-faint)]">
        Loading…
      </div>
    );
  }

  if (order.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center px-6">
        <div className="w-full max-w-lg">
          <h1 className="text-lg font-medium mb-1">Questions in a Tree</h1>
          <p className="text-sm text-[var(--text-faint)] mb-4">
            Ask a question to start. You can branch off follow-ups from any part of any answer,
            and follow-ups of follow-ups, forever.
          </p>
          <QuestionForm
            submitLabel="Ask"
            onSubmit={async (q) => {
              await createNode(null, q, null);
            }}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      <header
        className="flex items-center justify-between px-5 py-3 border-b shrink-0"
        style={{ borderColor: "var(--border)" }}
      >
        <span className="text-sm font-medium">Questions in a Tree</span>
        <div className="relative">
          <button
            onClick={() => setNewTreeOpen((v) => !v)}
            className="text-xs px-3 py-1.5 rounded-md border"
            style={{ borderColor: "var(--border)", color: "var(--text-dim)" }}
          >
            + New question
          </button>
          {newTreeOpen && (
            <div
              className="absolute right-0 mt-2 w-80 p-3 rounded-lg border z-20"
              style={{ background: "var(--bg-card)", borderColor: "var(--border)" }}
            >
              <QuestionForm
                submitLabel="Ask"
                onCancel={() => setNewTreeOpen(false)}
                onSubmit={async (q) => {
                  await createNode(null, q, null);
                  setNewTreeOpen(false);
                }}
              />
            </div>
          )}
        </div>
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
