import { NextRequest, NextResponse } from "next/server";
import {
  deleteFolder,
  getFlowIdsInFolders,
  getFolder,
  getFolderSubtreeIds,
  getSubtreeIds,
} from "@/lib/db";
import { isGenerating, stopGeneration } from "@/lib/claude-runner";

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const folder = getFolder(id);
  if (!folder) return NextResponse.json({ error: "not found" }, { status: 404 });

  // Everything about to be cascade-deleted (this folder, its subfolders,
  // every flow directly in any of them, and each flow's full node tree) —
  // stop any live generation before the DB cascade removes the rows.
  const folderIds = getFolderSubtreeIds(id);
  const flowIds = getFlowIdsInFolders(folderIds);
  const nodeIds = flowIds.flatMap((flowId) => getSubtreeIds(flowId));
  for (const nodeId of nodeIds) {
    if (isGenerating(nodeId)) stopGeneration(nodeId);
  }

  deleteFolder(id);

  return NextResponse.json({ deletedFolderIds: folderIds, deletedNodeIds: nodeIds });
}
