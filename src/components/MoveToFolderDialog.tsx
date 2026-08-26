"use client";

import { useEffect, useMemo, useState } from "react";
import { useTree } from "@/context/TreeContext";
import type { Folder } from "@/types";

function folderPathString(folders: Record<string, Folder>, id: string): string {
  const parts: string[] = [];
  let cur: Folder | undefined = folders[id];
  while (cur) {
    parts.unshift(cur.name);
    cur = cur.parentFolderId ? folders[cur.parentFolderId] : undefined;
  }
  return parts.join(" / ");
}

const rowClass =
  "flex items-center gap-2 text-left text-sm px-3 py-2 rounded-md w-full transition-colors";

export function MoveToFolderDialog({
  currentFolderId,
  onMove,
  onClose,
}: {
  currentFolderId: string | null;
  onMove: (folderId: string | null) => void;
  onClose: () => void;
}) {
  const { folders, folderChildrenOf } = useTree();
  // Independent of the home screen's own folder navigation — this dialog
  // browses starting from Root regardless of where you currently are.
  const [browsingId, setBrowsingId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const trimmedQuery = query.trim().toLowerCase();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const breadcrumb = useMemo(() => {
    const chain: Folder[] = [];
    let cur = browsingId ? folders[browsingId] : undefined;
    while (cur) {
      chain.unshift(cur);
      cur = cur.parentFolderId ? folders[cur.parentFolderId] : undefined;
    }
    return chain;
  }, [browsingId, folders]);

  const subfolders = folderChildrenOf(browsingId);

  // Flat search across every folder regardless of depth, so you can jump
  // straight to one by name instead of drilling down level by level —
  // paired with the drill-down browser below for when you don't remember
  // the name. Bounded to 30 so this stays useful even with many folders.
  const searchResults = useMemo(() => {
    if (!trimmedQuery) return [];
    return Object.values(folders)
      .filter((f) => f.name.toLowerCase().includes(trimmedQuery))
      .map((f) => ({ folder: f, path: folderPathString(folders, f.id) }))
      .sort((a, b) => a.path.localeCompare(b.path))
      .slice(0, 30);
  }, [trimmedQuery, folders]);

  const destinationLabel = browsingId ? folders[browsingId]?.name ?? "Root" : "Root";

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4"
      style={{ background: "rgba(0,0,0,0.55)" }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-xl border p-4"
        style={{ background: "var(--bg-card)", borderColor: "var(--border)" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="text-sm font-medium mb-3">Move to folder</div>

        <input
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search folders…"
          className="w-full rounded-md px-3 py-1.5 text-sm outline-none border mb-3"
          style={{ background: "var(--bg-elevated)", borderColor: "var(--border)", color: "var(--text)" }}
        />

        {trimmedQuery ? (
          <div className="flex flex-col gap-0.5 max-h-64 overflow-y-auto">
            <button
              onClick={() => onMove(null)}
              className={rowClass}
              style={{ color: "var(--text)" }}
            >
              <span aria-hidden>📁</span>
              Root
              {currentFolderId === null && (
                <span className="ml-auto text-[10px] text-[var(--text-faint)]">current</span>
              )}
            </button>
            {searchResults.map(({ folder, path }) => (
              <button
                key={folder.id}
                onClick={() => onMove(folder.id)}
                className={rowClass}
                style={{ color: "var(--text)" }}
              >
                <span aria-hidden>📁</span>
                <span className="truncate">{path}</span>
                {folder.id === currentFolderId && (
                  <span className="ml-auto shrink-0 text-[10px] text-[var(--text-faint)]">current</span>
                )}
              </button>
            ))}
            {searchResults.length === 0 && (
              <p className="text-xs text-[var(--text-faint)] px-3 py-2">No matching folders.</p>
            )}
          </div>
        ) : (
          <>
            <div className="flex items-center flex-wrap gap-1 text-xs mb-2">
              <button
                onClick={() => setBrowsingId(null)}
                className="hover:underline"
                style={{ color: browsingId ? "var(--text-dim)" : "var(--text)" }}
              >
                Root
              </button>
              {breadcrumb.map((f) => (
                <span key={f.id} className="flex items-center gap-1">
                  <span className="text-[var(--text-faint)]">/</span>
                  <button
                    onClick={() => setBrowsingId(f.id)}
                    className="hover:underline"
                    style={{ color: f.id === browsingId ? "var(--text)" : "var(--text-dim)" }}
                  >
                    {f.name}
                  </button>
                </span>
              ))}
            </div>

            <div className="flex flex-col gap-0.5 max-h-56 overflow-y-auto mb-3">
              {subfolders.length === 0 && (
                <p className="text-xs text-[var(--text-faint)] px-3 py-2">No subfolders here.</p>
              )}
              {subfolders.map((f) => (
                <button
                  key={f.id}
                  onClick={() => setBrowsingId(f.id)}
                  className={rowClass}
                  style={{ color: "var(--text)" }}
                >
                  <span aria-hidden>📁</span>
                  {f.name}
                </button>
              ))}
            </div>

            <button
              onClick={() => onMove(browsingId)}
              className="w-full text-sm px-3 py-2 rounded-md font-medium"
              style={{ background: "var(--accent)", color: "#0b0d12" }}
            >
              Move to &ldquo;{destinationLabel}&rdquo;
              {browsingId === currentFolderId && " (current location)"}
            </button>
          </>
        )}

        <button
          onClick={onClose}
          className="w-full text-xs px-3 py-2 rounded-md border mt-2"
          style={{ borderColor: "var(--border)", color: "var(--text-dim)" }}
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
