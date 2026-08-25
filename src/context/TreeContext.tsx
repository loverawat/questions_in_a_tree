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
import type { TreeNode, StreamEvent } from "@/types";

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
  openFlow: (id: string) => void;
  closeFlow: () => void;
  // Narrow-screen only: which of the tree canvas / node detail pane is
  // shown (they can't both fit side by side on a phone). Ignored at md+.
  mobileView: "tree" | "detail";
  setMobileView: (view: "tree" | "detail") => void;
  createNode: (
    parentId: string | null,
    question: string,
    highlightedText?: string | null,
    name?: string | null
  ) => Promise<TreeNode>;
  stopNode: (id: string) => Promise<void>;
  editNode: (id: string, question: string, highlightedText?: string | null) => Promise<void>;
  regenerateNode: (id: string) => Promise<void>;
  deleteNode: (id: string) => Promise<void>;
  renameFlow: (id: string, name: string) => Promise<void>;
  childrenOf: (id: string | null) => TreeNode[];
}

const TreeContext = createContext<TreeContextValue | null>(null);

export function TreeProvider({ children }: { children: ReactNode }) {
  const [nodes, setNodes] = useState<Record<string, TreeNode>>({});
  const [order, setOrder] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeFlowId, setActiveFlowId] = useState<string | null>(null);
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
      const res = await fetch("/api/nodes");
      const data = await res.json();
      if (cancelled) return;
      const list: TreeNode[] = data.nodes;
      const map: Record<string, TreeNode> = {};
      for (const n of list) map[n.id] = n;
      setNodes(map);
      setOrder(list.map((n) => n.id));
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
        };
      })
      .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
  }, [order, nodes, subtreeIds]);

  const scopedOrder = useMemo(
    () => (activeFlowId ? subtreeIds(activeFlowId) : []),
    [activeFlowId, subtreeIds]
  );

  const openFlow = useCallback((id: string) => {
    setActiveFlowId(id);
    setSelectedId(id);
    setMobileView("detail");
  }, []);

  const closeFlow = useCallback(() => {
    setActiveFlowId(null);
  }, []);

  const createNode = useCallback(
    async (
      parentId: string | null,
      question: string,
      highlightedText?: string | null,
      name?: string | null
    ) => {
      const res = await fetch("/api/nodes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          parentId,
          question,
          highlightedText: highlightedText ?? null,
          name: name ?? null,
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

  const deleteNode = useCallback(
    async (id: string) => {
      const es = streamsRef.current.get(id);
      es?.close();
      streamsRef.current.delete(id);
      const res = await fetch(`/api/nodes/${id}`, { method: "DELETE" });
      const { deletedIds } = (await res.json()) as { deletedIds?: string[] };
      if (deletedIds) {
        setNodes((prev) => {
          const next = { ...prev };
          for (const did of deletedIds) delete next[did];
          return next;
        });
        setOrder((prev) => prev.filter((oid) => !deletedIds.includes(oid)));
        setSelectedId((cur) => (cur && deletedIds.includes(cur) ? null : cur));
        setActiveFlowId((cur) => (cur && deletedIds.includes(cur) ? null : cur));
      }
    },
    []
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
