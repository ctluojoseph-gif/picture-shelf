import { Suspense } from "react";
import { SettingsScreen } from "@/components/SettingsScreen";

export const dynamic = "force-dynamic";

export default function SettingsPage() {
  return (
    <Suspense fallback={<main className="page">正在打開設定…</main>}>
      <SettingsScreen />
    </Suspense>
  );
}
