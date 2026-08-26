"use client";

import { useMemo, useState, type ReactNode } from "react";
import { useTree, type FlowSummary } from "@/context/TreeContext";
import { NewFlowForm } from "./NewFlowForm";
import { NewFolderForm } from "./NewFolderForm";
import { statusMeta } from "@/lib/status";
import type { Folder, TreeNode } from "@/types";

function findRootId(nodes: Record<string, TreeNode>, id: string): string {
  let cur = nodes[id];
  while (cur?.parentId && nodes[cur.parentId]) cur = nodes[cur.parentId];
  return cur?.id ?? id;
}

function extractSnippet(text: string, query: string, radius = 60): string {
  const idx = text.toLowerCase().indexOf(query.toLowerCase());
  if (idx === -1) return text.slice(0, radius * 2);
  const start = Math.max(0, idx - radius);
  const end = Math.min(text.length, idx + query.length + radius);
  return (start > 0 ? "…" : "") + text.slice(start, end) + (end < text.length ? "…" : "");
}

function highlightMatch(text: string, query: string): ReactNode {
  const idx = text.toLowerCase().indexOf(query.toLowerCase());
  if (idx === -1) return text;
  return (
    <>
      {text.slice(0, idx)}
      <mark style={{ background: "var(--accent-soft)", color: "var(--text)" }}>
        {text.slice(idx, idx + query.length)}
      </mark>
      {text.slice(idx + query.length)}
    </>
  );
}

interface SearchResult {
  node: TreeNode;
  flowId: string;
  flowName: string;
  matchedIn: "question" | "answer";
  snippet: string;
}

function SearchResultRow({ result, query, onOpen }: { result: SearchResult; query: string; onOpen: () => void }) {
  const meta = statusMeta(result.node.status);
  return (
    <button
      onClick={onOpen}
      className="w-full text-left rounded-xl border px-4 py-3 transition-colors"
      style={{ background: "var(--bg-card)", borderColor: "var(--border)" }}
    >
      <div className="flex items-center justify-between gap-2 mb-1">
        <span className="text-[10px] uppercase tracking-wide text-[var(--text-faint)] truncate">
          {result.flowName} · Level {result.node.level}
        </span>
        <span className="flex items-center gap-1 text-[10px] shrink-0" style={{ color: meta.color }}>
          <span className="inline-block w-1.5 h-1.5 rounded-full" style={{ background: meta.color }} />
          {meta.label}
        </span>
      </div>
      <div className="text-sm mb-1" style={{ color: "var(--text)" }}>
        {result.matchedIn === "question" ? highlightMatch(result.node.question, query) : result.node.question}
      </div>
      {result.matchedIn === "answer" && (
        <div className="text-xs text-[var(--text-faint)]">{highlightMatch(result.snippet, query)}</div>
      )}
    </button>
  );
}

function timeAgo(iso: string) {
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 5) return "just now";
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.round(h / 24);
  if (d < 7) return `${d}d ago`;
  return new Date(iso).toLocaleDateString();
}

interface FlatFolderOption {
  folder: Folder;
  depth: number;
}

function flattenFolders(
  folderChildrenOf: (id: string | null) => Folder[],
  parentId: string | null = null,
  depth = 0
): FlatFolderOption[] {
  const result: FlatFolderOption[] = [];
  for (const folder of folderChildrenOf(parentId)) {
    result.push({ folder, depth });
    result.push(...flattenFolders(folderChildrenOf, folder.id, depth + 1));
  }
  return result;
}

