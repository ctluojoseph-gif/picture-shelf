"use client";

import { useEffect, useRef, useState } from "react";
import { loadPdf, type LoadedPdf } from "@/lib/pdf";

type PdfDoc = LoadedPdf;

export function Reader({
  url,
  httpHeaders,
  title,
  initialPage,
  onClose,
  onPage,
}: {
  url: string;
  httpHeaders?: Record<string, string>;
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
  const [fullscreenOn, setFullscreenOn] = useState(false);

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
        const loaded = await loadPdf(url, httpHeaders);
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
  }, [url, httpHeaders?.authorization]);

  useEffect(() => {
    const syncFullscreen = () => {
      const node = rootRef.current;
      const doc = document as Document & { webkitFullscreenElement?: Element | null };
      const current = document.fullscreenElement || doc.webkitFullscreenElement || null;
      setFullscreenOn(Boolean(node && current === node));
    };
    document.addEventListener("fullscreenchange", syncFullscreen);
    document.addEventListener("webkitfullscreenchange", syncFullscreen);
    return () => {
      document.removeEventListener("fullscreenchange", syncFullscreen);
      document.removeEventListener("webkitfullscreenchange", syncFullscreen);
    };
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "ArrowRight") go(1);
      if (event.key === "ArrowLeft") go(-1);
      if (event.key === "Escape") {
        const doc = document as Document & { webkitFullscreenElement?: Element | null };
        if (document.fullscreenElement || doc.webkitFullscreenElement) return;
        onClose();
      }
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
    const node = rootRef.current as (HTMLDivElement & { webkitRequestFullscreen?: () => void }) | null;
    if (!node) return;
    const doc = document as Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => void };
    const current = document.fullscreenElement || doc.webkitFullscreenElement;
    try {
      if (current) {
        if (document.exitFullscreen) await document.exitFullscreen();
        else doc.webkitExitFullscreen?.();
        return;
      }
      if (typeof node.requestFullscreen === "function") await node.requestFullscreen();
      else if (typeof node.webkitRequestFullscreen === "function") node.webkitRequestFullscreen();
    } catch {
      setFullscreenOn(false);
    }
  }

  return (
    <div className="reader" ref={rootRef}>
      <div className="reader-bar">
        <button className="ghost" onClick={onClose}>‹ 返回</button>
        <h2>{title}</h2>
        <button className="ghost" onClick={() => void fullscreen()} aria-pressed={fullscreenOn}>
          {fullscreenOn ? "離開全螢幕" : "全螢幕"}
        </button>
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
      const maxH = Math.max(120, (stage?.height ?? 640) - 8);
      const maxW = Math.max(120, ((stage?.width ?? 800) - 120) / (spreadOn ? 2 : 1));
      const base = page.getViewport({ scale: 1 });
      const scale = Math.min(maxW / base.width, maxH / base.height);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cssW = Math.floor(base.width * scale);
      const cssH = Math.floor(base.height * scale);
      if (canvas.style.width === `${cssW}px` && canvas.style.height === `${cssH}px`) return;
      const viewport = page.getViewport({ scale: scale * dpr });
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      canvas.style.width = `${cssW}px`;
      canvas.style.height = `${cssH}px`;
      const context = canvas.getContext("2d");
      if (!context) return;
      task?.cancel();
      task = page.render({ canvasContext: context, viewport });
      try {
        await task.promise;
      } catch {
        /* cancelled renders throw */
      }
    };
    let frame = 0;
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        void draw();
      });
    };
    void draw();
    const stage = wrap.closest(".stage");
    const observer = new ResizeObserver(() => schedule());
    if (stage) observer.observe(stage);
    window.addEventListener("resize", schedule);
    window.addEventListener("orientationchange", schedule);
    document.addEventListener("fullscreenchange", schedule);
    document.addEventListener("webkitfullscreenchange", schedule);
    return () => {
      cancel = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("resize", schedule);
      window.removeEventListener("orientationchange", schedule);
      document.removeEventListener("fullscreenchange", schedule);
      document.removeEventListener("webkitfullscreenchange", schedule);
      task?.cancel();
    };
  }, [doc, pageNumber]);
  return (
    <div className="sheet" ref={wrapRef}>
      <canvas ref={ref} />
    </div>
  );
}
