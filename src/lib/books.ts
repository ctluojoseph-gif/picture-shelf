import folderA from "../../data/folder-a.json";
import folderB from "../../data/folder-b.json";

export type Role = "book" | "audio" | "worksheet" | "video" | "other";
export type ShelfId = "liao" | "more";

export type MediaFile = {
  id: string;
  name: string;
  mimeType: string;
  size: number | null;
  modifiedTime: string | null;
  role: Role;
  thumbnailLink?: string;
};

export type Book = {
  id: string;
  shelfId: ShelfId;
  order: number;
  label: string;
  title: string;
  folderName: string;
  intro: boolean;
  scanned: boolean;
  files: MediaFile[];
};

export type Shelf = {
  id: ShelfId;
  rootId: string;
  title: string;
  blurb: string;
};

export const SHELVES: Shelf[] = [
  {
    id: "liao",
    rootId: "1zezxaiVMWuMYAShmAHfqisCe_CCPLDii",
    title: "廖彩杏書單",
    blurb: "依編號，一週一本",
  },
  {
    id: "more",
    rootId: "1IOWFUBWGZbGWLPitusldIzOwhLvrb9Op",
    title: "延伸書單",
    blurb: "第二個雲端硬碟資料夾",
  },
];

const WORKSHEET = /學習單|工作紙|worksheet|work[\s_-]?sheet|activity sheet|練習|作業/i;

export function roleFromFolderName(name: string): Role | null {
  const trimmed = name.trim();
  if (/^01\b/.test(trimmed) || /繪本/.test(trimmed)) return "book";
  if (/^02\b/.test(trimmed) || /音檔|音頻|朗讀/.test(trimmed)) return "audio";
  if (/^03\b/.test(trimmed) || /學習單|工作紙/.test(trimmed)) return "worksheet";
  if (/^04\b/.test(trimmed) || /影片/.test(trimmed)) return "video";
  return null;
}

const BAD_VIDEO_MIME = /flv|x-ms-wmv|x-msvideo|realvideo|realmedia|x-pn-realmedia/i;
const BAD_AUDIO_MIME = /x-ms-wma|realaudio|x-pn-realaudio|vnd\.rn-realaudio/i;
const PLAYABLE_MARK = /\s*[（(]可播放[）)]$/;

function fileParts(name: string): { key: string; ext: string; converted: boolean; display: string } {
  const trimmed = name.trim();
  const extMatch = /\.([A-Za-z0-9]{1,8})$/.exec(trimmed);
  const ext = (extMatch?.[1] || "").toLowerCase();
  let stem = (ext ? trimmed.slice(0, -(ext.length + 1)) : trimmed).trim();
  const converted = PLAYABLE_MARK.test(stem);
  if (converted) stem = stem.replace(PLAYABLE_MARK, "").trim();
  return { key: stem.toLowerCase(), ext, converted, display: converted && ext ? `${stem}.${ext}` : converted ? stem : trimmed };
}

export function preferConvertedMedia<T extends { name: string; mimeType?: string; role: Role }>(files: T[]): T[] {
  const parsed = files.map((file) => ({ file, ...fileParts(file.name) }));
  const isMedia = (role: Role) => role === "audio" || role === "video";
  const convertedKeys = new Set(parsed.filter((item) => item.converted && isMedia(item.file.role)).map((item) => item.key));
  const mp3Keys = new Set(
    parsed
      .filter((item) => isMedia(item.file.role) && (item.ext === "mp3" || (item.file.mimeType || "").toLowerCase() === "audio/mpeg"))
      .map((item) => item.key),
  );
  const kept: T[] = [];
  for (const item of parsed) {
    const mime = (item.file.mimeType || "").toLowerCase();
    const wma = item.ext === "wma" || /x-ms-wma/.test(mime);
    if (isMedia(item.file.role) && !item.converted && convertedKeys.has(item.key)) continue;
    if (isMedia(item.file.role) && wma && mp3Keys.has(item.key)) continue;
    kept.push(item.converted ? { ...item.file, name: item.display } : item.file);
  }
  return kept;
}

