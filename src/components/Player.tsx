"use client";

import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "@/lib/nav";
import { applyStoredProgress } from "@/lib/progress-store";
import { fallbackAudioBlob } from "@/lib/audio-fallback";
import { coverForBook, subscribeCovers } from "@/lib/covers";
import type { Track } from "./model";

export type RepeatMode = "continue" | "one" | "all";
export type SleepChoice = "off" | "10" | "20" | "30" | "book";
export type PlayMode = "listen" | "along" | "read" | null;

type Snapshot = {
  track: Track | null;
  queue: Track[];
  playing: boolean;
  current: number;
  duration: number;
  rate: number;
  repeat: RepeatMode;
  sleep: SleepChoice;
  sleepLeft: number | null;
  mode: PlayMode;
  mediaError: string;
};

type Api = Snapshot & {
  playQueue: (queue: Track[], bookId: string, mode: "listen" | "along") => void;
  toggle: () => void;
  pause: () => void;
  seekBy: (seconds: number) => void;
  seekTo: (seconds: number) => void;
  setRate: (rate: number) => void;
  setRepeat: (repeat: RepeatMode) => void;
  setSleep: (sleep: SleepChoice) => void;
  next: () => void;
  prev: () => void;
  stopForReading: () => void;
  dismiss: () => void;
};

const PlayerContext = createContext<Api | null>(null);

function startPlayback(audio: HTMLAudioElement) {
  void audio.play().catch((error: unknown) => {
    if (error instanceof DOMException && error.name === "AbortError") return;
    throw error;
  });
}

export function usePlayer(): Api {
  const value = useContext(PlayerContext);
  if (!value) throw new Error("player missing");
  return value;
}

const RATES = [0.75, 1, 1.25];

function loadRate(): number {
  if (typeof window === "undefined") return 1;
  const value = Number(localStorage.getItem("shelf-rate"));
  return RATES.includes(value) ? value : 1;
}

function loadRepeat(): RepeatMode {
  if (typeof window === "undefined") return "continue";
  const value = localStorage.getItem("shelf-repeat");
  return value === "one" || value === "all" || value === "continue" ? value : "continue";
}

