"use client";

import { useRouter } from "@/lib/nav";

export function BackBar() {
  const router = useRouter();
  return (
    <div className="back-bar">
      <button type="button" className="ghost back-button" onClick={() => router.back()}>
        ‹ 返回
      </button>
    </div>
  );
}
