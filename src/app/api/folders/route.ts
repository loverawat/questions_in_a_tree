import { randomUUID } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { createFolder, getFolder, listFolders } from "@/lib/db";

export async function GET() {
  return NextResponse.json({ folders: listFolders() });
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const parentFolderId =
    typeof body?.parentFolderId === "string" && body.parentFolderId ? body.parentFolderId : null;

  if (!name) {
    return NextResponse.json({ error: "name is required" }, { status: 400 });
  }
  if (parentFolderId && !getFolder(parentFolderId)) {
    return NextResponse.json({ error: "parent folder not found" }, { status: 404 });
  }

  const folder = createFolder({ id: randomUUID(), parentFolderId, name });
  return NextResponse.json({ folder }, { status: 201 });
}
