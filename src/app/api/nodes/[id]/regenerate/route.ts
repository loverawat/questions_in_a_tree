import { NextRequest, NextResponse } from "next/server";
import { getNode } from "@/lib/db";
import { startGeneration, stopGeneration } from "@/lib/claude-runner";

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  if (!getNode(id)) return NextResponse.json({ error: "not found" }, { status: 404 });

  stopGeneration(id);
  startGeneration(id);

  return NextResponse.json({ node: getNode(id) });
}
