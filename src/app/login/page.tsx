"use client";

import { useState } from "react";

export default function LoginPage() {
  const [passcode, setPasscode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const submit = async () => {
    if (!passcode || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ passcode }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error ?? "Incorrect passcode.");
        return;
      }
      const next = new URLSearchParams(window.location.search).get("next") || "/";
      window.location.href = next;
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="h-screen flex items-center justify-center px-6" style={{ background: "var(--bg)" }}>
      <div className="w-full max-w-xs">
        <h1 className="text-base font-medium mb-1" style={{ color: "var(--text)" }}>
          Questions in a Tree
        </h1>
        <p className="text-sm text-[var(--text-faint)] mb-4">Enter the passcode to continue.</p>
        <input
          type="password"
          autoFocus
          value={passcode}
          onChange={(e) => setPasscode(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") submit();
          }}
          placeholder="Passcode"
          className="w-full rounded-lg px-3 py-2 text-sm outline-none border mb-2"
          style={{ background: "var(--bg-elevated)", borderColor: "var(--border)", color: "var(--text)" }}
        />
        {error && (
          <div className="text-xs mb-2" style={{ color: "var(--red)" }}>
            {error}
          </div>
        )}
        <button
          onClick={submit}
          disabled={!passcode || submitting}
          className="w-full text-sm px-3 py-2 rounded-lg font-medium disabled:opacity-40"
          style={{ background: "var(--accent)", color: "#0b0d12" }}
        >
          {submitting ? "Checking…" : "Enter"}
        </button>
      </div>
    </div>
  );
}
