"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { usePlayer } from "./Player";
import { useKid } from "./kid";
import { buildQueue, hasActivity, type HomeData, type PresentedBook, type Progress } from "./model";

export function ShelfApp() {
  const [data, setData] = useState<HomeData | null>(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "read" | "unread" | "saved">("all");
  const [sort, setSort] = useState<"number" | "title" | "recent">("number");
  const [syncNote, setSyncNote] = useState("");
  const { kid, setKid } = useKid();
  const player = usePlayer();
  const router = useRouter();

  async function reload() {
    const response = await fetch("/api/home");
    if (!response.ok) throw new Error("load");
    setData((await response.json()) as HomeData);
  }

  useEffect(() => {
    let alive = true;
    reload().catch(() => {
      if (alive) setError("書架暫時讀不到，請再試一次。");
    });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!data?.needsSync) return;
    let alive = true;
    (async () => {
      for (let step = 0; step < 80 && alive; step += 1) {
        const response = await fetch("/api/catalog/sync", { method: "POST" });
        const body = (await response.json().catch(() => null)) as { done?: boolean; message?: string } | null;
        if (!alive) return;
        setSyncNote(body?.message ?? "");
        if (!response.ok || body?.done) break;
      }
      if (alive) {
        try {
          await reload();
        } catch {
          setError("書單更新沒有完成。");
        }
      }
    })();
    return () => {
      alive = false;
    };
  }, [data?.needsSync]);

  const progress = data?.progress ?? {};
  const filtering = query.trim() !== "" || filter !== "all";
  const books = useMemo(() => {
    const all = data?.shelves.flatMap((shelf) => shelf.books) ?? [];
    const matched = all.filter((book) => matches(book, progress[book.id], query, filter));
    return sortBooks(matched, sort, progress);
  }, [data, query, filter, sort, progress]);

  function play(book: PresentedBook) {
    if (!data || book.audios.length === 0) return;
    const shelfBooks = data.shelves.find((shelf) => shelf.id === book.shelfId)?.books ?? [];
    player.playQueue(buildQueue(shelfBooks, progress, book.shelfId), book.id, "listen");
    if (kid) router.push(`/listen/${book.id}`);
  }

  async function favorite(book: PresentedBook) {
    const next = !progress[book.id]?.favorite;
    setData((current) =>
      current
        ? {
            ...current,
            progress: {
              ...current.progress,
              [book.id]: {
                bookId: book.id,
                readCount: current.progress[book.id]?.readCount ?? 0,
                listenCount: current.progress[book.id]?.listenCount ?? 0,
                favorite: next,
                lastPage: current.progress[book.id]?.lastPage ?? 1,
                audioSeconds: current.progress[book.id]?.audioSeconds ?? 0,
                audioFileId: current.progress[book.id]?.audioFileId ?? null,
                updatedAt: new Date().toISOString(),
              },
            },
          }
        : current,
    );
    await fetch("/api/progress", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ op: "favorite", bookId: book.id, favorite: next }),
    });
  }

  return (
    <main className="page">
      <header className="topbar">
        <Link href="/" className="brand">
          <span className="mark" aria-hidden />
          <span>
            <h1>繪本書架</h1>
            {!kid && data?.viewerName ? <p>你好，{data.viewerName}</p> : <p>聽故事、自己看，或一起讀</p>}
          </span>
        </Link>
        <div className="top-actions">
          <button className={kid ? "solid" : "ghost"} onClick={() => setKid(!kid)} aria-pressed={kid}>
            {kid ? "小朋友" : "家長"}
          </button>
          {!kid ? (
            <Link className="ghost" href="/settings">設定</Link>
          ) : null}
        </div>
      </header>

      {data?.source === "sample" ? (
        <div className="banner">
          <strong>這是示範書架。</strong>
          書名和編號來自雲端硬碟清單
          {data.liaoMayHaveMore ? "（廖彩杏書單目前只有前 50 個資料夾，000 到 049；延伸書單 38 本是全部）" : ""}
          。封面、翻頁、朗讀、學習單和影片都是示範檔，用來先試操作。接上 Google 雲端硬碟後會換成你的檔案。
          {!kid ? <Link href="/settings"> 前往設定</Link> : null}
        </div>
      ) : null}
      {syncNote ? <div className="banner">{syncNote}</div> : null}
      {error ? <div className="banner">{error}</div> : null}

      {!kid ? (
        <div className="tools">
          <input className="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜尋書名" aria-label="搜尋書名" />
          <div className="chips" role="group" aria-label="篩選">
            <button className={`chip ${filter === "all" ? "on" : ""}`} onClick={() => setFilter("all")}>全部</button>
            <button className={`chip ${filter === "read" ? "on" : ""}`} onClick={() => setFilter("read")}>讀過</button>
            <button className={`chip ${filter === "unread" ? "on" : ""}`} onClick={() => setFilter("unread")}>沒讀過</button>
            <button className={`chip ${filter === "saved" ? "on" : ""}`} onClick={() => setFilter("saved")}>收藏</button>
          </div>
          <div className="seg" role="group" aria-label="排序">
            <button className={sort === "number" ? "on" : ""} onClick={() => setSort("number")}>編號</button>
            <button className={sort === "title" ? "on" : ""} onClick={() => setSort("title")}>書名</button>
            <button className={sort === "recent" ? "on" : ""} onClick={() => setSort("recent")}>最近讀</button>
          </div>
        </div>
      ) : null}

      {!data && !error ? <p>正在把書放到書架上…</p> : null}

      {filtering ? (
        <section>
          <div className="shelf-head">
            <div>
              <h2>找到 {books.length} 本</h2>
              <p>{books.length === 0 ? "換個書名，或看看全部。" : "點封面打開這本書。"}</p>
            </div>
          </div>
          <div className="grid">
            {books.map((book) => (
              <Card key={book.id} book={book} progress={progress[book.id]} onPlay={play} onFavorite={favorite} kid={kid} />
            ))}
          </div>
        </section>
      ) : (
        data?.shelves.map((shelf) => {
          const shown = sortBooks(shelf.books, sort, progress);
          const done = shelf.books.filter((book) => hasActivity(progress[book.id])).length;
          return (
            <section className="shelf" key={shelf.id}>
              <div className="shelf-head">
                <div>
                  <h2>{shelf.title}</h2>
                  <p>
                    {shelf.blurb}
                    {!kid ? ` · 讀過或聽過 ${done} / ${shelf.books.length}` : ` · ${shelf.books.length} 本`}
                  </p>
                </div>
              </div>
              <div className="rail">
                {shown.map((book) => (
                  <Card key={book.id} book={book} progress={progress[book.id]} onPlay={play} onFavorite={favorite} kid={kid} />
                ))}
              </div>
              <div className="wood" />
            </section>
          );
        })
      )}
    </main>
  );
}

