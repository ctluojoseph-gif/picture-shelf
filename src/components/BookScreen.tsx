"use client";

import { useEffect, useState } from "react";
import Link from "./Link";
import { BackBar } from "./BackBar";
import { useRouter } from "@/lib/nav";
import { Reader } from "./Reader";
import { useKid } from "./kid";
import { usePlayer } from "./Player";
import { CoverImage } from "./CoverImage";
import { useShelf } from "./session";
import { buildQueue, type PresentedBook, type Progress } from "./model";

type Payload = {
  source: "sample" | "drive";
  book: PresentedBook;
  progress: Progress | null;
  shelfBooks: PresentedBook[];
  prevId: string | null;
  nextId: string | null;
};

export function BookScreen({ bookId, initialMode }: { bookId: string; initialMode: "read" | "along" | null }) {
  const router = useRouter();
  const shelf = useShelf();
  const { kid, setKid } = useKid();
  const player = usePlayer();
  const [error, setError] = useState("");
  const modeParam = initialMode;
  const [readerMode, setReaderMode] = useState<"read" | "along" | null>(modeParam);
  useEffect(() => {
    if (modeParam === "read" || modeParam === "along") setReaderMode(modeParam);
  }, [modeParam]);
  const mode = readerMode;
  const found = shelf.home?.shelves.flatMap((item) => item.books).find((item) => item.id === bookId) ?? null;
  const data: Payload | null = found && shelf.home
    ? {
        source: shelf.home.source,
        book: found,
        progress: shelf.progress[bookId] ?? null,
        shelfBooks: shelf.home.shelves.find((item) => item.id === found.shelfId)?.books ?? [],
        prevId: null,
        nextId: null,
      }
    : null;

  useEffect(() => {
    if ((mode === "read" || mode === "along") && data) {
      const key = `counted-read:${data.book.id}`;
      const prev = Number(sessionStorage.getItem(key) || 0);
      if (Date.now() - prev > 8000) {
        sessionStorage.setItem(key, String(Date.now()));
        shelf.applyProgress("read", data.book.id, { page: data.progress?.lastPage ?? 1 });
      }
    }
  }, [mode, data, shelf]);

  useEffect(() => {
    if (shelf.home && !found) setError("找不到這本書。");
  }, [shelf.home, found]);

  function rememberPage(page: number) {
    shelf.applyProgress("position", bookId, { page });
  }

  function startAlong() {
    if (!data?.book.audios.length) return;
    player.playQueue(buildQueue(data.shelfBooks, shelf.progress, data.book.shelfId), data.book.id, "along");
    setReaderMode("along");
    router.push(`/book/${encodeURIComponent(data.book.id)}?mode=along`);
  }

  function startRead() {
    player.stopForReading();
    if (!data) return;
    setReaderMode("read");
    router.push(`/book/${encodeURIComponent(data.book.id)}?mode=read`);
  }

  function startListen() {
    if (!data?.book.audios.length) return;
    player.playQueue(buildQueue(data.shelfBooks, shelf.progress, data.book.shelfId), data.book.id, "listen");
    router.push(`/listen/${encodeURIComponent(data.book.id)}`);
  }

  if (error) {
    return (
      <main className="page has-back">
        <BackBar />
        <p>{error}</p>
      </main>
    );
  }
  if (!data) {
    return (
      <main className="page has-back">
        <BackBar />
        <p>正在打開這本書…</p>
      </main>
    );
  }
  const book = data.book;
  const progress = data.progress;
  const reading = mode === "read" || mode === "along";

  return (
    <main className="page has-back">
      {reading ? null : <BackBar />}
      <header className="topbar">
        <div className="brand">
          <span className="mark" aria-hidden />
          <span>
            <h1>書架</h1>
            <p>{book.label} {book.title}</p>
          </span>
        </div>
        <div className="top-actions">
          <button className={kid ? "solid" : "ghost"} onClick={() => setKid(!kid)}>{kid ? "小朋友" : "家長"}</button>
        </div>
      </header>
      <section className="book-hero">
        <CoverImage book={book} eager className="cover-hero" />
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
                <StoryVideo key={video.id} file={video} poster={book.coverUrl ?? undefined} />
              ))}
              {data.source === "sample" ? <p className="stats">這是示範影片，接上雲端硬碟後會換成這本的影片。</p> : null}
            </section>
          ) : null}
          <section className="panel">
            <h3>學習單</h3>
            {book.worksheets.length === 0 ? <p>這本沒有學習單。</p> : null}
            <div className="row-list">
              {book.worksheets.map((file) => (
                <Link key={file.id} href={`/sheet/${encodeURIComponent(book.id)}/${encodeURIComponent(file.id)}`}>{file.name}<span>打開並列印</span></Link>
              ))}
            </div>
          </section>
          <section className="panel">
            <h3>這本書的檔案</h3>
            <p className="stats">資料夾名稱：{book.folderName}</p>
            {book.audios.length || book.videos.length ? (
              <ul className="file-names">
                {book.audios.map((file) => <li key={file.id}>{file.name}</li>)}
                {book.videos.map((file) => <li key={file.id}>{file.name}</li>)}
              </ul>
            ) : null}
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
          <StoryVideo file={book.videos[0]} poster={book.coverUrl ?? undefined} />
        </section>
      ) : null}

      {(mode === "read" || mode === "along") && book.book ? (
        <Reader
          url={book.book.url}
          httpHeaders={book.book.httpHeaders}
          title={book.title}
          initialPage={progress?.lastPage ?? 1}
          onClose={() => {
            setReaderMode(null);
            router.back();
          }}
          onPage={(page) => rememberPage(page)}
        />
      ) : null}
    </main>
  );
}

function StoryVideo({ file, poster }: { file: { id: string; name: string; url: string }; poster?: string }) {
  const [started, setStarted] = useState(false);
  const [fallback, setFallback] = useState(false);
  const localClip = file.id.startsWith("mockvideo-");
  const [failed, setFailed] = useState(false);
  if (!started) {
    return (
      <button className="story-video video-start" type="button" onClick={() => setStarted(true)}>
        播放影片
        <span>{file.name}</span>
      </button>
    );
  }
  if (fallback) {
    return (
      <iframe
        className="story-video drive-frame"
        src={`https://drive.google.com/file/d/${encodeURIComponent(file.id)}/preview`}
        allow="autoplay"
        title={file.name || "影片"}
      />
    );
  }
  return (
    <>
    {failed ? <p className="warn">影片載入失敗。請再按一次播放影片。</p> : null}
    <video
      className="story-video"
      src={file.url}
      controls
      playsInline
      autoPlay
      preload="none"
      poster={poster}
      ref={(node) => {
        if (node) node.setAttribute("referrerpolicy", "no-referrer");
      }}
      onError={() => {
        if (localClip) setFailed(true);
        else setFallback(true);
      }}
    />
    </>
  );
}
