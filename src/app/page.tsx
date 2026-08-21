import { TreeProvider } from "@/context/TreeContext";
import { AppShell } from "@/components/AppShell";

export default function Home() {
  return (
    <TreeProvider>
      <div className="h-screen">
        <AppShell />
      </div>
    </TreeProvider>
  );
}
