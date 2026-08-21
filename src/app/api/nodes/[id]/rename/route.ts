import { NextRequest, NextResponse } from "next/server";
import { getNode, renameFlow } from "@/lib/db";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const node = getNode(id);
  if (!node) return NextResponse.json({ error: "not found" }, { status: 404 });
  if (node.parentId) {
    return NextResponse.json(
      { error: "only a tree flow's root node can be renamed" },
      { status: 400 }
    );
  }

  const body = await req.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  if (!name) return NextResponse.json({ error: "name is required" }, { status: 400 });

  renameFlow(id, name);
  return NextResponse.json({ node: getNode(id) });
}
