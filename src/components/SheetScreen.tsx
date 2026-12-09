"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";

type PdfDoc = {
  numPages: number;
  getPage: (page: number) => Promise<{
    getViewport: (opts: { scale: number }) => { width: number; height: number };
    render: (opts: { canvasContext: CanvasRenderingContext2D; viewport: unknown }) => { promise: Promise<void> };
  }>;
  destroy: () => Promise<void>;
};

export function SheetScreen() {
  const params = useParams<{ bookId: string; fileId: string }>();
  const [pages, setPages] = useState(0);
  const [doc, setDoc] = useState<PdfDoc | null>(null);
  const [error, setError] = useState("");
  const url = `/api/file/${params.fileId}`;

  useEffect(() => {
    let dead = false;
    let current: PdfDoc | null = null;
    (async () => {
      try {
        const pdfjs = (await import("pdfjs-dist/legacy/build/pdf.mjs")) as {
          GlobalWorkerOptions: { workerSrc: string };
          getDocument: (opts: { url: string }) => { promise: Promise<PdfDoc> };
        };
        pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
        const loaded = await pdfjs.getDocument({ url }).promise;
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
  }, [url]);

  return (
    <main className="page sheet-page">
      <header className="topbar no-print">
        <Link href={`/book/${params.bookId}`} className="ghost">回到這本書</Link>
        <button className="solid" onClick={() => window.print()}>列印</button>
      </header>
      {error ? <p>{error}</p> : null}
      {!doc && !error ? <p>正在打開學習單…</p> : null}
      <div className="sheet-pages">
        {doc
          ? Array.from({ length: pages }, (_, index) => <SheetPage key={index} doc={doc} pageNumber={index + 1} />)
          : null}
      </div>
    </main>
  );
}

function SheetPage({ doc, pageNumber }: { doc: PdfDoc; pageNumber: number }) {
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
