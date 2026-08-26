import Database from "better-sqlite3";
import fs from "fs";
import path from "path";
import type { Folder, NodeStatus, TreeNode } from "@/types";

const DATA_DIR = path.join(process.cwd(), "data");
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
const DB_PATH = path.join(DATA_DIR, "tree.db");

declare global {
  var __qitDb: Database.Database | undefined;
}

export const db = globalThis.__qitDb ?? new Database(DB_PATH);
if (process.env.NODE_ENV !== "production") globalThis.__qitDb = db;

db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

db.exec(`
CREATE TABLE IF NOT EXISTS nodes (
  id TEXT PRIMARY KEY,
  parent_id TEXT REFERENCES nodes(id) ON DELETE CASCADE,
  level INTEGER NOT NULL,
  question TEXT NOT NULL,
  highlighted_text TEXT,
  answer TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending',
  error_message TEXT,
  started_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_nodes_parent ON nodes(parent_id);

CREATE TABLE IF NOT EXISTS folders (
  id TEXT PRIMARY KEY,
  parent_folder_id TEXT REFERENCES folders(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_folders_parent ON folders(parent_folder_id);
`);

// Migrations: columns added after the initial schema. Guard with a column
// check since better-sqlite3 won't add columns via CREATE TABLE IF NOT EXISTS.
const existingColumns = db.prepare("PRAGMA table_info(nodes)").all() as Array<{ name: string }>;
const hasColumn = (name: string) => existingColumns.some((c) => c.name === name);
// Root nodes only — a "tree flow" is a root node plus its descendants, so
// flow-level metadata (name, last-viewed) lives on the root row.
if (!hasColumn("name")) db.exec("ALTER TABLE nodes ADD COLUMN name TEXT");
if (!hasColumn("last_viewed_node_id")) {
  db.exec("ALTER TABLE nodes ADD COLUMN last_viewed_node_id TEXT");
}
if (!hasColumn("last_opened_at")) {
  db.exec("ALTER TABLE nodes ADD COLUMN last_opened_at TEXT");
  // Backfill so pre-existing flows sort by their most recent activity
  // instead of all tying at "never opened".
  db.exec("UPDATE nodes SET last_opened_at = updated_at WHERE parent_id IS NULL");
}
if (!hasColumn("folder_id")) {
  // ON DELETE CASCADE here means deleting a folder deletes every flow
  // directly in it too — which then cascades again via nodes.parent_id to
  // delete each flow's entire descendant tree. Verified this multi-hop
  // cascade actually works in better-sqlite3 before relying on it.
  db.exec("ALTER TABLE nodes ADD COLUMN folder_id TEXT REFERENCES folders(id) ON DELETE CASCADE");
}

interface NodeRow {
  id: string;
  parent_id: string | null;
  level: number;
  name: string | null;
  last_viewed_node_id: string | null;
  last_opened_at: string | null;
  folder_id: string | null;
  question: string;
  highlighted_text: string | null;
  answer: string;
  status: NodeStatus;
  error_message: string | null;
  started_at: string | null;
  created_at: string;
  updated_at: string;
}

