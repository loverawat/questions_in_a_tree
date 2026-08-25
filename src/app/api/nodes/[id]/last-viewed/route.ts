import { NextRequest, NextResponse } from "next/server";
import { getNode, updateLastViewed } from "@/lib/db";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const flow = getNode(id);
  if (!flow) return NextResponse.json({ error: "not found" }, { status: 404 });
  if (flow.parentId) {
    return NextResponse.json(
      { error: "only a tree flow's root node tracks a last-viewed node" },
      { status: 400 }
    );
  }

  const body = await req.json().catch(() => null);
  const nodeId = typeof body?.nodeId === "string" ? body.nodeId : "";
  if (!nodeId || !getNode(nodeId)) {
    return NextResponse.json({ error: "nodeId is required and must exist" }, { status: 400 });
  }

  updateLastViewed(id, nodeId);
  return NextResponse.json({ node: getNode(id) });
}
