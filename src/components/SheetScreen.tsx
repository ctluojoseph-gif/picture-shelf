"use client";

import { useEffect, useRef, useState } from "react";
import Link from "./Link";
import { loadPdf, type LoadedPdf } from "@/lib/pdf";
import { useShelf } from "./session";

export function SheetScreen({ bookId, fileId }: { bookId: string; fileId: string }) {
  const shelf = useShelf();
  const file = shelf.home?.shelves.flatMap((shelfItem) => shelfItem.books).flatMap((book) => book.worksheets).find((item) => item.id === fileId);
  const [pages, setPages] = useState(0);
  const [doc, setDoc] = useState<LoadedPdf | null>(null);
  const [error, setError] = useState("");
  const headerKey = file?.httpHeaders?.authorization ?? "";

  useEffect(() => {
    if (!file) return;
    let dead = false;
    let current: LoadedPdf | null = null;
    (async () => {
      try {
        const loaded = await loadPdf(file.url, file.httpHeaders);
        if (dead) {
          await loaded.destroy();
          return;
        }
        current = loaded;
        setDoc(loaded);
        setPages(loaded.numPages);
      } catch {
        if (!dead) setError("學習單載入失敗。");
      }
    })();
    return () => {
      dead = true;
      void current?.destroy();
    };
  }, [file?.url, headerKey, file]);

  return (
    <main className="page sheet-page">
      <header className="topbar no-print">
        <Link href={`/book/${encodeURIComponent(bookId)}`} className="ghost">回到這本書</Link>
        <button className="solid" onClick={() => window.print()}>列印</button>
      </header>
      {!file && !shelf.home ? <p>正在打開學習單…</p> : null}
      {shelf.home && !file ? <p>找不到這張學習單。</p> : null}
      {error ? <p>{error}</p> : null}
      {!doc && file && !error ? <p>正在打開學習單…</p> : null}
      <div className="sheet-pages">
        {doc ? Array.from({ length: pages }, (_, index) => <SheetPage key={index} doc={doc} pageNumber={index + 1} />) : null}
      </div>
    </main>
  );
}

function SheetPage({ doc, pageNumber }: { doc: LoadedPdf; pageNumber: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    let cancel = false;
    (async () => {
      const page = await doc.getPage(pageNumber);
      if (cancel || !ref.current) return;
      const viewport = page.getViewport({ scale: 1.4 });
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      const context = canvas.getContext("2d");
      if (!context) return;
      await page.render({ canvasContext: context, viewport }).promise;
    })();
    return () => {
      cancel = true;
    };
  }, [doc, pageNumber]);
  return <canvas ref={ref} />;
}
