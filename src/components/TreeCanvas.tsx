"use client";

import { useMemo } from "react";
import { ReactFlow, Background, Controls, BackgroundVariant } from "@xyflow/react";
import type { Edge, Node as RFNode } from "@xyflow/react";
import dagre from "dagre";
import { useTree } from "@/context/TreeContext";
import { NodeCard } from "./NodeCard";

const nodeTypes = { qNode: NodeCard };
const NODE_W = 240;
const NODE_H = 92;

function computeLayout(ids: string[], parentOf: Record<string, string | null>) {
  const g = new dagre.graphlib.Graph();
  g.setDefaultEdgeLabel(() => ({}));
  g.setGraph({ rankdir: "TB", nodesep: 36, ranksep: 80 });
  for (const id of ids) g.setNode(id, { width: NODE_W, height: NODE_H });
  for (const id of ids) {
    const p = parentOf[id];
    if (p) g.setEdge(p, id);
  }
  dagre.layout(g);
  const positions: Record<string, { x: number; y: number }> = {};
  for (const id of ids) {
    const pos = g.node(id);
    positions[id] = { x: pos.x - NODE_W / 2, y: pos.y - NODE_H / 2 };
  }
  return positions;
}

export function TreeCanvas() {
  const { nodes, scopedOrder } = useTree();

  const structureKey = scopedOrder.map((id) => `${id}:${nodes[id]?.parentId ?? ""}`).join("|");
  const positions = useMemo(() => {
    const parentOf: Record<string, string | null> = {};
    for (const id of scopedOrder) parentOf[id] = nodes[id]?.parentId ?? null;
    return computeLayout(scopedOrder, parentOf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [structureKey]);

  const rfNodes: RFNode[] = scopedOrder
    .filter((id) => nodes[id])
    .map((id) => ({
      id,
      type: "qNode",
      position: positions[id] ?? { x: 0, y: 0 },
      data: { node: nodes[id] },
      draggable: false,
    }));

  const rfEdges: Edge[] = scopedOrder
    .filter((id) => nodes[id]?.parentId)
    .map((id) => ({
      id: `e-${nodes[id]!.parentId}-${id}`,
      source: nodes[id]!.parentId!,
      target: id,
      animated: nodes[id]!.status === "generating",
      style: { stroke: "var(--border)" },
    }));

  return (
    <div className="flex-1 h-full min-w-0">
      <ReactFlow
        nodes={rfNodes}
        edges={rfEdges}
        nodeTypes={nodeTypes}
        fitView
        proOptions={{ hideAttribution: true }}
        colorMode="dark"
      >
        <Background color="var(--border-soft)" variant={BackgroundVariant.Dots} gap={20} />
        <Controls showInteractive={false} />
      </ReactFlow>
    </div>
  );
}
