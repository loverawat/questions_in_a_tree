export type NodeStatus = "pending" | "generating" | "done" | "error" | "stopped";

export interface Folder {
  id: string;
  parentFolderId: string | null;
  name: string;
  createdAt: string;
  updatedAt: string;
}

export interface TreeNode {
  id: string;
  parentId: string | null;
  level: number;
  name: string | null;
  lastViewedNodeId: string | null;
  lastOpenedAt: string | null;
  folderId: string | null;
  question: string;
  highlightedText: string | null;
  answer: string;
  status: NodeStatus;
  errorMessage: string | null;
  startedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export type StreamEvent =
  | { type: "delta"; text: string }
  | { type: "status"; node: TreeNode };