export function PlayerProvider({ children }: { children: React.ReactNode }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const queueRef = useRef<Track[]>([]);
  const indexRef = useRef(0);
  const modeRef = useRef<PlayMode>(null);
  const repeatRef = useRef<RepeatMode>("continue");
  const rateRef = useRef(1);
  const sleepUntilRef = useRef<number | null>(null);
  const sleepModeRef = useRef<SleepChoice>("off");
  const countListen = useRef(false);
  const lastSave = useRef(0);
  const [snap, setSnap] = useState<Snapshot>({
    track: null,
    queue: [],
    playing: false,
    current: 0,
    duration: 0,
    rate: 1,
    repeat: "continue",
    sleep: "off",
    sleepLeft: null,
    mode: null,
    mediaError: "",
  });
  const mediaErrorRef = useRef("");
  const [coverTick, setCoverTick] = useState(0);
  useEffect(() => subscribeCovers(() => setCoverTick((value) => value + 1)), []);
  const blobTried = useRef(new Set<string>());

  const publish = () => {
    const audio = audioRef.current;
    const track = queueRef.current[indexRef.current] ?? null;
    const left = sleepUntilRef.current ? Math.max(0, sleepUntilRef.current - Date.now()) : null;
    setSnap({
      track,
      queue: queueRef.current,
      playing: Boolean(audio && !audio.paused && !audio.ended),
      current: audio?.currentTime || 0,
      duration: Number.isFinite(audio?.duration) ? audio!.duration : 0,
      rate: rateRef.current,
      repeat: repeatRef.current,
      sleep: sleepModeRef.current,
      sleepLeft: left,
      mode: modeRef.current,
      mediaError: mediaErrorRef.current,
    });
  };

  const setMediaError = (message: string) => {
    mediaErrorRef.current = message;
    publish();
  };

  const savePosition = (forceListen = false) => {
    const audio = audioRef.current;
    const track = queueRef.current[indexRef.current];
    if (!audio || !track) return;
    const now = Date.now();
    if (!forceListen && now - lastSave.current < 7000) return;
    lastSave.current = now;
    applyStoredProgress("position", track.bookId, {
      seconds: audio.currentTime,
      audioFileId: track.fileId,
    });
  };

  const playIndex = (index: number, resume: number | null) => {
    const audio = audioRef.current;
    const track = queueRef.current[index];
    if (!audio || !track) return;
    indexRef.current = index;
    audio.playbackRate = rateRef.current;
    const same = audio.dataset.fileId === track.fileId;
    if (!same) {
      setMediaError("");
      audio.dataset.fileId = track.fileId;
      audio.src = track.src;
      const startAt = resume ?? 0;
      countListen.current = startAt < 1.5;
      if (startAt > 1) {
        const seek = () => {
          audio.currentTime = Math.min(startAt, Math.max(0, (audio.duration || startAt) - 0.3));
          audio.removeEventListener("loadedmetadata", seek);
        };
        audio.addEventListener("loadedmetadata", seek);
      }
    } else if (resume !== null && resume < 1) {
      audio.currentTime = 0;
      countListen.current = true;
    }
    startPlayback(audio);
    publish();
  };

  useEffect(() => {
    rateRef.current = loadRate();
    repeatRef.current = loadRepeat();
    const audio = audioRef.current;
    if (!audio) return;
    const onPlay = () => publish();
    const onPause = () => {
      savePosition(true);
      publish();
    };
    const onTime = () => {
      savePosition(false);
      publish();
    };
    const onEnded = () => {
      savePosition(true);
      if (sleepModeRef.current === "book") {
        audio.pause();
        sleepModeRef.current = "off";
        publish();
        return;
      }
      const queue = queueRef.current;
      const index = indexRef.current;
      if (repeatRef.current === "one") {
        audio.currentTime = 0;
        countListen.current = true;
        startPlayback(audio);
        return;
      }
      if (index + 1 < queue.length) {
        playIndex(index + 1, 0);
        return;
      }
      if (repeatRef.current === "all" && queue.length) {
        playIndex(0, 0);
        return;
      }
      publish();
    };
    const onPlaying = () => {
      const track = queueRef.current[indexRef.current];
      if (countListen.current && track) {
        countListen.current = false;
        const key = `counted-listen:${track.bookId}`;
        const prev = Number(sessionStorage.getItem(key) || 0);
        if (Date.now() - prev > 8000) {
          sessionStorage.setItem(key, String(Date.now()));
          applyStoredProgress("listen", track.bookId, { audioFileId: track.fileId });
        }
      }
      publish();
    };
    audio.addEventListener("play", onPlay);
    audio.addEventListener("pause", onPause);
    audio.addEventListener("timeupdate", onTime);
    audio.addEventListener("ended", onEnded);
    audio.addEventListener("playing", onPlaying);
    audio.addEventListener("loadedmetadata", publish);
    const timer = window.setInterval(() => {
      if (sleepUntilRef.current && Date.now() >= sleepUntilRef.current) {
        sleepUntilRef.current = null;
        sleepModeRef.current = "off";
        audio.pause();
      }
      if (audio && !audio.paused) publish();
    }, 1000);
    const onHide = () => savePosition(true);
    window.addEventListener("pagehide", onHide);
    const onError = () => {
      const track = queueRef.current[indexRef.current];
      const node = audioRef.current;
      if (!track || !node) return;
      if (!blobTried.current.has(track.fileId)) {
        blobTried.current.add(track.fileId);
        void fallbackAudioBlob(track.fileId)
          .then((url) => {
            const startAt = node.currentTime || track.resumeSeconds || 0;
            node.src = url;
            node.dataset.fileId = `${track.fileId}:blob`;
            const seek = () => {
              if (startAt > 1) node.currentTime = startAt;
              node.removeEventListener("loadedmetadata", seek);
              startPlayback(node);
            };
            node.addEventListener("loadedmetadata", seek);
            setMediaError("");
          })
          .catch(() => {
            setMediaError("這段朗讀載入失敗。請再按一次播放。若時間仍停在 0:00，請重新整理頁面，讓新的播放程式生效。");
          });
        return;
      }
      setMediaError("這段朗讀載入失敗。請再按一次播放。若時間仍停在 0:00，請重新整理頁面，讓新的播放程式生效。");
    };
    audio.addEventListener("error", onError);
    return () => {
      audio.removeEventListener("play", onPlay);
      audio.removeEventListener("pause", onPause);
      audio.removeEventListener("timeupdate", onTime);
      audio.removeEventListener("ended", onEnded);
      audio.removeEventListener("playing", onPlaying);
      audio.removeEventListener("loadedmetadata", publish);
      window.clearInterval(timer);
      window.removeEventListener("pagehide", onHide);
      audio.removeEventListener("error", onError);
    };
    // The audio element lives for the whole session. Listeners bind once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const track = snap.track;
    const audio = audioRef.current;
    if (!track || !audio || !("mediaSession" in navigator)) return;
    const art = coverForBook(track.bookId) || (track.coverUrl ? new URL(track.coverUrl, window.location.origin).toString() : "");
    navigator.mediaSession.metadata = new MediaMetadata({
      title: track.title,
      artist: "繪本書架",
      album: track.subtitle || "朗讀",
      artwork: art ? [{ src: art, sizes: "240x320", type: art.startsWith("blob:") ? "image/jpeg" : "image/png" }] : [],
    });
    navigator.mediaSession.playbackState = snap.playing ? "playing" : "paused";
    const actions: Array<[MediaSessionAction, MediaSessionActionHandler]> = [
      ["play", () => startPlayback(audio)],
      ["pause", () => audio.pause()],
      ["previoustrack", () => apiRef.current.prev()],
      ["nexttrack", () => apiRef.current.next()],
      ["seekbackward", () => apiRef.current.seekBy(-10)],
      ["seekforward", () => apiRef.current.seekBy(10)],
    ];
    for (const [name, handler] of actions) {
      try {
        navigator.mediaSession.setActionHandler(name, handler);
      } catch {
        /* this browser skips some actions */
      }
    }
    if (Number.isFinite(audio.duration) && audio.duration > 0) {
      try {
        navigator.mediaSession.setPositionState({
          duration: audio.duration,
          playbackRate: audio.playbackRate || 1,
          position: Math.min(audio.currentTime, audio.duration),
        });
      } catch {
        /* ignore invalid position */
      }
    }
  }, [snap.track, snap.playing, snap.current, coverTick]);

  const apiRef = useRef<Api>(null as unknown as Api);
  const api = useMemo<Api>(() => {
    const value: Api = {
      ...snap,
      playQueue: (queue, bookId, mode) => {
        queueRef.current = queue;
        modeRef.current = mode;
        const index = Math.max(0, queue.findIndex((item) => item.bookId === bookId));
        const track = queue[index];
        const audio = audioRef.current;
        if (!track || !audio) return;
        if (audio.dataset.fileId === track.fileId) {
          startPlayback(audio);
          publish();
          return;
        }
        playIndex(index, track.resumeSeconds);
      },
      toggle: () => {
        const audio = audioRef.current;
        if (!audio) return;
        if (audio.paused) startPlayback(audio);
        else audio.pause();
      },
      pause: () => audioRef.current?.pause(),
      seekBy: (seconds) => {
        const audio = audioRef.current;
        if (!audio) return;
        const next = Math.min(Math.max(0, (audio.currentTime || 0) + seconds), Number.isFinite(audio.duration) ? audio.duration : 10 ** 6);
        audio.currentTime = next;
        if (next < 1.5) countListen.current = true;
        publish();
      },
      seekTo: (seconds) => {
        const audio = audioRef.current;
        if (!audio) return;
        audio.currentTime = Math.max(0, seconds);
        if (seconds < 1.5) countListen.current = true;
        publish();
      },
      setRate: (rate) => {
        rateRef.current = rate;
        if (audioRef.current) audioRef.current.playbackRate = rate;
        localStorage.setItem("shelf-rate", String(rate));
        publish();
      },
      setRepeat: (repeat) => {
        repeatRef.current = repeat;
        localStorage.setItem("shelf-repeat", repeat);
        publish();
      },
      setSleep: (sleep) => {
        sleepModeRef.current = sleep;
        sleepUntilRef.current = sleep === "10" || sleep === "20" || sleep === "30" ? Date.now() + Number(sleep) * 60 * 1000 : null;
        publish();
      },
      next: () => {
        const queue = queueRef.current;
        const index = indexRef.current;
        if (index + 1 < queue.length) playIndex(index + 1, 0);
        else if (repeatRef.current === "all" && queue.length) playIndex(0, 0);
      },
      prev: () => {
        const audio = audioRef.current;
        if (audio && audio.currentTime > 3) {
          audio.currentTime = 0;
          publish();
          return;
        }
        const index = indexRef.current;
        if (index > 0) playIndex(index - 1, 0);
      },
      stopForReading: () => {
        audioRef.current?.pause();
        modeRef.current = "read";
        publish();
      },
      dismiss: () => {
        const audio = audioRef.current;
        if (audio) {
          audio.pause();
          audio.removeAttribute("src");
          audio.load();
          delete audio.dataset.fileId;
        }
        queueRef.current = [];
        indexRef.current = 0;
        modeRef.current = null;
        mediaErrorRef.current = "";
        if ("mediaSession" in navigator) {
          navigator.mediaSession.metadata = null;
          navigator.mediaSession.playbackState = "none";
          for (const name of ["play", "pause", "previoustrack", "nexttrack", "seekbackward", "seekforward"] as const) {
            try {
              navigator.mediaSession.setActionHandler(name, null);
            } catch {
              /* this browser skips some actions */
            }
          }
        }
        publish();
      },
    };
    apiRef.current = value;
    return value;
  }, [snap]);

  return (
    <PlayerContext.Provider value={api}>
      {children}
      <audio
        ref={(node) => {
          audioRef.current = node;
          if (node) node.setAttribute("referrerpolicy", "no-referrer");
        }}
        preload="metadata"
        playsInline
        className="audio-hidden"
      />
      <MiniPlayer />
    </PlayerContext.Provider>
  );
}

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const whole = Math.floor(seconds);
  const m = Math.floor(whole / 60);
  const s = whole % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function MiniPlayer() {
  const player = usePlayer();
  const pathname = usePathname();
  const router = useRouter();
  const [more, setMore] = useState(false);
  const visible = Boolean(player.track) && player.mode !== "read" && !pathname.startsWith("/listen");
  const miniRef = useRef<HTMLDivElement>(null);
  const bookId = player.track?.bookId ?? "";
  const [cover, setCover] = useState(() => coverForBook(bookId));
  useEffect(() => {
    setCover(coverForBook(bookId));
    return subscribeCovers(() => setCover(coverForBook(bookId)));
  }, [bookId]);
  useEffect(() => {
    if (!visible) {
      delete document.documentElement.dataset.player;
      document.documentElement.style.removeProperty("--mini-space");
      return;
    }
    const node = miniRef.current;
    const apply = () => {
      if (!node) return;
      const top = node.getBoundingClientRect().top;
      document.documentElement.style.setProperty("--mini-space", `${Math.ceil(window.innerHeight - top + 8)}px`);
    };
    document.documentElement.dataset.player = "on";
    apply();
    const observer = new ResizeObserver(apply);
    if (node) observer.observe(node);
    window.addEventListener("resize", apply);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", apply);
      delete document.documentElement.dataset.player;
      document.documentElement.style.removeProperty("--mini-space");
    };
  }, [visible, more, player.current, player.mediaError]);
  if (!visible || !player.track) return null;
  const track = player.track;
  return (
    <div className={`mini ${more ? "open" : ""}`} ref={miniRef}>
      <button className="mini-main" onClick={() => router.push(`/listen/${encodeURIComponent(track.bookId)}`)} aria-label="打開聽故事">
        {cover ? <img src={cover} alt="" /> : <span className="mini-fallback" />}
        <span>
          <strong>{track.title}</strong>
          <small>
            {formatTime(player.current)} / {formatTime(player.duration)}
            {player.sleepLeft !== null ? ` · 剩餘 ${Math.ceil(player.sleepLeft / 60000)} 分鐘` : ""}
            {player.mediaError ? ` · ${player.mediaError}` : ""}
          </small>
        </span>
      </button>
      <div className="mini-controls">
        <button onClick={() => player.seekBy(-10)} aria-label="倒退 10 秒">−10</button>
        <button className="mini-play" onClick={player.toggle} aria-label={player.playing ? "暫停" : "播放"}>
          {player.playing ? "暫停" : "播放"}
        </button>
        <button onClick={() => player.seekBy(10)} aria-label="前進 10 秒">+10</button>
        <button onClick={() => setMore((value) => !value)} aria-expanded={more} aria-label="速度、重複和睡眠定時">
          {more ? "收合" : "更多"}
        </button>
        <button onClick={player.dismiss} aria-label="✕ 關閉">✕ 關閉</button>
      </div>
      {more ? (
        <div className="mini-more">
          <RateRepeatSleep />
        </div>
      ) : null}
    </div>
  );
}

