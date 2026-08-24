"use client";

import { useTree } from "@/context/TreeContext";
import { FlowListView } from "./FlowListView";
import { FlowView } from "./FlowView";
import { LogoutButton } from "./LogoutButton";

export function AppShell() {
  const { loading, activeFlowId } = useTree();

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center text-sm text-[var(--text-faint)]">
        Loading…
      </div>
    );
  }

  return (
    <>
      {activeFlowId ? <FlowView /> : <FlowListView />}
      <LogoutButton />
    </>
  );
}
