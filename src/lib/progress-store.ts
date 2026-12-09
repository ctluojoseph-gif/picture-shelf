import type { DriveClient } from "./drive";
import type { Progress } from "@/components/model";

type FileShape = { version: 1; books: Record<string, Progress> };

const LOCAL_KEY = "picture-shelf-progress";
let map: Record<string, Progress> = {};
let client: DriveClient | null = null;
let timer: number | null = null;
const listeners = new Set<() => void>();

function empty(bookId: string): Progress {
  return {
    bookId,
    readCount: 0,
    listenCount: 0,
    favorite: false,
    lastPage: 1,
    audioSeconds: 0,
    audioFileId: null,
    updatedAt: null,
  };
}

function notify() {
  listeners.forEach((listener) => listener());
}

function readLocal(): Record<string, Progress> {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as FileShape;
    return parsed?.books && typeof parsed.books === "object" ? parsed.books : {};
  } catch {
    return {};
  }
}

function writeLocal() {
  localStorage.setItem(LOCAL_KEY, JSON.stringify({ version: 1, books: map } satisfies FileShape));
}

export function getProgressMap(): Record<string, Progress> {
  return map;
}

export function subscribeProgress(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function newer(left: Progress | undefined, right: Progress | undefined): Progress | undefined {
  if (!left) return right;
  if (!right) return left;
  return (left.updatedAt ?? "") >= (right.updatedAt ?? "") ? left : right;
}

function merge(local: Record<string, Progress>, remote: Record<string, Progress>): Record<string, Progress> {
  const ids = new Set([...Object.keys(local), ...Object.keys(remote)]);
  const next: Record<string, Progress> = {};
  for (const id of ids) {
    const picked = newer(local[id], remote[id]);
    if (picked) next[id] = picked;
  }
  return next;
}

function parseFile(raw: string | null): Record<string, Progress> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as FileShape;
    return parsed?.books && typeof parsed.books === "object" ? parsed.books : {};
  } catch {
    return {};
  }
}

function scheduleWrite() {
  if (!client) return;
  if (timer) window.clearTimeout(timer);
  const target = client;
  timer = window.setTimeout(() => {
    timer = null;
    void target.writeProgress(JSON.stringify({ version: 1, books: map })).catch(() => undefined);
  }, 400);
}

export async function hydrateProgress(next: DriveClient): Promise<void> {
  client = next;
  const local = readLocal();
  map = local;
  notify();
  try {
    const remote = parseFile(await next.readProgress());
    const merged = merge(local, remote);
    map = merged;
    writeLocal();
    notify();
    const localWins = Object.keys(local).some((id) => newer(local[id], remote[id]) === local[id] && local[id]?.updatedAt !== remote[id]?.updatedAt);
    if (localWins || Object.keys(local).length > Object.keys(remote).length) {
      await next.writeProgress(JSON.stringify({ version: 1, books: map }));
    }
  } catch {
    /* offline: the local cache still restores this device */
  }
}

export function applyStoredProgress(
  op: "favorite" | "read" | "listen" | "position",
  bookId: string,
  input: { favorite?: boolean; page?: number; seconds?: number; audioFileId?: string | null } = {},
) {
  const prev = map[bookId] ?? empty(bookId);
  const next: Progress = { ...prev, bookId, updatedAt: new Date().toISOString() };
  if (op === "favorite") next.favorite = Boolean(input.favorite);
  if (op === "read") {
    next.readCount = prev.readCount + 1;
    if (input.page) next.lastPage = input.page;
  }
  if (op === "listen") {
    next.listenCount = prev.listenCount + 1;
    if (input.audioFileId) next.audioFileId = input.audioFileId;
  }
  if (op === "position") {
    if (typeof input.page === "number" && Number.isFinite(input.page)) next.lastPage = Math.max(1, Math.round(input.page));
    if (typeof input.seconds === "number" && Number.isFinite(input.seconds)) next.audioSeconds = Math.max(0, input.seconds);
    if (input.audioFileId) next.audioFileId = input.audioFileId;
  }
  map = { ...map, [bookId]: next };
  writeLocal();
  notify();
  scheduleWrite();
}