export function classifyFile(name: string, mimeType: string, folderRole: Role | null): Role {
  const mime = (mimeType || "").toLowerCase();
  const ext = (name.match(/\.([a-z0-9]{1,8})$/i)?.[1] || "").toLowerCase();
  const badVideo = BAD_VIDEO_MIME.test(mime);
  const badAudio = BAD_AUDIO_MIME.test(mime);
  if (folderRole === "audio" && !badVideo) {
    const audioLike = badAudio || mime.startsWith("audio/") || mime === "video/mp4" || mime === "audio/mp4" || ["mp3", "m4a", "m4b", "aac", "wav", "ogg", "opus", "flac", "wma", "mp4", "m4v"].includes(ext);
    if (audioLike) return "audio";
  }
  if (mime.startsWith("video/") || badVideo || /^(mp4|m4v|mov|webm|wmv|avi|flv|rm|rmvb|mpg|mpeg|qt|mkv)$/.test(ext)) return "video";
  if (mime.startsWith("audio/") || badAudio || /^(mp3|m4a|m4b|wav|aac|ogg|opus|flac|wma|ra|ram|asf|aiff|aif|mid|midi)$/.test(ext)) return "audio";
  const pdf = mime === "application/pdf" || mime === "application/x-pdf" || /\.pdf$/i.test(name);
  if (pdf) {
    if (WORKSHEET.test(name) || folderRole === "worksheet") return "worksheet";
    if (folderRole === "book" || folderRole === null) return "book";
    return "other";
  }
  if (folderRole === "worksheet" && /\.(png|jpe?g|webp)$/i.test(name)) return "worksheet";
  return "other";
}

export function parseFolderName(name: string): { order: number; label: string; title: string; intro: boolean } {
  const match = name.match(/^(\d+)\s*[-–.]?\s*(.*)$/);
  if (!match) {
    return { order: 9999, label: "", title: name.trim(), intro: /先看這個/.test(name) };
  }
  const label = match[1];
  const order = Number(label);
  let title = match[2].trim().replace(/^[-–.]\s*/, "");
  if (!title) title = name.trim();
  const intro = order === 0 || /先看這個/.test(name);
  if (intro && /先看這個/.test(title)) title = "先看這個";
  return { order, label, title, intro };
}

export function pickPrimaryBook(files: MediaFile[], title: string): MediaFile | null {
  const books = files.filter((file) => file.role === "book");
  if (books.length === 0) return null;
  const norm = (value: string) => value.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]/g, "");
  const wanted = norm(title);
  if (wanted.length > 4) {
    const titled = books.find((file) => {
      const name = norm(file.name);
      return name.includes(wanted.slice(0, Math.min(wanted.length, 18)));
    });
    if (titled) return titled;
  }
  return [...books].sort((a, b) => (b.size ?? 0) - (a.size ?? 0))[0];
}

type ListingFile = { id: string; name: string; mimeType: string };

function sampleBook(shelfId: ShelfId, file: ListingFile): Book {
  const parsed = parseFolderName(file.name);
  return {
    id: file.id,
    shelfId,
    order: parsed.order,
    label: parsed.label,
    title: parsed.title,
    folderName: file.name,
    intro: parsed.intro,
    scanned: true,
    files: [
      {
        id: `sbook-${file.id}`,
        name: `${parsed.title}.pdf`,
        mimeType: "application/pdf",
        size: null,
        modifiedTime: null,
        role: "book",
      },
      {
        id: `saudio-${file.id}`,
        name: `${parsed.title} read aloud.mp3`,
        mimeType: "audio/wav",
        size: null,
        modifiedTime: null,
        role: "audio",
      },
      {
        id: `ssheet-${file.id}`,
        name: `${parsed.title} worksheet.pdf`,
        mimeType: "application/pdf",
        size: null,
        modifiedTime: null,
        role: "worksheet",
      },
      {
        id: `svideo-${file.id}`,
        name: `${parsed.title}.mp4`,
        mimeType: "video/mp4",
        size: null,
        modifiedTime: null,
        role: "video",
      },
    ],
  };
}

