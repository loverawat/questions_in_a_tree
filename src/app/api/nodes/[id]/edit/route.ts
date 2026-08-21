import { NextRequest, NextResponse } from "next/server";
import { getNode, updateQuestion } from "@/lib/db";
import { startGeneration, stopGeneration } from "@/lib/claude-runner";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const node = getNode(id);
  if (!node) return NextResponse.json({ error: "not found" }, { status: 404 });

  const body = await req.json().catch(() => null);
  const question = typeof body?.question === "string" ? body.question.trim() : "";
  if (!question) {
    return NextResponse.json({ error: "question is required" }, { status: 400 });
  }
  const highlightedText =
    typeof body?.highlightedText === "string" && body.highlightedText.trim()
      ? body.highlightedText.trim()
      : body?.highlightedText === null
        ? null
        : node.highlightedText;

  // Stop any in-flight generation for this node before rewriting it.
  stopGeneration(id);
  updateQuestion(id, question, highlightedText);
  startGeneration(id);

  return NextResponse.json({ node: getNode(id) });
}
