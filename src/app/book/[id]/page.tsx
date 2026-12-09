import { Suspense } from "react";
import { BookScreen } from "@/components/BookScreen";

export const dynamic = "force-dynamic";

export default function BookPage() {
  return (
    <Suspense fallback={<main className="page">正在打開這本書…</main>}>
      <BookScreen />
    </Suspense>
  );
}
