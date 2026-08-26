"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { Folder, TreeNode, StreamEvent } from "@/types";

export interface FlowSummary {
  id: string;
  name: string;
  question: string;
  status: TreeNode["status"];
  nodeCount: number;
  hasActive: boolean;
  hasError: boolean;
  createdAt: string;
  updatedAt: string;
  lastOpenedAt: string;
  folderId: string | null;
}

interface TreeContextValue {
  nodes: Record<string, TreeNode>;
  order: string[];
  scopedOrder: string[];
  flows: FlowSummary[];
  loading: boolean;
  selectedId: string | null;
  setSelectedId: (id: string | null) => void;
  activeFlowId: string | null;
  openFlow: (id: string, targetNodeId?: string) => void;
  closeFlow: () => void;
  // Narrow-screen only: which of the tree canvas / node detail pane is
  // shown (they can't both fit side by side on a phone). Ignored at md+.
  mobileView: "tree" | "detail";
  setMobileView: (view: "tree" | "detail") => void;
  createNode: (
    parentId: string | null,
    question: string,
    highlightedText?: string | null,
    name?: string | null,
    folderId?: string | null
  ) => Promise<TreeNode>;
  stopNode: (id: string) => Promise<void>;
  editNode: (id: string, question: string, highlightedText?: string | null) => Promise<void>;
  regenerateNode: (id: string) => Promise<void>;
  deleteNode: (id: string) => Promise<void>;
  renameFlow: (id: string, name: string) => Promise<void>;
  childrenOf: (id: string | null) => TreeNode[];
  // Folders: purely an organizational layer over flows on the home screen —
  // a flow's ancestor/descendant node relationships never involve folders.
  folders: Record<string, Folder>;
  currentFolderId: string | null;
  folderPath: Folder[];
  navigateToFolder: (id: string | null) => void;
  folderChildrenOf: (id: string | null) => Folder[];
  createFolder: (name: string, parentFolderId: string | null) => Promise<Folder>;
  renameFolder: (id: string, name: string) => Promise<void>;
  deleteFolder: (id: string) => Promise<void>;
  moveFlowToFolder: (flowId: string, folderId: string | null) => Promise<void>;
}

const TreeContext = createContext<TreeContextValue | null>(null);

