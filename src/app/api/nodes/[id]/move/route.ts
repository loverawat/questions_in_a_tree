import { NextRequest, NextResponse } from "next/server";
import { getFolder, getNode, moveFlowToFolder } from "@/lib/db";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const node = getNode(id);
  if (!node) return NextResponse.json({ error: "not found" }, { status: 404 });
  if (node.parentId) {
    return NextResponse.json(
      { error: "only a tree flow's root node can be moved" },
      { status: 400 }
    );
  }

  const body = await req.json().catch(() => null);
  const folderId = typeof body?.folderId === "string" && body.folderId ? body.folderId : null;
  if (folderId && !getFolder(folderId)) {
    return NextResponse.json({ error: "folder not found" }, { status: 404 });
  }

  moveFlowToFolder(id, folderId);
  return NextResponse.json({ node: getNode(id) });
}
