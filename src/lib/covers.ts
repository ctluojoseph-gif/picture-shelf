import { loadPdf } from "./pdf";
import { getAccessToken } from "./google-auth";
import type { PresentedFile } from "@/components/model";

const CACHE = "picture-shelf-covers-v1";
const memory = new Map<string, string>();
const listeners = new Set<() => void>();

export function coverForBook(bookId: string): string | null {
  return memory.get(bookId) ?? null;
}

export function subscribeCovers(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function remember(bookId: string, url: string) {
  memory.set(bookId, url);
  listeners.forEach((listener) => listener());
}

export function upscaleThumb(url: string): string {
  if (/=s\d+/.test(url)) return url.replace(/=s\d+/, "=s800");
  if (url.includes("googleusercontent.com") && !url.includes("=")) return `${url}=s800`;
  return url;
}

async function readCache(fileId: string): Promise<Blob | null> {
  try {
    if (typeof caches === "undefined") return await readIdb(fileId);
    const cache = await caches.open(CACHE);
    const hit = await cache.match(cacheKey(fileId));
    if (hit) return hit.blob();
  } catch {
    return readIdb(fileId);
  }
  return readIdb(fileId);
}

async function writeCache(fileId: string, blob: Blob): Promise<void> {
  try {
    if (typeof caches !== "undefined") {
      const cache = await caches.open(CACHE);
      await cache.put(cacheKey(fileId), new Response(blob, { headers: { "content-type": blob.type || "image/png" } }));
      return;
    }
  } catch {
    /* fall through to IndexedDB */
  }
  await writeIdb(fileId, blob);
}

function cacheKey(fileId: string): string {
  return `/picture-shelf/covers-cache/${encodeURIComponent(fileId)}`;
}

export async function loadCover(bookId: string, file: PresentedFile): Promise<string | null> {
  const known = memory.get(bookId);
  if (known) return known;
  const cached = await readCache(file.id);
  if (cached) {
    const url = URL.createObjectURL(cached);
    remember(bookId, url);
    return url;
  }
  const blob = (await thumbBlob(file)) ?? (await pdfBlob(file));
  if (!blob) return null;
  await writeCache(file.id, blob);
  const url = URL.createObjectURL(blob);
  remember(bookId, url);
  return url;
}

async function thumbBlob(file: PresentedFile): Promise<Blob | null> {
  if (!file.thumbnailLink) return null;
  try {
    const url = upscaleThumb(file.thumbnailLink);
    const headers = new Headers();
    const token = getAccessToken();
    if (token && !url.startsWith("/")) headers.set("authorization", `Bearer ${token}`);
    const response = await fetch(url, { headers });
    if (!response.ok) return null;
    const type = response.headers.get("content-type") || "";
    if (type && !type.startsWith("image/")) return null;
    return response.blob();
  } catch {
    return null;
  }
}

async function pdfBlob(file: PresentedFile): Promise<Blob | null> {
  return withSlot(async () => {
    const doc = await loadPdf(file.url, file.httpHeaders);
    try {
      const page = await doc.getPage(1);
      const base = page.getViewport({ scale: 1 });
      const scale = 240 / base.width;
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      const context = canvas.getContext("2d");
      if (!context) return null;
      await page.render({ canvasContext: context, viewport }).promise;
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.82));
      return blob;
    } finally {
      await doc.destroy().catch(() => undefined);
    }
  });
}

let active = 0;
const waiting: Array<() => void> = [];

function withSlot<T>(run: () => Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const start = () => {
      active += 1;
      run().then(resolve, reject).finally(() => {
        active -= 1;
        waiting.shift()?.();
      });
    };
    if (active < 2) start();
    else waiting.push(start);
  });
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("picture-shelf", 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains("kv")) request.result.createObjectStore("kv");
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function readIdb(fileId: string): Promise<Blob | null> {
  try {
    const db = await openDb();
    const value = await new Promise<Blob | undefined>((resolve, reject) => {
      const request = db.transaction("kv", "readonly").objectStore("kv").get(`cover:${fileId}`);
      request.onsuccess = () => resolve(request.result as Blob | undefined);
      request.onerror = () => reject(request.error);
    });
    return value ?? null;
  } catch {
    return null;
  }
}

async function writeIdb(fileId: string, blob: Blob): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction("kv", "readwrite");
      tx.objectStore("kv").put(blob, `cover:${fileId}`);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    /* a missed cache only makes the next visit slower */
  }
}
