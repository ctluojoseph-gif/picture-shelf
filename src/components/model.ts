import { playableAudios } from "@/lib/playback";

export type ShelfId = "liao" | "more";

export type PresentedFile = {
  id: string;
  name: string;
  mimeType: string;
  size: number | null;
  url: string;
  role: string;
  httpHeaders?: Record<string, string>;
  thumbnailLink?: string;
};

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

export type Progress = {
  bookId: string;
  readCount: number;
  listenCount: number;
  favorite: boolean;
  lastPage: number;
  audioSeconds: number;
  audioFileId: string | null;
  updatedAt: string | null;
};

export type HomeData = {
  source: "sample" | "drive";
  liaoMayHaveMore: boolean;
  needsSync: boolean;
  updatedAt: string | null;
  viewerName: string;
  shelves: { id: ShelfId; title: string; blurb: string; books: PresentedBook[] }[];
  progress: Record<string, Progress>;
};

export type Track = {
  bookId: string;
  fileId: string;
  title: string;
  subtitle: string;
  src: string;
  coverUrl: string;
  order: number;
  resumeSeconds: number;
};

export function buildQueue(books: PresentedBook[], progress: Record<string, Progress>, shelfId: ShelfId): Track[] {
  return books
    .filter((book) => book.shelfId === shelfId && playableAudios(book.audios).length > 0)
    .sort((a, b) => a.order - b.order)
    .flatMap((book) =>
      playableAudios(book.audios).map((audio, index) => ({
        bookId: book.id,
        fileId: audio.id,
        title: book.title,
        subtitle: playableAudios(book.audios).length > 1 ? audio.name : "",
        src: audio.url,
        coverUrl: book.coverUrl ?? "",
        order: book.order,
        resumeSeconds: index === 0 ? progress[book.id]?.audioSeconds ?? 0 : 0,
      })),
    );
}

export function hasActivity(progress: Progress | undefined): boolean {
  return (progress?.readCount ?? 0) > 0 || (progress?.listenCount ?? 0) > 0;
}
