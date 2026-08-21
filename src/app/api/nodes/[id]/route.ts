import { NextRequest, NextResponse } from "next/server";
import { deleteNode, getNode, getSubtreeIds } from "@/lib/db";
import { isGenerating, stopGeneration } from "@/lib/claude-runner";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const node = getNode(id);
  if (!node) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json({ node });
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const node = getNode(id);
  if (!node) return NextResponse.json({ error: "not found" }, { status: 404 });

  const subtreeIds = getSubtreeIds(id);
  for (const nid of subtreeIds) {
    if (isGenerating(nid)) stopGeneration(nid);
  }
  // ON DELETE CASCADE (foreign_keys=ON) removes descendants automatically.
  deleteNode(id);

  return NextResponse.json({ deletedIds: subtreeIds });
}
