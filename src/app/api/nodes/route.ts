import { randomUUID } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { createNode, getFolder, getNode, listNodes } from "@/lib/db";
import { startGeneration } from "@/lib/claude-runner";

export async function GET() {
  return NextResponse.json({ nodes: listNodes() });
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const question = typeof body?.question === "string" ? body.question.trim() : "";
  const parentId = typeof body?.parentId === "string" ? body.parentId : null;
  const highlightedText =
    typeof body?.highlightedText === "string" && body.highlightedText.trim()
      ? body.highlightedText.trim()
      : null;

  if (!question) {
    return NextResponse.json({ error: "question is required" }, { status: 400 });
  }

  let level = 1;
  if (parentId) {
    const parent = getNode(parentId);
    if (!parent) {
      return NextResponse.json({ error: "parent node not found" }, { status: 404 });
    }
    level = parent.level + 1;
  }

  // Only root nodes (a "tree flow") carry a name or a folder. Fall back to
  // the question text so every flow has something to show in the flow list.
  const rawName = typeof body?.name === "string" ? body.name.trim() : "";
  const name = parentId ? null : rawName || question.slice(0, 60);

  const rawFolderId = typeof body?.folderId === "string" && body.folderId ? body.folderId : null;
  if (rawFolderId && !getFolder(rawFolderId)) {
    return NextResponse.json({ error: "folder not found" }, { status: 404 });
  }
  const folderId = parentId ? null : rawFolderId;

  const node = createNode({
    id: randomUUID(),
    parentId,
    level,
    question,
    highlightedText,
    name,
    folderId,
  });

  startGeneration(node.id);

  return NextResponse.json({ node }, { status: 201 });
}
