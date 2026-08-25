import { NextRequest, NextResponse } from "next/server";
import { getNode, touchLastOpened } from "@/lib/db";

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const flow = getNode(id);
  if (!flow) return NextResponse.json({ error: "not found" }, { status: 404 });
  if (flow.parentId) {
    return NextResponse.json(
      { error: "only a tree flow's root node tracks last-opened" },
      { status: 400 }
    );
  }

  touchLastOpened(id);
  return NextResponse.json({ node: getNode(id) });
}