function FolderCard({
  folder,
  subfolderCount,
  flowCount,
  onOpen,
  onDelete,
  onRename,
}: {
  folder: Folder;
  subfolderCount: number;
  flowCount: number;
  onOpen: () => void;
  onDelete: () => void;
  onRename: (name: string) => void;
}) {
  const [renaming, setRenaming] = useState(false);
  const [value, setValue] = useState(folder.name);

  const commitRename = () => {
    const trimmed = value.trim();
    setRenaming(false);
    if (trimmed && trimmed !== folder.name) onRename(trimmed);
    else setValue(folder.name);
  };

  const parts: string[] = [];
  if (subfolderCount > 0) parts.push(`${subfolderCount} folder${subfolderCount === 1 ? "" : "s"}`);
  parts.push(`${flowCount} flow${flowCount === 1 ? "" : "s"}`);

  return (
    <div
      className="rounded-xl border px-4 py-3 flex items-center justify-between gap-3"
      style={{ background: "var(--bg-card)", borderColor: "var(--border)" }}
    >
      <div className="min-w-0 flex-1 flex items-center gap-2.5">
        <span aria-hidden className="text-base shrink-0">
          📁
        </span>
        <div className="min-w-0">
          {renaming ? (
            <input
              autoFocus
              value={value}
              onChange={(e) => setValue(e.target.value)}
              onBlur={commitRename}
              onKeyDown={(e) => {
                if (e.key === "Enter") commitRename();
                if (e.key === "Escape") {
                  setValue(folder.name);
                  setRenaming(false);
                }
              }}
              className="w-full rounded-md px-2 py-1 text-sm outline-none border"
              style={{ background: "var(--bg-elevated)", borderColor: "var(--accent)", color: "var(--text)" }}
            />
          ) : (
            <button onClick={onOpen} className="text-sm font-medium text-left hover:underline block" style={{ color: "var(--text)" }}>
              {folder.name}
            </button>
          )}
          <div className="text-[10px] text-[var(--text-faint)]">{parts.join(" · ")}</div>
        </div>
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          onClick={() => setRenaming(true)}
          className="text-[11px] px-2 py-1 rounded-md border"
          style={{ borderColor: "var(--border)", color: "var(--text-dim)" }}
        >
          Rename
        </button>
        <button
          onClick={onDelete}
          className="text-[11px] px-2 py-1 rounded-md border"
          style={{ borderColor: "var(--border)", color: "var(--red)" }}
        >
          Delete
        </button>
      </div>
    </div>
  );
}

function flowStatusMeta(flow: FlowSummary) {
  if (flow.hasActive) return { label: "Active", color: "var(--accent)", pulse: true };
  if (flow.hasError) return { label: "Needs attention", color: "var(--red)", pulse: false };
  if (flow.status === "stopped") return { label: "Stopped", color: "var(--amber)", pulse: false };
  return { label: "Done", color: "var(--green)", pulse: false };
}

function FlowCard({
  flow,
  folderOptions,
  onOpen,
  onDelete,
  onRename,
  onMove,
}: {
  flow: FlowSummary;
  folderOptions: FlatFolderOption[];
  onOpen: () => void;
  onDelete: () => void;
  onRename: (name: string) => void;
  onMove: (folderId: string | null) => void;
}) {
  const [renaming, setRenaming] = useState(false);
  const [value, setValue] = useState(flow.name);
  const meta = flowStatusMeta(flow);

  const commitRename = () => {
    const trimmed = value.trim();
    setRenaming(false);
    if (trimmed && trimmed !== flow.name) onRename(trimmed);
    else setValue(flow.name);
  };

  return (
    <div
      className="rounded-xl border px-4 py-3.5 transition-colors"
      style={{ background: "var(--bg-card)", borderColor: "var(--border)" }}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          {renaming ? (
            <input
              autoFocus
              value={value}
              onChange={(e) => setValue(e.target.value)}
              onBlur={commitRename}
              onKeyDown={(e) => {
                if (e.key === "Enter") commitRename();
                if (e.key === "Escape") {
                  setValue(flow.name);
                  setRenaming(false);
                }
              }}
              className="w-full rounded-md px-2 py-1 text-sm outline-none border"
              style={{ background: "var(--bg-elevated)", borderColor: "var(--accent)", color: "var(--text)" }}
            />
          ) : (
            <button
              onClick={onOpen}
              className="text-sm font-medium text-left truncate block hover:underline"
              style={{ color: "var(--text)" }}
            >
              {flow.name}
            </button>
          )}
          {flow.name !== flow.question && (
            <div className="text-xs text-[var(--text-faint)] truncate mt-0.5">{flow.question}</div>
          )}
        </div>
        <span className="flex items-center gap-1 text-[10px] shrink-0 mt-0.5" style={{ color: meta.color }}>
          <span
            className={`inline-block w-1.5 h-1.5 rounded-full ${meta.pulse ? "generating-ring" : ""}`}
            style={{ background: meta.color }}
          />
          {meta.label}
        </span>
      </div>

      <div className="flex items-center justify-between mt-3">
        <span className="text-[10px] text-[var(--text-faint)]">
          {flow.nodeCount} node{flow.nodeCount === 1 ? "" : "s"} · updated {timeAgo(flow.updatedAt)}
        </span>
        <div className="flex items-center gap-1.5">
          <select
            value={flow.folderId ?? ""}
            onChange={(e) => onMove(e.target.value || null)}
            className="text-[11px] px-1.5 py-1 rounded-md border max-w-[110px]"
            style={{ borderColor: "var(--border)", color: "var(--text-dim)", background: "var(--bg-elevated)" }}
            title="Move to folder"
          >
            <option value="">Root</option>
            {folderOptions.map(({ folder, depth }) => (
              <option key={folder.id} value={folder.id}>
                {"  ".repeat(depth)}
                {folder.name}
              </option>
            ))}
          </select>
          <button
            onClick={() => setRenaming(true)}
            className="text-[11px] px-2 py-1 rounded-md border"
            style={{ borderColor: "var(--border)", color: "var(--text-dim)" }}
          >
            Rename
          </button>
          <button
            onClick={onDelete}
            className="text-[11px] px-2 py-1 rounded-md border"
            style={{ borderColor: "var(--border)", color: "var(--red)" }}
          >
            Delete
          </button>
          <button
            onClick={onOpen}
            className="text-[11px] px-2.5 py-1 rounded-md font-medium"
            style={{ background: "var(--accent)", color: "#0b0d12" }}
          >
            Open
          </button>
        </div>
      </div>
    </div>
  );
}

