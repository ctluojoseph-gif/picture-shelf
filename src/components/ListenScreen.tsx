"use client";

import { useState } from "react";
import { BackBar } from "./BackBar";
import { useRouter } from "@/lib/nav";
import { RateRepeatSleep, formatClock, usePlayer } from "./Player";
import { useKid } from "./kid";
import { CoverImage } from "./CoverImage";
import { useShelf } from "./session";
import { buildQueue } from "./model";
import { isPlayableAudio, playableAudios, unsupportedNote } from "@/lib/playback";

export function ListenScreen({ bookId }: { bookId: string }) {
  const player = usePlayer();
  const router = useRouter();
  const { kid } = useKid();
  const shelf = useShelf();
  const home = shelf.home;
  const [formatNote, setFormatNote] = useState("");
  const book = home?.shelves.flatMap((shelfItem) => shelfItem.books).find((item) => item.id === bookId) ?? null;

  const shelfBooks = home?.shelves.find((shelf) => shelf.id === book?.shelfId)?.books ?? [];
  const queue = book && home ? buildQueue(shelfBooks, home.progress, book.shelfId) : [];
  const active = player.track ?? queue.find((track) => track.bookId === bookId) ?? null;
  const playingBook = shelfBooks.find((item) => item.id === (player.track?.bookId || bookId)) ?? book;

  function ensurePlaying(nextBookId = bookId) {
    if (!home) return;
    const target = shelfBooks.find((item) => item.id === nextBookId);
    const playable = target ? playableAudios(target.audios) : [];
    if (!target || playable.length === 0) {
      const bad = target?.audios[0];
      setFormatNote(bad ? unsupportedNote(bad.name) : "這本沒有瀏覽器能播放的音檔。");
      return;
    }
    setFormatNote("");
    player.playQueue(buildQueue(shelfBooks, shelf.progress, target.shelfId), nextBookId, "listen");
    if (nextBookId !== bookId) router.push(`/listen/${encodeURIComponent(nextBookId)}`);
  }

  const booksInOrder = shelfBooks.filter((item) => item.audios.length > 0);

  if (!home) {
    return (
      <>
        <BackBar />
        <main className="page has-back">
          <p>正在打開朗讀…</p>
        </main>
      </>
    );
  }
  if (!book) {
    return (
      <>
        <BackBar />
        <main className="page has-back">
          <p>找不到這本書。</p>
        </main>
      </>
    );
  }

  return (
    <>
    <BackBar />
    <main className="page listen-page has-back">
      <section>
        {playingBook ? <CoverImage book={playingBook} eager className="cover-hero" /> : <div className="listen-fallback" />}
        <h2 style={{ fontFamily: "var(--serif)", fontSize: "2rem", marginBottom: 0 }}>{player.track?.title || playingBook?.title || "聽故事"}</h2>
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
        {formatNote ? <p className="warn" role="alert">{formatNote}</p> : null}
        {playingBook?.audios.filter((file) => !isPlayableAudio(file)).map((file) => (
          <p className="warn" key={file.id}>{unsupportedNote(file.name)}：{file.name}</p>
        ))}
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
              <CoverImage book={item} className="playlist-cover" />
              <span>
                <strong>{item.label} {item.title}</strong>
                <small style={{ display: "block", color: "var(--ink-soft)" }}>
                  {playableAudios(item.audios).length > 0
                    ? playableAudios(item.audios).length > 1
                      ? `${playableAudios(item.audios).length} 段朗讀`
                      : "朗讀"
                    : unsupportedNote(item.audios[0]?.name || "音檔")}
                </small>
              </span>
            </button>
          ))}
        </div>
      </section>
    </main>
    </>
  );
}
