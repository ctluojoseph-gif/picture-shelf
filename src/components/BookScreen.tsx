"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Reader } from "./Reader";
import { useKid } from "./kid";
import { usePlayer } from "./Player";
import { buildQueue, type PresentedBook, type Progress } from "./model";

type Payload = {
  source: "sample" | "drive";
  book: PresentedBook;
  progress: Progress | null;
  shelfBooks: PresentedBook[];
  prevId: string | null;
  nextId: string | null;
};

export function BookScreen() {
  const params = useParams<{ id: string }>();
  const search = useSearchParams();
  const router = useRouter();
  const { kid, setKid } = useKid();
  const player = usePlayer();
  const [data, setData] = useState<Payload | null>(null);
  const [error, setError] = useState("");
  const modeParam = search.get("mode");
  const [readerMode, setReaderMode] = useState<"read" | "along" | null>(
    modeParam === "read" || modeParam === "along" ? modeParam : null,
  );
  useEffect(() => {
    if (modeParam === "read" || modeParam === "along") setReaderMode(modeParam);
  }, [modeParam]);
  const mode = readerMode;

  useEffect(() => {
    if ((mode === "read" || mode === "along") && data) {
      const key = `counted-read:${data.book.id}`;
      const prev = Number(sessionStorage.getItem(key) || 0);
      if (Date.now() - prev > 8000) {
        sessionStorage.setItem(key, String(Date.now()));
        void fetch("/api/progress", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ op: "read", bookId: data.book.id, page: data.progress?.lastPage ?? 1 }),
        });
      }
    }
  }, [mode, data]);

  useEffect(() => {
    let alive = true;
    setData(null);
    fetch(`/api/books/${params.id}`)
      .then(async (response) => {
        if (!response.ok) throw new Error("missing");
        return (await response.json()) as Payload;
      })
      .then((payload) => {
        if (alive) setData(payload);
      })
      .catch(() => {
        if (alive) setError("找不到這本書。");
      });
    return () => {
      alive = false;
    };
  }, [params.id]);

  function rememberPage(page: number) {
    void fetch("/api/progress", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ op: "position", bookId: params.id, page }),
    });
  }

  function startAlong() {
    if (!data?.book.audios.length) return;
    player.playQueue(buildQueue(data.shelfBooks, progressMap(data), data.book.shelfId), data.book.id, "along");
    setReaderMode("along");
    router.push(`/book/${data.book.id}?mode=along`);
  }

  function startRead() {
    player.stopForReading();
    if (!data) return;
    setReaderMode("read");
    router.push(`/book/${data.book.id}?mode=read`);
  }

  function startListen() {
    if (!data?.book.audios.length) return;
    player.playQueue(buildQueue(data.shelfBooks, progressMap(data), data.book.shelfId), data.book.id, "listen");
    router.push(`/listen/${data.book.id}`);
  }

  if (error) {
    return (
      <main className="page">
        <p>{error}</p>
        <Link href="/" className="solid">回書架</Link>
      </main>
    );
  }
  if (!data) return <main className="page">正在打開這本書…</main>;
  const book = data.book;
  const progress = data.progress;

  return (
    <main className="page">
      <header className="topbar">
        <Link href="/" className="brand">
          <span className="mark" aria-hidden />
          <span>
            <h1>書架</h1>
            <p>{book.label} {book.title}</p>
          </span>
        </Link>
        <div className="top-actions">
          <button className={kid ? "solid" : "ghost"} onClick={() => setKid(!kid)}>{kid ? "小朋友" : "家長"}</button>
        </div>
      </header>
      <section className="book-hero">
        {book.coverUrl ? <img className="cover-hero" src={book.coverUrl} alt="" /> : <div className="cover-hero cover-fallback" />}
        <div className="book-copy">
          <p>{book.intro ? "先看這個" : `第 ${book.label || book.order} 本`}</p>
          <h2>{book.title}</h2>
          {!kid && progress ? (
            <p className="stats">讀過 {progress.readCount} 次 · 聽過 {progress.listenCount} 次 · 讀到第 {progress.lastPage} 頁</p>
          ) : (
            <p className="stats">選一個方式就好。</p>
          )}
          <div className="modes">
            <button className="mode listen" onClick={startListen} disabled={!book.audios.length}>
              <b>聽故事</b>
              <span>{book.audios.length ? "只聽朗讀，不開繪本" : "這本沒有音檔"}</span>
            </button>
            <button className="mode read" onClick={startRead} disabled={!book.book}>
              <b>自己看</b>
              <span>{book.book ? "安靜翻頁" : "這本沒有繪本"}</span>
            </button>
            <button className="mode along" onClick={startAlong} disabled={!book.book || !book.audios.length}>
              <b>一起讀</b>
              <span>邊看邊聽，翻頁時音樂繼續</span>
            </button>
          </div>
        </div>
      </section>

      {!kid ? (
        <>
          {book.videos.length ? (
            <section className="panel">
              <h3>影片</h3>
              {book.videos.map((video) => (
                <video key={video.id} className="story-video" src={video.url} controls playsInline poster={book.coverUrl ?? undefined} />
              ))}
              {data.source === "sample" ? <p className="stats">這是示範影片，接上雲端硬碟後會換成這本的影片。</p> : null}
            </section>
          ) : null}
          <section className="panel">
            <h3>學習單</h3>
            {book.worksheets.length === 0 ? <p>這本沒有學習單。</p> : null}
            <div className="row-list">
              {book.worksheets.map((file) => (
                <Link key={file.id} href={`/sheet/${book.id}/${encodeURIComponent(file.id)}`}>{file.name}<span>打開並列印</span></Link>
              ))}
            </div>
          </section>
          <section className="panel">
            <h3>這本書的檔案</h3>
            <p className="stats">資料夾名稱：{book.folderName}</p>
            {data.source === "drive" ? <p><a href={book.folderUrl} target="_blank" rel="noreferrer">在 Google 雲端硬碟開啟這個資料夾</a></p> : null}
            {book.extras.length ? (
              <div className="row-list">
                {book.extras.map((file) => (
                  <a key={file.id} href={file.url} target="_blank" rel="noreferrer">{file.name}<span>其他 PDF</span></a>
                ))}
              </div>
            ) : null}
          </section>
        </>
      ) : book.videos.length ? (
        <section className="panel">
          <h3>看影片</h3>
          <video className="story-video" src={book.videos[0].url} controls playsInline poster={book.coverUrl ?? undefined} />
        </section>
      ) : null}

      {(mode === "read" || mode === "along") && book.book ? (
        <Reader
          url={book.book.url}
          title={book.title}
          initialPage={progress?.lastPage ?? 1}
          onClose={() => {
            setReaderMode(null);
            router.push(`/book/${book.id}`);
          }}
          onPage={(page) => rememberPage(page)}
        />
      ) : null}
    </main>
  );
}

function progressMap(data: Payload): Record<string, Progress> {
  return data.progress ? { [data.book.id]: data.progress } : {};
}
