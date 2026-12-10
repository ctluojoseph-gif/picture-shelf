import {
  SHELVES,
  classifyFile,
  compareBooks,
  parseFolderName,
  preferConvertedMedia,
  presentBook,
  roleFromFolderName,
  type Book,
  type MediaFile,
} from "./books";
import { type DriveClient, type DriveFile } from "./drive";
import type { PresentedBook } from "@/components/model";

const FOLDER = "application/vnd.google-apps.folder";

export type StoredCatalog = {
  source: "sample" | "drive";
  books: Book[];
  liaoMayHaveMore: boolean;
  updatedAt: string;
};

async function listAll(client: DriveClient, parentId: string): Promise<{ files: DriveFile[]; capped: boolean }> {
  const files: DriveFile[] = [];
  let pageToken = "";
  for (let page = 0; page < 40; page += 1) {
    const result = await client.listChildren(parentId, pageToken || undefined);
    files.push(...result.files);
    if (!result.nextPageToken) return { files, capped: false };
    pageToken = result.nextPageToken;
  }
  return { files, capped: true };
}

function toMedia(file: DriveFile, role: MediaFile["role"]): MediaFile {
  return {
    id: file.id,
    name: file.name,
    mimeType: file.mimeType,
    size: file.size ? Number(file.size) : null,
    modifiedTime: file.modifiedTime ?? null,
    role,
    thumbnailLink: file.thumbnailLink,
  };
}

async function scanBook(client: DriveClient, folderId: string): Promise<MediaFile[]> {
  const { files: children } = await listAll(client, folderId);
  const files: MediaFile[] = [];
  for (const child of children) {
    if (child.mimeType === FOLDER) {
      const folderRole = roleFromFolderName(child.name);
      const inner = await listAll(client, child.id);
      for (const file of inner.files) {
        if (file.mimeType === FOLDER) continue;
        const role = classifyFile(file.name, file.mimeType, folderRole);
        if (role !== "other") files.push(toMedia(file, role));
      }
      continue;
    }
    const role = classifyFile(child.name, child.mimeType, null);
    if (role !== "other") files.push(toMedia(child, role));
  }
  return preferConvertedMedia(files);
}

export async function buildCatalog(
  client: DriveClient,
  onPartial?: (catalog: StoredCatalog, note: string) => void,
): Promise<StoredCatalog> {
  const books: Book[] = [];
  let liaoMayHaveMore = false;
  for (const shelf of SHELVES) {
    const listed = await listAll(client, shelf.rootId);
    if (shelf.id === "liao" && listed.capped) liaoMayHaveMore = true;
    for (const child of listed.files) {
      if (child.mimeType !== FOLDER) continue;
      const parsed = parseFolderName(child.name);
      books.push({
        id: child.id,
        shelfId: shelf.id,
        order: parsed.order,
        label: parsed.label,
        title: parsed.title,
        folderName: child.name,
        intro: parsed.intro,
        scanned: false,
        files: [],
      });
    }
  }
  books.sort(compareBooks);
  const publish = (note: string) => {
    onPartial?.(
      { source: client.kind, books: books.map((book) => ({ ...book, files: [...book.files] })), liaoMayHaveMore, updatedAt: new Date().toISOString() },
      note,
    );
  };
  publish(`已找到 ${books.length} 本，正在讀取檔案…`);
  for (let index = 0; index < books.length; index += 4) {
    const batch = books.slice(index, index + 4);
    await Promise.all(
      batch.map(async (book) => {
        book.files = await scanBook(client, book.id);
        book.scanned = true;
      }),
    );
    publish(`已讀取 ${Math.min(index + batch.length, books.length)} / ${books.length} 本`);
  }
  return { source: client.kind, books, liaoMayHaveMore, updatedAt: new Date().toISOString() };
}

export function presentShelves(catalog: StoredCatalog, client: DriveClient): { id: "liao" | "more"; title: string; blurb: string; books: PresentedBook[] }[] {
  return SHELVES.map((shelf) => ({
    id: shelf.id,
    title: shelf.title,
    blurb: shelf.blurb,
    books: catalog.books
      .filter((book) => book.shelfId === shelf.id)
      .map((book) =>
        presentBook(
          book,
          (file) => (file.role === "book" || file.role === "worksheet" ? client.pdfRequest(file.id) : { url: client.mediaUrl(file.id) }),
          null,
        ),
      ),
  }));
}

const memory = new Map<string, StoredCatalog>();

const CATALOG_CACHE_VERSION = "v2";

function cacheKey(source: StoredCatalog["source"]): string {
  return `picture-shelf-catalog-${CATALOG_CACHE_VERSION}-${source}`;
}

export async function readCatalogCache(source: StoredCatalog["source"]): Promise<StoredCatalog | null> {
  if (memory.has(source)) return memory.get(source) ?? null;
  try {
    const db = await openDb();
    const stored = await idbGet<StoredCatalog>(db, cacheKey(source));
    if (stored?.books) {
      memory.set(source, stored);
      return stored;
    }
  } catch {
    /* IndexedDB can be blocked; localStorage is the other copy */
  }
  try {
    const raw = localStorage.getItem(cacheKey(source));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredCatalog;
    if (!parsed?.books) return null;
    memory.set(source, parsed);
    return parsed;
  } catch {
    return null;
  }
}

export async function writeCatalogCache(catalog: StoredCatalog): Promise<void> {
  memory.set(catalog.source, catalog);
  try {
    localStorage.setItem(cacheKey(catalog.source), JSON.stringify(catalog));
  } catch {
    /* quota: IndexedDB still holds it */
  }
  try {
    const db = await openDb();
    await idbSet(db, cacheKey(catalog.source), catalog);
  } catch {
    /* ignore */
  }
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("picture-shelf", 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("kv")) db.createObjectStore("kv");
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function idbGet<T>(db: IDBDatabase, key: string): Promise<T | undefined> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction("kv", "readonly");
    const request = tx.objectStore("kv").get(key);
    request.onsuccess = () => resolve(request.result as T | undefined);
    request.onerror = () => reject(request.error);
  });
}

function idbSet(db: IDBDatabase, key: string, value: unknown): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction("kv", "readwrite");
    tx.objectStore("kv").put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
