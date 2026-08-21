"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { TreeNode, StreamEvent } from "@/types";

interface TreeContextValue {
  nodes: Record<string, TreeNode>;
  order: string[];
  loading: boolean;
  selectedId: string | null;
  setSelectedId: (id: string | null) => void;
  createNode: (
    parentId: string | null,
    question: string,
    highlightedText?: string | null
  ) => Promise<TreeNode>;
  stopNode: (id: string) => Promise<void>;
  editNode: (id: string, question: string, highlightedText?: string | null) => Promise<void>;
  regenerateNode: (id: string) => Promise<void>;
  deleteNode: (id: string) => Promise<void>;
  childrenOf: (id: string | null) => TreeNode[];
}

const TreeContext = createContext<TreeContextValue | null>(null);

export function TreeProvider({ children }: { children: ReactNode }) {
  const [nodes, setNodes] = useState<Record<string, TreeNode>>({});
  const [order, setOrder] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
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

  const createNode = useCallback(
    async (parentId: string | null, question: string, highlightedText?: string | null) => {
      const res = await fetch("/api/nodes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ parentId, question, highlightedText: highlightedText ?? null }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error ?? "failed to create node");
      }
      const { node } = await res.json();
      upsertNode(node);
      openStream(node.id);
      setSelectedId(node.id);
      return node as TreeNode;
    },
    [upsertNode, openStream]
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

  const deleteNode = useCallback(async (id: string) => {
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
    }
  }, []);

  const childrenOf = useCallback(
    (id: string | null) =>
      order
        .map((oid) => nodes[oid])
        .filter((n): n is TreeNode => Boolean(n) && n.parentId === id),
    [order, nodes]
  );

  return (
    <TreeContext.Provider
      value={{
        nodes,
        order,
        loading,
        selectedId,
        setSelectedId,
        createNode,
        stopNode,
        editNode,
        regenerateNode,
        deleteNode,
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