function toTreeNode(row: NodeRow): TreeNode {
  return {
    id: row.id,
    parentId: row.parent_id,
    level: row.level,
    name: row.name,
    lastViewedNodeId: row.last_viewed_node_id,
    lastOpenedAt: row.last_opened_at,
    folderId: row.folder_id,
    question: row.question,
    highlightedText: row.highlighted_text,
    answer: row.answer,
    status: row.status,
    errorMessage: row.error_message,
    startedAt: row.started_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

interface FolderRow {
  id: string;
  parent_folder_id: string | null;
  name: string;
  created_at: string;
  updated_at: string;
}

function toFolder(row: FolderRow): Folder {
  return {
    id: row.id,
    parentFolderId: row.parent_folder_id,
    name: row.name,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function listNodes(): TreeNode[] {
  const rows = db.prepare("SELECT * FROM nodes ORDER BY created_at ASC").all() as NodeRow[];
  return rows.map(toTreeNode);
}

export function getNode(id: string): TreeNode | null {
  const row = db.prepare("SELECT * FROM nodes WHERE id = ?").get(id) as NodeRow | undefined;
  return row ? toTreeNode(row) : null;
}

export function getAncestors(nodeId: string): TreeNode[] {
  const chain: TreeNode[] = [];
  let current = getNode(nodeId);
  while (current?.parentId) {
    const parent = getNode(current.parentId);
    if (!parent) break;
    chain.unshift(parent);
    current = parent;
  }
  return chain;
}

export function createNode(input: {
  id: string;
  parentId: string | null;
  level: number;
  question: string;
  highlightedText: string | null;
  name?: string | null;
  folderId?: string | null;
}): TreeNode {
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO nodes (id, parent_id, level, name, folder_id, last_opened_at, question, highlighted_text, answer, status, error_message, started_at, created_at, updated_at)
     VALUES (@id, @parentId, @level, @name, @folderId, @now, @question, @highlightedText, '', 'pending', NULL, NULL, @now, @now)`
  ).run({ name: null, folderId: null, ...input, now });
  return getNode(input.id)!;
}

export function moveFlowToFolder(id: string, folderId: string | null) {
  db.prepare(
    `UPDATE nodes SET folder_id = @folderId WHERE id = @id AND parent_id IS NULL`
  ).run({ id, folderId });
}

export function renameFlow(id: string, name: string) {
  const now = new Date().toISOString();
  db.prepare(
    `UPDATE nodes SET name = @name, updated_at = @now WHERE id = @id AND parent_id IS NULL`
  ).run({ id, name, now });
}

// Deliberately does not touch updated_at — just viewing a node isn't
// "activity" and shouldn't reorder the flow list or look like a change.
export function updateLastViewed(rootId: string, nodeId: string) {
  db.prepare(
    `UPDATE nodes SET last_viewed_node_id = @nodeId WHERE id = @rootId AND parent_id IS NULL`
  ).run({ rootId, nodeId });
}

// Also deliberately does not touch updated_at, for the same reason — this
// tracks "last opened" (the flow-list sort order) as its own thing,
// independent of "last had content activity".
export function touchLastOpened(rootId: string) {
  const now = new Date().toISOString();
  db.prepare(
    `UPDATE nodes SET last_opened_at = @now WHERE id = @rootId AND parent_id IS NULL`
  ).run({ rootId, now });
}

export function markGenerating(id: string) {
  const now = new Date().toISOString();
  db.prepare(
    `UPDATE nodes SET status = 'generating', answer = '', error_message = NULL, started_at = @now, updated_at = @now WHERE id = @id`
  ).run({ id, now });
}

export function appendAnswerChunk(id: string, textChunk: string) {
  const now = new Date().toISOString();
  db.prepare(
    `UPDATE nodes SET answer = answer || @textChunk, updated_at = @now WHERE id = @id`
  ).run({ id, textChunk, now });
}

export function finalizeNode(
  id: string,
  status: NodeStatus,
  opts: { answer?: string; errorMessage?: string | null } = {}
) {
  const now = new Date().toISOString();
  if (opts.answer !== undefined) {
    db.prepare(
      `UPDATE nodes SET status = @status, answer = @answer, error_message = @errorMessage, updated_at = @now WHERE id = @id`
    ).run({ id, status, answer: opts.answer, errorMessage: opts.errorMessage ?? null, now });
  } else {
    db.prepare(
      `UPDATE nodes SET status = @status, error_message = @errorMessage, updated_at = @now WHERE id = @id`
    ).run({ id, status, errorMessage: opts.errorMessage ?? null, now });
  }
}

export function updateQuestion(
  id: string,
  question: string,
  highlightedText: string | null
) {
  const now = new Date().toISOString();
  db.prepare(
    `UPDATE nodes SET question = @question, highlighted_text = @highlightedText, updated_at = @now WHERE id = @id`
  ).run({ id, question, highlightedText, now });
}

export function deleteNode(id: string) {
  db.prepare("DELETE FROM nodes WHERE id = ?").run(id);
}

export function getSubtreeIds(rootId: string): string[] {
  const all = listNodes();
  const byParent = new Map<string, string[]>();
  for (const n of all) {
    if (!n.parentId) continue;
    if (!byParent.has(n.parentId)) byParent.set(n.parentId, []);
    byParent.get(n.parentId)!.push(n.id);
  }
  const result: string[] = [];
  const stack = [rootId];
  while (stack.length) {
    const id = stack.pop()!;
    result.push(id);
    for (const childId of byParent.get(id) ?? []) stack.push(childId);
  }
  return result;
}

export function listFolders(): Folder[] {
  const rows = db.prepare("SELECT * FROM folders ORDER BY created_at ASC").all() as FolderRow[];
  return rows.map(toFolder);
}

export function getFolder(id: string): Folder | null {
  const row = db.prepare("SELECT * FROM folders WHERE id = ?").get(id) as FolderRow | undefined;
  return row ? toFolder(row) : null;
}

export function createFolder(input: {
  id: string;
  parentFolderId: string | null;
  name: string;
}): Folder {
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO folders (id, parent_folder_id, name, created_at, updated_at)
     VALUES (@id, @parentFolderId, @name, @now, @now)`
  ).run({ ...input, now });
  return getFolder(input.id)!;
}

export function renameFolder(id: string, name: string) {
  const now = new Date().toISOString();
  db.prepare(`UPDATE folders SET name = @name, updated_at = @now WHERE id = @id`).run({
    id,
    name,
    now,
  });
}

// Cascades in the DB (folders.parent_folder_id and nodes.folder_id are both
// ON DELETE CASCADE) — deletes subfolders, the flows directly in this
// folder or any subfolder, and each of those flows' entire node trees.
export function deleteFolder(id: string) {
  db.prepare("DELETE FROM folders WHERE id = ?").run(id);
}

export function getFolderSubtreeIds(rootFolderId: string): string[] {
  const all = listFolders();
  const byParent = new Map<string, string[]>();
  for (const f of all) {
    if (!f.parentFolderId) continue;
    if (!byParent.has(f.parentFolderId)) byParent.set(f.parentFolderId, []);
    byParent.get(f.parentFolderId)!.push(f.id);
  }
  const result: string[] = [];
  const stack = [rootFolderId];
  while (stack.length) {
    const id = stack.pop()!;
    result.push(id);
    for (const childId of byParent.get(id) ?? []) stack.push(childId);
  }
  return result;
}

// Root nodes (flows) whose folder_id is one of the given folder ids.
export function getFlowIdsInFolders(folderIds: string[]): string[] {
  const set = new Set(folderIds);
  return listNodes()
    .filter((n) => !n.parentId && n.folderId && set.has(n.folderId))
    .map((n) => n.id);
}