export function RateRepeatSleep() {
  const player = usePlayer();
  return (
    <div className="tune">
      <div>
        <span>速度</span>
        <div className="seg">
          {[0.75, 1, 1.25].map((rate) => (
            <button key={rate} className={player.rate === rate ? "on" : ""} onClick={() => player.setRate(rate)}>
              {rate === 1 ? "1x" : `${rate}x`}
            </button>
          ))}
        </div>
      </div>
      <div>
        <span>播完之後</span>
        <div className="seg">
          <button className={player.repeat === "continue" ? "on" : ""} onClick={() => player.setRepeat("continue")}>接著播</button>
          <button className={player.repeat === "one" ? "on" : ""} onClick={() => player.setRepeat("one")}>重複這一本</button>
          <button className={player.repeat === "all" ? "on" : ""} onClick={() => player.setRepeat("all")}>整份清單</button>
        </div>
      </div>
      <div>
        <span>睡眠定時</span>
        <div className="seg">
          {(["off", "10", "20", "30", "book"] as const).map((choice) => (
            <button key={choice} className={player.sleep === choice ? "on" : ""} onClick={() => player.setSleep(choice)}>
              {choice === "off" ? "關" : choice === "book" ? "這本播完" : `${choice} 分`}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export function formatClock(seconds: number): string {
  return formatTime(seconds);
}
