"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { clientIdReady } from "@/lib/config";
import { buildCatalog, presentShelves, readCatalogCache, writeCatalogCache, type StoredCatalog } from "@/lib/catalog";
import { createGoogleDrive, createSampleDrive, type DriveClient } from "@/lib/drive";
import { getAccessToken, publishAccessToken, requestAccessToken, restoreAccessToken, revokeAccessToken, tokenExpiresAt } from "@/lib/google-auth";
import { applyStoredProgress, getProgressMap, hydrateProgress, subscribeProgress } from "@/lib/progress-store";
import type { HomeData, Progress } from "./model";

type Status = "booting" | "signin" | "ready" | "error";

type ShelfApi = {
  status: Status;
  home: HomeData | null;
  progress: Record<string, Progress>;
  syncNote: string;
  error: string;
  email: string | null;
  clientIdOk: boolean;
  demo: boolean;
  signInGoogle: () => Promise<void>;
  enterDemo: () => Promise<void>;
  signOut: () => void;
  applyProgress: typeof applyStoredProgress;
};

const ShelfContext = createContext<ShelfApi | null>(null);

export function useShelf(): ShelfApi {
  const value = useContext(ShelfContext);
  if (!value) throw new Error("shelf missing");
  return value;
}

export function ShelfProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<Status>("booting");
  const [catalog, setCatalog] = useState<StoredCatalog | null>(null);
  const [client, setClient] = useState<DriveClient | null>(null);
  const [progress, setProgress] = useState<Record<string, Progress>>({});
  const [syncNote, setSyncNote] = useState("");
  const [error, setError] = useState("");
  const [email, setEmail] = useState<string | null>(null);
  const [demo, setDemo] = useState(false);
  const [tokenTick, setTokenTick] = useState(0);

  useEffect(() => subscribeProgress(() => setProgress({ ...getProgressMap() })), []);

  async function open(next: DriveClient) {
    setClient(next);
    setDemo(next.kind === "sample");
    setError("");
    sessionStorage.setItem("shelf-mode", next.kind);
    const cached = await readCatalogCache(next.kind);
    if (cached) {
      setCatalog(cached);
      setStatus("ready");
    } else {
      setStatus("ready");
    }
    await hydrateProgress(next);
    setProgress({ ...getProgressMap() });
    try {
      const fresh = await buildCatalog(next, (partial, note) => {
        setCatalog(partial);
        setSyncNote(note);
        setStatus("ready");
      });
      setCatalog(fresh);
      setSyncNote("");
      await writeCatalogCache(fresh);
      if (next.kind === "drive") {
        const about = await fetch("https://www.googleapis.com/drive/v3/about?fields=user/emailAddress", {
          headers: { authorization: `Bearer ${getAccessToken()}` },
        });
        if (about.ok) {
          const json = (await about.json()) as { user?: { emailAddress?: string } };
          setEmail(json.user?.emailAddress ?? null);
        }
      } else {
        setEmail(null);
      }
    } catch {
      setError(cached ? "書單沒有更新完成，先顯示上次的書架。" : "書單讀取失敗，請再試一次。");
      if (!cached) setStatus("error");
    }
  }

  useEffect(() => {
    const mode = sessionStorage.getItem("shelf-mode");
    if (new URLSearchParams(window.location.search).get("mock") === "1") sessionStorage.setItem("shelf-mock", "1");
    if (mode === "sample") {
      void open(createSampleDrive());
      return;
    }
    if (mode === "drive") {
      const saved = restoreAccessToken();
      if (saved) {
        publishAccessToken(saved);
        setTokenTick((value) => value + 1);
        void open(createGoogleDrive(() => getAccessToken()));
        return;
      }
      if (clientIdReady()) {
        void requestAccessToken("")
          .then((token) => {
            if (!token) {
              setStatus("signin");
              setError("登入過期了，請再按一次。");
              return;
            }
            setTokenTick((value) => value + 1);
            return open(createGoogleDrive(() => getAccessToken()));
          })
          .catch(() => {
            setStatus("signin");
            setError("Google 登入元件沒有載入。");
          });
        return;
      }
    }
    setStatus("signin");
    // open is stable enough for the first mount; later calls come from buttons.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!client || client.kind !== "drive") return;
    const token = getAccessToken();
    if (!token) return;
    const delay = Math.max(15_000, tokenExpiresAt() - Date.now() - 60_000);
    const timer = window.setTimeout(() => {
      void requestAccessToken("")
        .then((next) => {
          if (!next) {
            setError("登入過期了，請再按一次。");
            setStatus("signin");
            return;
          }
          setTokenTick((value) => value + 1);
        })
        .catch(() => setError("登入過期了，請再按一次。"));
    }, delay);
    return () => window.clearTimeout(timer);
  }, [client, tokenTick]);

  const home = useMemo<HomeData | null>(() => {
    if (!catalog || !client) return null;
    return {
      source: catalog.source,
      liaoMayHaveMore: catalog.liaoMayHaveMore,
      needsSync: false,
      updatedAt: catalog.updatedAt,
      viewerName: demo ? "" : email || "Google",
      shelves: presentShelves(catalog, client),
      progress,
    };
  }, [catalog, client, progress, demo, email, tokenTick]);

  const api = useMemo<ShelfApi>(
    () => ({
      status,
      home,
      progress,
      syncNote,
      error,
      email,
      clientIdOk: clientIdReady(),
      demo,
      signInGoogle: async () => {
        setError("");
        try {
          const token = await requestAccessToken("consent");
          if (!token) {
            setError("沒有完成 Google 登入。");
            setStatus("signin");
            return;
          }
          setTokenTick((value) => value + 1);
          await open(createGoogleDrive(() => getAccessToken()));
        } catch {
          setError("Google 登入元件沒有載入。請檢查網路後再試。");
          setStatus("signin");
        }
      },
      enterDemo: async () => {
        await open(createSampleDrive());
      },
      signOut: () => {
        revokeAccessToken();
        sessionStorage.removeItem("shelf-mode");
        setCatalog(null);
        setClient(null);
        setDemo(false);
        setEmail(null);
        setSyncNote("");
        setStatus("signin");
      },
      applyProgress: applyStoredProgress,
    }),
    [status, home, progress, syncNote, error, email, demo],
  );

  return <ShelfContext.Provider value={api}>{children}</ShelfContext.Provider>;
}