export function TreeProvider({ children }: { children: ReactNode }) {
  const [nodes, setNodes] = useState<Record<string, TreeNode>>({});
  const [order, setOrder] = useState<string[]>([]);
  const [folders, setFolders] = useState<Record<string, Folder>>({});
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedIdRaw] = useState<string | null>(null);
  const [activeFlowId, setActiveFlowId] = useState<string | null>(null);
  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);
  const [mobileView, setMobileView] = useState<"tree" | "detail">("detail");
  const streamsRef = useRef<Map<string, EventSource>>(new Map());

  const upsertNode = useCallback((node: TreeNode) => {
    setNodes((prev) => ({ ...prev, [node.id]: node }));
    setOrder((prev) => (prev.includes(node.id) ? prev : [...prev, node.id]));
  }, []);

  const openStream = useCallback((id: string) => {
    if (streamsRef.current.has(id)) return;
    const es = new EventSource(`/api/nodes/${id}/stream`);
    streamsRef.current.set(id, es);

    es.onmessage = (ev) => {
      const event: StreamEvent = JSON.parse(ev.data);
      if (event.type === "delta") {
        setNodes((prev) => {
          const cur = prev[id];
          if (!cur) return prev;
          return { ...prev, [id]: { ...cur, answer: cur.answer + event.text } };
        });
      } else if (event.type === "status") {
        upsertNode(event.node);
        if (
          event.node.status === "done" ||
          event.node.status === "error" ||
          event.node.status === "stopped"
        ) {
          es.close();
          streamsRef.current.delete(id);
        }
      }
    };

    es.onerror = () => {
      es.close();
      streamsRef.current.delete(id);
    };
  }, [upsertNode]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [nodesRes, foldersRes] = await Promise.all([
        fetch("/api/nodes"),
        fetch("/api/folders"),
      ]);
      const nodesData = await nodesRes.json();
      const foldersData = await foldersRes.json();
      if (cancelled) return;
      const list: TreeNode[] = nodesData.nodes;
      const map: Record<string, TreeNode> = {};
      for (const n of list) map[n.id] = n;
      setNodes(map);
      setOrder(list.map((n) => n.id));
      const folderList: Folder[] = foldersData.folders;
      const folderMap: Record<string, Folder> = {};
      for (const f of folderList) folderMap[f.id] = f;
      setFolders(folderMap);
      setLoading(false);
      for (const n of list) {
        if (n.status === "pending" || n.status === "generating") openStream(n.id);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const streams = streamsRef.current;
    return () => {
      streams.forEach((es) => es.close());
      streams.clear();
    };
  }, []);

  const byParent = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const id of order) {
      const n = nodes[id];
      if (!n?.parentId) continue;
      if (!map.has(n.parentId)) map.set(n.parentId, []);
      map.get(n.parentId)!.push(id);
    }
    return map;
  }, [order, nodes]);

  const subtreeIds = useCallback(
    (rootId: string): string[] => {
      const result: string[] = [];
      const stack = [rootId];
      while (stack.length) {
        const id = stack.pop()!;
        result.push(id);
        for (const childId of byParent.get(id) ?? []) stack.push(childId);
      }
      return result;
    },
    [byParent]
  );

  const flows = useMemo<FlowSummary[]>(() => {
    const roots = order.filter((id) => nodes[id] && !nodes[id].parentId);
    return roots
      .map((rootId) => {
        const root = nodes[rootId];
        const ids = subtreeIds(rootId);
        let updatedAt = root.updatedAt;
        let hasActive = false;
        let hasError = false;
        for (const id of ids) {
          const n = nodes[id];
          if (!n) continue;
          if (n.updatedAt > updatedAt) updatedAt = n.updatedAt;
          if (n.status === "pending" || n.status === "generating") hasActive = true;
          if (n.status === "error") hasError = true;
        }
        return {
          id: rootId,
          name: root.name || root.question.slice(0, 60),
          question: root.question,
          status: root.status,
          nodeCount: ids.length,
          hasActive,
          hasError,
          createdAt: root.createdAt,
          updatedAt,
          lastOpenedAt: root.lastOpenedAt || root.createdAt,
          folderId: root.folderId,
        };
      })
      // Most-recently-opened flow first, not most-recently-updated — a flow
      // you deliberately opened should stay at the top even if some other
      // flow's background generation happens to finish a moment later.
      .sort((a, b) => (a.lastOpenedAt < b.lastOpenedAt ? 1 : -1));
  }, [order, nodes, subtreeIds]);

  const scopedOrder = useMemo(
    () => (activeFlowId ? subtreeIds(activeFlowId) : []),
    [activeFlowId, subtreeIds]
  );

  const folderByParent = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const f of Object.values(folders)) {
      if (!f.parentFolderId) continue;
      if (!map.has(f.parentFolderId)) map.set(f.parentFolderId, []);
      map.get(f.parentFolderId)!.push(f.id);
    }
    return map;
  }, [folders]);

  const folderChildrenOf = useCallback(
    (id: string | null) =>
      (id ? folderByParent.get(id) ?? [] : Object.values(folders).filter((f) => !f.parentFolderId).map((f) => f.id))
        .map((fid) => folders[fid])
        .filter((f): f is Folder => Boolean(f))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [folderByParent, folders]
  );

  const folderPath = useMemo(() => {
    const chain: Folder[] = [];
    let cur = currentFolderId ? folders[currentFolderId] : undefined;
    while (cur) {
      chain.unshift(cur);
      cur = cur.parentFolderId ? folders[cur.parentFolderId] : undefined;
    }
    return chain;
  }, [currentFolderId, folders]);

  const navigateToFolder = useCallback((id: string | null) => {
    setCurrentFolderId(id);
  }, []);

  // Persist which node is being read within a flow, so reopening that flow
  // later (possibly on another device) resumes there instead of the root.
  // Local state updates immediately (so re-opening within this same session
  // is instant and correct); the network write is debounced so clicking
  // around quickly doesn't spam the API.
  const lastViewedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const persistLastViewed = useCallback((flowId: string, nodeId: string) => {
    setNodes((prev) => {
      const flow = prev[flowId];
      if (!flow || flow.lastViewedNodeId === nodeId) return prev;
      return { ...prev, [flowId]: { ...flow, lastViewedNodeId: nodeId } };
    });
    if (lastViewedTimerRef.current) clearTimeout(lastViewedTimerRef.current);
    lastViewedTimerRef.current = setTimeout(() => {
      fetch(`/api/nodes/${flowId}/last-viewed`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nodeId }),
      }).catch(() => {});
    }, 400);
  }, []);

  // The public setter: used whenever something actively navigates to a node
  // (canvas tap, Follow-ups list, etc.), so it also records that as the
  // flow's last-viewed node.
  const setSelectedId = useCallback(
    (id: string | null) => {
      setSelectedIdRaw(id);
      if (activeFlowId && id) persistLastViewed(activeFlowId, id);
    },
    [activeFlowId, persistLastViewed]
  );

  const openFlow = useCallback(
    // `targetNodeId` jumps straight to a specific node (e.g. a search
    // result) instead of resuming the last-viewed position.
    (id: string, targetNodeId?: string) => {
      setActiveFlowId(id);
      if (targetNodeId && nodes[targetNodeId]) {
        setSelectedIdRaw(targetNodeId);
        persistLastViewed(id, targetNodeId);
      } else {
        // Resume where you left off, not always the root — but only if
        // that node is still around (it may have been deleted). Raw
        // setter: we're loading a stored position, not creating a new one
        // to persist.
        const lastViewed = nodes[id]?.lastViewedNodeId;
        setSelectedIdRaw(lastViewed && nodes[lastViewed] ? lastViewed : id);
      }
      setMobileView("detail");

      // Track "last opened" for the flow list's sort order (separate from
      // "last updated" — opening a flow shouldn't look like it changed).
      const now = new Date().toISOString();
      setNodes((prev) => {
        const flow = prev[id];
        return flow ? { ...prev, [id]: { ...flow, lastOpenedAt: now } } : prev;
      });
      fetch(`/api/nodes/${id}/open`, { method: "POST" }).catch(() => {});
    },
    [nodes, persistLastViewed]
  );

  const closeFlow = useCallback(() => {
    setActiveFlowId(null);
  }, []);

  const createNode = useCallback(
    async (
      parentId: string | null,
      question: string,
      highlightedText?: string | null,
      name?: string | null,
      folderId?: string | null
    ) => {
      const res = await fetch("/api/nodes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          parentId,
          question,
          highlightedText: highlightedText ?? null,
          name: name ?? null,
          folderId: folderId ?? null,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error ?? "failed to create node");
      }
      const { node } = await res.json();
      upsertNode(node);
      openStream(node.id);
      // A brand-new tree flow has nothing else to stay on, so jump to it.
      // A follow-up, though, is asked *while reading* something — stay put
      // and let it generate in the background; it shows live in the
      // Follow-ups list and the tree canvas either way.
      if (!parentId) openFlow(node.id);
      return node as TreeNode;
    },
    [upsertNode, openStream, openFlow]
  );

  const stopNode = useCallback(
    async (id: string) => {
      const res = await fetch(`/api/nodes/${id}/stop`, { method: "POST" });
      const { node } = await res.json();
      if (node) upsertNode(node);
    },
    [upsertNode]
  );

  const editNode = useCallback(
    async (id: string, question: string, highlightedText?: string | null) => {
      const res = await fetch(`/api/nodes/${id}/edit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question, highlightedText }),
      });
      const { node } = await res.json();
      if (node) {
        upsertNode(node);
        openStream(id);
      }
    },
    [upsertNode, openStream]
  );

  const regenerateNode = useCallback(
    async (id: string) => {
      const res = await fetch(`/api/nodes/${id}/regenerate`, { method: "POST" });
      const { node } = await res.json();
      if (node) {
        upsertNode(node);
        openStream(id);
      }
    },
    [upsertNode, openStream]
  );

  // Shared cleanup for any batch of node ids removed from the backend,
  // whether from deleting a single flow or from a folder-delete cascade.
  const removeNodesFromState = useCallback(
    (deletedIds: string[]) => {
      for (const did of deletedIds) {
        const es = streamsRef.current.get(did);
        es?.close();
        streamsRef.current.delete(did);
        localStorage.removeItem(`qit:scroll:${did}`);
      }
      setNodes((prev) => {
        const next = { ...prev };
        for (const did of deletedIds) delete next[did];
        return next;
      });
      setOrder((prev) => prev.filter((oid) => !deletedIds.includes(oid)));
      // Raw setter: clearing a deleted selection isn't "navigating to"
      // anything, so there's nothing to persist as last-viewed.
      if (selectedId && deletedIds.includes(selectedId)) setSelectedIdRaw(null);
      setActiveFlowId((cur) => (cur && deletedIds.includes(cur) ? null : cur));
    },
    [selectedId]
  );

  const deleteNode = useCallback(
    async (id: string) => {
      const res = await fetch(`/api/nodes/${id}`, { method: "DELETE" });
      const { deletedIds } = (await res.json()) as { deletedIds?: string[] };
      if (deletedIds) removeNodesFromState(deletedIds);
    },
    [removeNodesFromState]
  );

  const renameFlowFn = useCallback(
    async (id: string, name: string) => {
      const res = await fetch(`/api/nodes/${id}/rename`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      const { node } = await res.json();
      if (node) upsertNode(node);
    },
    [upsertNode]
  );

  const childrenOf = useCallback(
    (id: string | null) =>
      (id ? byParent.get(id) ?? [] : [])
        .map((cid) => nodes[cid])
        .filter((n): n is TreeNode => Boolean(n)),
    [byParent, nodes]
  );

  const createFolderFn = useCallback(async (name: string, parentFolderId: string | null) => {
    const res = await fetch("/api/folders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, parentFolderId }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error ?? "failed to create folder");
    }
    const { folder } = await res.json();
    setFolders((prev) => ({ ...prev, [folder.id]: folder }));
    return folder as Folder;
  }, []);

  const renameFolderFn = useCallback(async (id: string, name: string) => {
    const res = await fetch(`/api/folders/${id}/rename`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    const { folder } = await res.json();
    if (folder) setFolders((prev) => ({ ...prev, [folder.id]: folder }));
  }, []);

  const deleteFolderFn = useCallback(
    async (id: string) => {
      // Capture where to navigate back to before this folder disappears
      // from state.
      const parentOfDeleted = folders[id]?.parentFolderId ?? null;
      const res = await fetch(`/api/folders/${id}`, { method: "DELETE" });
      const { deletedFolderIds, deletedNodeIds } = (await res.json()) as {
        deletedFolderIds?: string[];
        deletedNodeIds?: string[];
      };
      if (deletedNodeIds?.length) removeNodesFromState(deletedNodeIds);
      if (deletedFolderIds) {
        setFolders((prev) => {
          const next = { ...prev };
          for (const fid of deletedFolderIds) delete next[fid];
          return next;
        });
        if (currentFolderId && deletedFolderIds.includes(currentFolderId)) {
          setCurrentFolderId(parentOfDeleted);
        }
      }
    },
    [folders, currentFolderId, removeNodesFromState]
  );

  const moveFlowToFolderFn = useCallback(
    async (flowId: string, folderId: string | null) => {
      setNodes((prev) => {
        const flow = prev[flowId];
        return flow ? { ...prev, [flowId]: { ...flow, folderId } } : prev;
      });
      const res = await fetch(`/api/nodes/${flowId}/move`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ folderId }),
      });
      const { node } = await res.json();
      if (node) upsertNode(node);
    },
    [upsertNode]
  );

  return (
    <TreeContext.Provider
      value={{
        nodes,
        order,
        scopedOrder,
        flows,
        loading,
        selectedId,
        setSelectedId,
        activeFlowId,
        openFlow,
        closeFlow,
        mobileView,
        setMobileView,
        createNode,
        stopNode,
        editNode,
        regenerateNode,
        deleteNode,
        renameFlow: renameFlowFn,
        childrenOf,
        folders,
        currentFolderId,
        folderPath,
        navigateToFolder,
        folderChildrenOf,
        createFolder: createFolderFn,
        renameFolder: renameFolderFn,
        deleteFolder: deleteFolderFn,
        moveFlowToFolder: moveFlowToFolderFn,
      }}
    >
      {children}
    </TreeContext.Provider>
  );
}

export function useTree() {
  const ctx = useContext(TreeContext);
  if (!ctx) throw new Error("useTree must be used within TreeProvider");
  return ctx;
}