export type Catalog = {
  source: "sample" | "drive";
  books: Book[];
  liaoMayHaveMore: boolean;
  rootsListed: boolean;
  updatedAt: string | null;
};

export function sampleCatalog(): Catalog {
  const liao = (folderA.files as ListingFile[]).map((file) => sampleBook("liao", file));
  const more = (folderB.files as ListingFile[]).map((file) => sampleBook("more", file));
  const books = [...liao, ...more].sort(compareBooks);
  return {
    source: "sample",
    books,
    liaoMayHaveMore: Boolean((folderA as { nextPageToken?: string }).nextPageToken),
    rootsListed: true,
    updatedAt: null,
  };
}

export function compareBooks(a: Book, b: Book): number {
  if (a.shelfId !== b.shelfId) return a.shelfId === "liao" ? -1 : 1;
  if (a.order !== b.order) return a.order - b.order;
  return a.folderName.localeCompare(b.folderName);
}

export function findBook(catalog: Catalog, id: string): Book | undefined {
  return catalog.books.find((book) => book.id === id);
}

export function findFile(catalog: Catalog, fileId: string): { book: Book; file: MediaFile } | undefined {
  for (const book of catalog.books) {
    const file = book.files.find((item) => item.id === fileId);
    if (file) return { book, file };
  }
  return undefined;
}

export function isSampleFileId(fileId: string): boolean {
  return /^(sbook|saudio|ssheet|svideo)-[A-Za-z0-9_-]+$/.test(fileId);
}

export function isDriveId(fileId: string): boolean {
  return /^[A-Za-z0-9_-]{10,80}$/.test(fileId);
}

export type ProgressRow = {
  bookId: string;
  readCount: number;
  listenCount: number;
  favorite: boolean;
  lastPage: number;
  audioSeconds: number;
  audioFileId: string | null;
  updatedAt: string | null;
};

export type PresentedFile = MediaFile & { url: string; httpHeaders?: Record<string, string> };

export type PresentedBook = {
  id: string;
  shelfId: ShelfId;
  order: number;
  label: string;
  title: string;
  folderName: string;
  intro: boolean;
  scanned: boolean;
  coverUrl: string | null;
  folderUrl: string;
  book: PresentedFile | null;
  audios: PresentedFile[];
  worksheets: PresentedFile[];
  videos: PresentedFile[];
  extras: PresentedFile[];
};

export type MediaLink = { url: string; httpHeaders?: Record<string, string> };

function presentFile(file: MediaFile, link: (file: MediaFile) => MediaLink): PresentedFile {
  const resolved = link(file);
  return { ...file, url: resolved.url, httpHeaders: resolved.httpHeaders };
}

export function presentBook(book: Book, link: (file: MediaFile) => MediaLink, coverUrl: string | null): PresentedBook {
  const books = book.files.filter((file) => file.role === "book");
  const primary = pickPrimaryBook(book.files, book.title);
  const present = (file: MediaFile) => presentFile(file, link);
  return {
    id: book.id,
    shelfId: book.shelfId,
    order: book.order,
    label: book.label,
    title: book.title,
    folderName: book.folderName,
    intro: book.intro,
    scanned: book.scanned,
    coverUrl: book.scanned ? coverUrl : null,
    folderUrl: `https://drive.google.com/drive/folders/${book.id}`,
    book: primary ? present(primary) : null,
    audios: book.files.filter((file) => file.role === "audio").sort((a, b) => a.name.localeCompare(b.name)).map(present),
    worksheets: book.files.filter((file) => file.role === "worksheet").map(present),
    videos: book.files.filter((file) => file.role === "video").map(present),
    extras: books.filter((file) => file.id !== primary?.id).map(present),
  };
}

export function shelfOf(id: ShelfId): Shelf {
  return SHELVES.find((shelf) => shelf.id === id) ?? SHELVES[0];
}
