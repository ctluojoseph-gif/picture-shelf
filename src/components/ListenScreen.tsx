"use client";

import Link from "./Link";
import { RateRepeatSleep, formatClock, usePlayer } from "./Player";
import { useKid } from "./kid";
import { CoverImage } from "./CoverImage";
import { useShelf } from "./session";
import { buildQueue } from "./model";

export function ListenScreen({ bookId }: { bookId: string }) {
  const player = usePlayer();
  const { kid } = useKid();
  const shelf = useShelf();
  const home = shelf.home;
  const book = home?.shelves.flatMap((shelfItem) => shelfItem.books).find((item) => item.id === bookId) ?? null;

  const shelfBooks = home?.shelves.find((shelf) => shelf.id === book?.shelfId)?.books ?? [];
  const queue = book && home ? buildQueue(shelfBooks, home.progress, book.shelfId) : [];
  const active = player.track?.bookId === bookId ? player.track : queue.find((track) => track.bookId === bookId) ?? null;

  function ensurePlaying(nextBookId = bookId) {
    if (!book || !home) return;
    player.playQueue(buildQueue(shelfBooks, shelf.progress, book.shelfId), nextBookId, "listen");
  }

  const booksInOrder = shelfBooks.filter((item) => item.audios.length > 0);

  if (!home) return <main className="page">正在打開朗讀…</main>;
  if (!book) {
    return (
      <main className="page">
        <p>找不到這本書。</p>
        <Link href="/" className="solid">書架</Link>
      </main>
    );
  }

  return (
    <main className="page listen-page">
      <section>
        <Link href="/" className="ghost">書架</Link>
        {book ? <CoverImage book={book} eager className="cover-hero" /> : <div className="listen-fallback" />}
        <h2 style={{ fontFamily: "var(--serif)", fontSize: "2rem", marginBottom: 0 }}>{player.track?.title || book?.title || "聽故事"}</h2>
        <p style={{ color: "var(--ink-soft)" }}>{player.track?.subtitle || (home?.source === "sample" ? "示範朗讀。接上雲端硬碟後會換成這本的音檔。" : "朗讀")}</p>
        <input
          className="scrub"
          type="range"
          min={0}
          max={player.duration || 0}
          step={0.1}
          value={Math.min(player.current, player.duration || 0)}
          aria-label="播放進度"
          onChange={(event) => player.seekTo(Number(event.target.value))}
        />
        <p>{formatClock(player.current)} / {formatClock(player.duration)}</p>
        {player.mediaError ? <p className="warn" role="alert">{player.mediaError}</p> : null}
        <div className="transport">
          <button onClick={() => player.seekBy(-10)}>倒退 10 秒</button>
          <button onClick={() => player.prev()}>上一本</button>
          <button onClick={() => player.next()}>下一本</button>
          <button onClick={() => player.seekBy(10)}>前進 10 秒</button>
        </div>
          <button className="big-play" onClick={() => (player.track ? player.toggle() : ensurePlaying())}>
          {player.playing && player.track?.bookId === bookId ? "暫停" : "播放"}
        </button>
        {!kid ? <RateRepeatSleep /> : (
          <div className="tune">
            <span>睡覺前記得停</span>
            <div className="seg">
              <button className={player.sleep === "off" ? "on" : ""} onClick={() => player.setSleep("off")}>關</button>
              <button className={player.sleep === "10" ? "on" : ""} onClick={() => player.setSleep("10")}>10 分</button>
              <button className={player.sleep === "20" ? "on" : ""} onClick={() => player.setSleep("20")}>20 分</button>
              <button className={player.sleep === "book" ? "on" : ""} onClick={() => player.setSleep("book")}>這本播完</button>
            </div>
          </div>
        )}
        {player.track && player.track.resumeSeconds > 2 && player.current > 2 ? (
          <p><button className="ghost" onClick={() => player.seekTo(0)}>從頭播放</button></p>
        ) : null}
      </section>
      <section>
        <h3 style={{ fontFamily: "var(--serif)" }}>接著播</h3>
        <p style={{ color: "var(--ink-soft)" }}>播完會依編號繼續下一本。可以點任何一本跳過去。</p>
        <div className="playlist">
          {booksInOrder.map((item) => (
            <button key={item.id} className={player.track?.bookId === item.id ? "on" : ""} onClick={() => ensurePlaying(item.id)}>
              <CoverImage book={item} />
              <span>
                <strong>{item.label} {item.title}</strong>
                <small style={{ display: "block", color: "var(--ink-soft)" }}>{item.audios.length > 1 ? `${item.audios.length} 段朗讀` : "朗讀"}</small>
              </span>
            </button>
          ))}
        </div>
      </section>
    </main>
  );
}
