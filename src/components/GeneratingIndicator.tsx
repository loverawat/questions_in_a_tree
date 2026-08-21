"use client";

import { useEffect, useState } from "react";

const PHRASES = ["Thinking", "Reasoning through it", "Drafting an answer", "Almost there"];

export function GeneratingIndicator({ startedAt }: { startedAt: string | null }) {
  const [elapsed, setElapsed] = useState(0);
  const [phraseIdx, setPhraseIdx] = useState(0);

  useEffect(() => {
    if (!startedAt) return;
    const start = new Date(startedAt).getTime();
    const tick = () => setElapsed(Math.max(0, Math.round((Date.now() - start) / 1000)));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [startedAt]);

  useEffect(() => {
    const id = setInterval(() => setPhraseIdx((i) => (i + 1) % PHRASES.length), 3200);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="flex items-center gap-3 py-6">
      <div className="flex gap-1">
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className="w-2 h-2 rounded-full"
            style={{
              background: "var(--accent)",
              animation: `pulse-dot 1.1s ease-in-out ${i * 0.15}s infinite`,
            }}
          />
        ))}
      </div>
      <span className="text-sm shimmer-text">{PHRASES[phraseIdx]}…</span>
      <span className="text-xs text-[var(--text-faint)]">{elapsed}s</span>
    </div>
  );
}
