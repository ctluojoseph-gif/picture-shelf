"use client";

import { useEffect, useRef, useState } from "react";
import { loadCover } from "@/lib/covers";
import type { PresentedBook } from "./model";

export function CoverImage({ book, eager = false, className = "" }: { book: PresentedBook; eager?: boolean; className?: string }) {
  const file = book.book;
  const [src, setSrc] = useState<string | null>(null);
  const ref = useRef<HTMLElement>(null);
  const placeholder = `${className} cover-fallback`.trim();

  const fileId = file?.id ?? "";
  const fileUrl = file?.url ?? "";
  const thumb = file?.thumbnailLink ?? "";
  useEffect(() => {
    if (!file) return;
    let dead = false;
    const run = () => {
      void loadCover(book.id, file).then((url) => {
        if (!dead && url) setSrc(url);
      });
    };
    if (eager) {
      run();
      return () => {
        dead = true;
      };
    }
    const node = ref.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          observer.disconnect();
          run();
        }
      },
      { rootMargin: "240px" },
    );
    observer.observe(node);
    return () => {
      dead = true;
      observer.disconnect();
    };
  }, [book.id, file, fileId, fileUrl, thumb, eager]);

  if (!file) return <span className={placeholder} />;
  if (!src) return <span ref={ref} className={placeholder} />;
  return <img src={src} alt="" className={className || undefined} />;
}
