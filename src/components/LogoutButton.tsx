"use client";

import { useRouter } from "next/navigation";

export function LogoutButton() {
  const router = useRouter();

  const logout = async () => {
    await fetch("/api/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  };

  return (
    <button
      onClick={logout}
      className="fixed bottom-3 right-3 z-30 text-[11px] px-2.5 py-1 rounded-md border"
      style={{ background: "var(--bg-card)", borderColor: "var(--border)", color: "var(--text-faint)" }}
    >
      Log out
    </button>
  );
}