const MAX_SEARCH_RESULTS = 50;

export function FlowListView() {
  const {
    nodes,
    order,
    flows,
    createNode,
    openFlow,
    deleteNode,
    renameFlow,
    folders,
    currentFolderId,
    folderPath,
    navigateToFolder,
    folderChildrenOf,
    createFolder,
    renameFolder,
    deleteFolder,
    moveFlowToFolder,
  } = useTree();
  const [query, setQuery] = useState("");
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const trimmedQuery = query.trim();

  const subfolders = folderChildrenOf(currentFolderId);
  const flowsHere = useMemo(
    () => flows.filter((f) => f.folderId === currentFolderId),
    [flows, currentFolderId]
  );
  const folderOptions = useMemo(() => flattenFolders(folderChildrenOf), [folderChildrenOf]);
  const countsByFolder = useMemo(() => {
    const subCounts = new Map<string, number>();
    for (const f of Object.values(folders)) {
      if (!f.parentFolderId) continue;
      subCounts.set(f.parentFolderId, (subCounts.get(f.parentFolderId) ?? 0) + 1);
    }
    const flowCounts = new Map<string, number>();
    for (const f of flows) {
      if (!f.folderId) continue;
      flowCounts.set(f.folderId, (flowCounts.get(f.folderId) ?? 0) + 1);
    }
    return { subCounts, flowCounts };
  }, [folders, flows]);

  const searchResults = useMemo<SearchResult[]>(() => {
    if (!trimmedQuery) return [];
    const q = trimmedQuery.toLowerCase();
    const results: SearchResult[] = [];
    for (const id of order) {
      const node = nodes[id];
      if (!node) continue;
      const inQuestion = node.question.toLowerCase().includes(q);
      const inAnswer = !inQuestion && node.answer.toLowerCase().includes(q);
      if (!inQuestion && !inAnswer) continue;
      const flowId = findRootId(nodes, id);
      const flow = nodes[flowId];
      results.push({
        node,
        flowId,
        flowName: flow?.name || flow?.question || "Untitled flow",
        matchedIn: inQuestion ? "question" : "answer",
        snippet: inAnswer ? extractSnippet(node.answer, q) : "",
      });
      if (results.length >= MAX_SEARCH_RESULTS) break;
    }
    return results;
  }, [trimmedQuery, order, nodes]);

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="max-w-2xl mx-auto px-6 py-10">
        <h1 className="text-lg font-medium mb-1">Questions in a Tree</h1>
        <p className="text-sm text-[var(--text-faint)] mb-5">
          Every question you ask starts its own tree flow, saved on disk. Open one to keep
          reading or branching, or start a new one below — flows keep generating in the
          background no matter which one you have open.
        </p>

        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search questions and answers across all flows…"
          className="w-full rounded-xl border px-4 py-2.5 text-sm outline-none mb-6"
          style={{ background: "var(--bg-card)", borderColor: "var(--border)", color: "var(--text)" }}
        />

        {trimmedQuery ? (
          <>
            <div className="text-[10px] uppercase tracking-wide text-[var(--text-faint)] mb-2">
              {searchResults.length} result{searchResults.length === 1 ? "" : "s"}
              {searchResults.length === MAX_SEARCH_RESULTS ? "+" : ""} for &ldquo;{trimmedQuery}&rdquo;
            </div>
            {searchResults.length > 0 ? (
              <div className="flex flex-col gap-2">
                {searchResults.map((r) => (
                  <SearchResultRow
                    key={r.node.id}
                    result={r}
                    query={trimmedQuery}
                    onOpen={() => openFlow(r.flowId, r.node.id)}
                  />
                ))}
              </div>
            ) : (
              <p className="text-sm text-[var(--text-faint)]">
                No matches in any flow&apos;s questions or answers.
              </p>
            )}
          </>
        ) : (
          <>
            <div className="flex items-center flex-wrap gap-1 text-sm mb-5">
              <button
                onClick={() => navigateToFolder(null)}
                className="hover:underline"
                style={{ color: currentFolderId ? "var(--text-dim)" : "var(--text)" }}
              >
                Root
              </button>
              {folderPath.map((f) => (
                <span key={f.id} className="flex items-center gap-1">
                  <span className="text-[var(--text-faint)]">/</span>
                  <button
                    onClick={() => navigateToFolder(f.id)}
                    className="hover:underline"
                    style={{ color: f.id === currentFolderId ? "var(--text)" : "var(--text-dim)" }}
                  >
                    {f.name}
                  </button>
                </span>
              ))}
            </div>

            <div
              className="rounded-xl border px-4 py-3.5 mb-6"
              style={{ background: "var(--bg-card)", borderColor: "var(--border)" }}
            >
              <NewFlowForm
                onSubmit={async (name, question) => {
                  await createNode(null, question, null, name || null, currentFolderId);
                }}
              />
            </div>

            <div className="flex items-center justify-between mb-2">
              <div className="text-[10px] uppercase tracking-wide text-[var(--text-faint)]">
                Folders {subfolders.length > 0 ? `(${subfolders.length})` : ""}
              </div>
              {!newFolderOpen && (
                <button
                  onClick={() => setNewFolderOpen(true)}
                  className="text-[11px] px-2.5 py-1 rounded-md border"
                  style={{ borderColor: "var(--border)", color: "var(--text-dim)" }}
                >
                  + New folder
                </button>
              )}
            </div>
            {newFolderOpen && (
              <div className="mb-3">
                <NewFolderForm
                  onCancel={() => setNewFolderOpen(false)}
                  onSubmit={async (name) => {
                    await createFolder(name, currentFolderId);
                    setNewFolderOpen(false);
                  }}
                />
              </div>
            )}
            {subfolders.length > 0 && (
              <div className="flex flex-col gap-2 mb-6">
                {subfolders.map((folder) => (
                  <FolderCard
                    key={folder.id}
                    folder={folder}
                    subfolderCount={countsByFolder.subCounts.get(folder.id) ?? 0}
                    flowCount={countsByFolder.flowCounts.get(folder.id) ?? 0}
                    onOpen={() => navigateToFolder(folder.id)}
                    onDelete={() => {
                      const contents =
                        (countsByFolder.subCounts.get(folder.id) ?? 0) +
                        (countsByFolder.flowCounts.get(folder.id) ?? 0);
                      const message =
                        contents > 0
                          ? `Delete "${folder.name}" and everything inside it (including all tree flows and their follow-ups)?`
                          : `Delete "${folder.name}"?`;
                      if (confirm(message)) deleteFolder(folder.id);
                    }}
                    onRename={(name) => renameFolder(folder.id, name)}
                  />
                ))}
              </div>
            )}

            <div className="text-[10px] uppercase tracking-wide text-[var(--text-faint)] mb-2">
              Tree flows {flowsHere.length > 0 ? `(${flowsHere.length})` : ""}
            </div>
            {flowsHere.length > 0 ? (
              <div className="flex flex-col gap-2.5">
                {flowsHere.map((flow) => (
                  <FlowCard
                    key={flow.id}
                    flow={flow}
                    folderOptions={folderOptions}
                    onOpen={() => openFlow(flow.id)}
                    onDelete={() => {
                      if (confirm(`Delete "${flow.name}" and all of its follow-ups?`)) {
                        deleteNode(flow.id);
                      }
                    }}
                    onRename={(name) => renameFlow(flow.id, name)}
                    onMove={(folderId) => moveFlowToFolder(flow.id, folderId)}
                  />
                ))}
              </div>
            ) : (
              subfolders.length === 0 && (
                <p className="text-sm text-[var(--text-faint)]">
                  No tree flows here yet — ask a question above to start one.
                </p>
              )
            )}
          </>
        )}
      </div>
    </div>
  );
}
