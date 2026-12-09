"use client";

import { useEffect, useRef, useState } from "react";

type PdfDoc = {
  numPages: number;
  getPage: (page: number) => Promise<PdfPage>;
  destroy: () => Promise<void>;
};
type PdfPage = {
  getViewport: (opts: { scale: number }) => { width: number; height: number };
  render: (opts: { canvasContext: CanvasRenderingContext2D; viewport: unknown }) => { promise: Promise<void>; cancel: () => void };
};

export function Reader({
  url,
  title,
  initialPage,
  onClose,
  onPage,
}: {
  url: string;
  title: string;
  initialPage: number;
  onClose: () => void;
  onPage: (page: number) => void;
}) {
  const [doc, setDoc] = useState<PdfDoc | null>(null);
  const [error, setError] = useState("");
  const [page, setPage] = useState(Math.max(1, initialPage || 1));
  const [spread, setSpread] = useState(false);
  const [turn, setTurn] = useState("");
  const rootRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number } | null>(null);

  useEffect(() => {
    const media = window.matchMedia("(orientation: landscape) and (min-width: 900px)");
    const apply = () => setSpread(media.matches);
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, []);

  useEffect(() => {
    let dead = false;
    let current: PdfDoc | null = null;
    (async () => {
      try {
        const pdfjs = (await import("pdfjs-dist/legacy/build/pdf.mjs")) as {
          GlobalWorkerOptions: { workerSrc: string };
          getDocument: (opts: { url: string; rangeChunkSize: number }) => { promise: Promise<PdfDoc>; destroy: () => void };
        };
        pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
        const task = pdfjs.getDocument({ url, rangeChunkSize: 65536 });
        const loaded = await task.promise;
        if (dead) {
          await loaded.destroy();
          return;
        }
        current = loaded;
        setDoc(loaded);
        setPage((value) => Math.min(Math.max(1, value), loaded.numPages));
      } catch {
        if (!dead) setError("繪本載入失敗，請再試一次。");
      }
    })();
    return () => {
      dead = true;
      void current?.destroy();
    };
  }, [url]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "ArrowRight") go(1);
      if (event.key === "ArrowLeft") go(-1);
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const pages = doc?.numPages ?? 0;
  const left = spread ? (page % 2 === 0 ? page - 1 : page) : page;
  const right = spread && left + 1 <= pages ? left + 1 : null;

  function go(direction: 1 | -1) {
    if (!doc) return;
    const step = right ? 2 : 1;
    const next = direction > 0 ? Math.min(pages, left + step) : Math.max(1, left - step);
    if (next === left) return;
    setTurn(direction > 0 ? "turn-next" : "turn-next");
    setPage(next);
    onPage(next);
    window.setTimeout(() => setTurn(""), 320);
  }

  async function fullscreen() {
    const node = rootRef.current;
    if (!node) return;
    if (document.fullscreenElement) await document.exitFullscreen();
    else if (node.requestFullscreen) await node.requestFullscreen();
  }

  return (
    <div className="reader" ref={rootRef}>
      <div className="reader-bar">
        <button className="ghost" onClick={onClose}>離開</button>
        <h2>{title}</h2>
        <button className="ghost" onClick={() => void fullscreen()}>全螢幕</button>
      </div>
      <div
        className="stage"
        onPointerDown={(event) => {
          if ((event.target as HTMLElement).closest("button")) return;
          drag.current = { x: event.clientX };
        }}
        onPointerUp={(event) => {
          if (!drag.current) return;
          const dx = event.clientX - drag.current.x;
          drag.current = null;
          if (dx < -48) go(1);
          else if (dx > 48) go(-1);
        }}
      >
        <button className="arrow prev" onClick={() => go(-1)} aria-label="上一頁">‹</button>
        {error ? <p>{error}</p> : null}
        {!doc && !error ? <div className="paper-wait" /> : null}
        {doc ? (
          <div className={`${right ? "spread" : "sheet"} ${turn}`}>
            <PageCanvas doc={doc} pageNumber={left} />
            {right ? <PageCanvas doc={doc} pageNumber={right} /> : null}
          </div>
        ) : null}
        <button className="arrow next" onClick={() => go(1)} aria-label="下一頁">›</button>
      </div>
      <div className="reader-foot">
        {pages ? `第 ${left}${right ? `–${right}` : ""} 頁，共 ${pages} 頁` : "正在打開繪本"}
        {spread ? " · 橫放雙頁" : ""}
      </div>
    </div>
  );
}

function PageCanvas({ doc, pageNumber }: { doc: PdfDoc; pageNumber: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    let cancel = false;
    let task: { promise: Promise<void>; cancel: () => void } | null = null;
    const draw = async () => {
      const page = await doc.getPage(pageNumber);
      if (cancel) return;
      const stage = wrap.closest(".stage")?.getBoundingClientRect();
      const spreadOn = Boolean(wrap.parentElement?.classList.contains("spread"));
      const maxH = Math.max(220, (stage?.height ?? 640) - 8);
      const maxW = Math.max(180, ((stage?.width ?? 800) - 120) / (spreadOn ? 2 : 1));
      const base = page.getViewport({ scale: 1 });
      const scale = Math.min(maxW / base.width, maxH / base.height);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const viewport = page.getViewport({ scale: scale * dpr });
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      canvas.style.width = `${viewport.width / dpr}px`;
      canvas.style.height = `${viewport.height / dpr}px`;
      const context = canvas.getContext("2d");
      if (!context) return;
      task = page.render({ canvasContext: context, viewport });
      try {
        await task.promise;
      } catch {
        /* cancelled renders throw */
      }
    };
    void draw();
    return () => {
      cancel = true;
      task?.cancel();
    };
  }, [doc, pageNumber]);
  return (
    <div className="sheet" ref={wrapRef}>
      <canvas ref={ref} />
    </div>
  );
}