function Card({
  book,
  progress,
  onPlay,
  onFavorite,
  kid,
}: {
  book: PresentedBook;
  progress?: Progress;
  onPlay: (book: PresentedBook) => void;
  onFavorite: (book: PresentedBook) => void;
  kid: boolean;
}) {
  const router = useRouter();
  const bits = [
    book.audios.length ? "有朗讀" : "",
    book.videos.length ? "有影片" : "",
    book.worksheets.length ? "有學習單" : "",
  ].filter(Boolean);
  return (
    <article className="book-card">
      <div className="cover-wrap">
      <button className="cover-hit" onClick={() => router.push(`/book/${book.id}`)} aria-label={`打開 ${book.title}`}>
        {book.coverUrl ? <img src={book.coverUrl} alt="" /> : <span className="cover-fallback" />}
        <span className="num">{book.label || "•"}</span>
        {hasActivity(progress) ? <span className="ribbon">讀過</span> : null}
      </button>
      <button className={`heart ${progress?.favorite ? "on" : ""}`} onClick={() => onFavorite(book)} aria-label={progress?.favorite ? "取消收藏" : "收藏"}>
        {progress?.favorite ? "♥" : "♡"}
      </button>
      <button className="play-fab" onClick={() => onPlay(book)} disabled={book.audios.length === 0} aria-label={`聽 ${book.title}`}>
        {kid ? "聽" : "▶"}
      </button>
      </div>
      <h3>{book.title}</h3>
      {!kid ? <p className="meta">{bits.join(" · ") || (book.scanned ? "這個資料夾還沒有檔案" : "正在讀取檔案")}</p> : null}
    </article>
  );
}

function matches(book: PresentedBook, progress: Progress | undefined, query: string, filter: "all" | "read" | "unread" | "saved") {
  const done = hasActivity(progress);
  if (filter === "read" && !done) return false;
  if (filter === "unread" && done) return false;
  if (filter === "saved" && !progress?.favorite) return false;
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return book.title.toLowerCase().includes(q) || book.folderName.toLowerCase().includes(q);
}

function sortBooks(books: PresentedBook[], sort: "number" | "title" | "recent", progress: Record<string, Progress>) {
  const copy = [...books];
  if (sort === "title") copy.sort((a, b) => a.title.localeCompare(b.title, "en"));
  else if (sort === "recent") {
    copy.sort((a, b) => (progress[b.id]?.updatedAt ?? "").localeCompare(progress[a.id]?.updatedAt ?? ""));
  } else copy.sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));
  return copy;
}
