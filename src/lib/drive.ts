import folderA from "../../data/folder-a.json";
import folderB from "../../data/folder-b.json";
import { asset, mediaPath, PROGRESS_FILE_NAME } from "./config";
import { SHELVES } from "./books";

export type DriveFile = {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  modifiedTime?: string;
  thumbnailLink?: string;
};

const FOLDER = "application/vnd.google-apps.folder";
const DRIVE = "https://www.googleapis.com/drive/v3/files";

export type DriveClient = {
  kind: "sample" | "drive";
  listChildren(parentId: string, pageToken?: string): Promise<{ files: DriveFile[]; nextPageToken?: string }>;
  mediaUrl(fileId: string): string;
  pdfRequest(fileId: string): { url: string; httpHeaders?: Record<string, string> };
  readProgress(): Promise<string | null>;
  writeProgress(body: string): Promise<void>;
};

function assertId(id: string) {
  if (!/^[A-Za-z0-9_-]{8,200}$/.test(id)) throw new Error("bad id");
}

export function createGoogleDrive(getToken: () => string): DriveClient {
  let progressId: string | null = null;

  async function authorized(url: string, init: RequestInit = {}): Promise<Response> {
    const token = getToken();
    if (!token) throw new Error("signed-out");
    const headers = new Headers(init.headers);
    headers.set("authorization", `Bearer ${token}`);
    const response = await fetch(url, { ...init, headers });
    if (response.status === 401) throw new Error("signed-out");
    return response;
  }

  return {
    kind: "drive",
    async listChildren(parentId, pageToken) {
      assertId(parentId);
      const url = new URL(DRIVE);
      url.searchParams.set("q", `'${parentId}' in parents and trashed = false`);
      url.searchParams.set("fields", "nextPageToken,files(id,name,mimeType,size,modifiedTime,thumbnailLink)");
      url.searchParams.set("pageSize", "100");
      url.searchParams.set("orderBy", "name");
      url.searchParams.set("supportsAllDrives", "false");
      if (pageToken) url.searchParams.set("pageToken", pageToken);
      const response = await authorized(url.toString());
      if (!response.ok) throw new Error(`drive ${response.status}`);
      const json = (await response.json()) as { nextPageToken?: string; files?: DriveFile[] };
      return {
        files: (json.files ?? []).filter((file) => file?.id && file.name && file.mimeType),
        nextPageToken: json.nextPageToken,
      };
    },
    mediaUrl(fileId) {
      assertId(fileId);
      return mediaPath(fileId);
    },
    pdfRequest(fileId) {
      assertId(fileId);
      return {
        url: `${DRIVE}/${encodeURIComponent(fileId)}?alt=media`,
        httpHeaders: { authorization: `Bearer ${getToken()}` },
      };
    },
    async readProgress() {
      const url = new URL(DRIVE);
      url.searchParams.set("spaces", "appDataFolder");
      url.searchParams.set("q", `name = '${PROGRESS_FILE_NAME}' and trashed = false`);
      url.searchParams.set("fields", "files(id,name)");
      url.searchParams.set("pageSize", "1");
      const response = await authorized(url.toString());
      if (!response.ok) throw new Error(`drive ${response.status}`);
      const json = (await response.json()) as { files?: { id: string }[] };
      progressId = json.files?.[0]?.id ?? null;
      if (!progressId) return null;
      const file = await authorized(`${DRIVE}/${progressId}?alt=media`);
      if (file.status === 404) return null;
      if (!file.ok) throw new Error(`drive ${file.status}`);
      return file.text();
    },
    async writeProgress(body) {
      if (!progressId) {
        const boundary = "shelfprogress";
        const meta = JSON.stringify({ name: PROGRESS_FILE_NAME, parents: ["appDataFolder"] });
        const payload = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n${body}\r\n--${boundary}--`;
        const response = await authorized(`https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart`, {
          method: "POST",
          headers: { "content-type": `multipart/related; boundary=${boundary}` },
          body: payload,
        });
        if (!response.ok) throw new Error(`drive ${response.status}`);
        const created = (await response.json()) as { id?: string };
        progressId = created.id ?? null;
        return;
      }
      const response = await authorized(`https://www.googleapis.com/upload/drive/v3/files/${progressId}?uploadType=media`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body,
      });
      if (!response.ok) throw new Error(`drive ${response.status}`);
    },
  };
}

type Listing = { id: string; name: string; mimeType?: string };

function sampleTree(): Map<string, DriveFile[]> {
  const tree = new Map<string, DriveFile[]>();
  const addBook = (book: Listing, direct: boolean) => {
    const title = book.name.replace(/^\d+\s*[-–.]?\s*/, "") || book.name;
    const intro = /先看這個/.test(book.name) || /^000\b/.test(book.name.trim());
    const pdf = {
      id: `mockbook-${book.id}`,
      name: `${title}.pdf`,
      mimeType: "application/pdf",
      size: "160000",
      thumbnailLink: book.name.includes("Tremendous") ? asset("/sample/cover.png") : undefined,
    };
    const wav = { id: `mockaudio-${book.id}`, name: `${title} read aloud.wav`, mimeType: "audio/wav", size: "1058400" };
    const hungry = /Hungry Caterpillar/.test(book.name);
    const kangaroo = /Kangaroo/.test(book.name);
    const wheels = /Wheels On The Bus/.test(book.name);
    const eggs = /Green Eggs/.test(book.name);
    const audios = hungry
      ? [
          { id: `mockwma-${book.id}`, name: "好餓的毛毛蟲 中文.wma", mimeType: "audio/x-ms-wma", size: "800000" },
          { id: `mockaudio-${book.id}`, name: "好餓的毛毛蟲 中文.mp3", mimeType: "audio/mpeg", size: "900000" },
        ]
      : kangaroo
        ? [{ id: `mockwma-${book.id}`, name: "袋鼠媽媽.wma", mimeType: "audio/x-ms-wma", size: "800000" }]
        : wheels
          ? [
              wav,
              { id: `mockwma-${book.id}`, name: "If You Take A Mouse To School.wma", mimeType: "audio/x-ms-wma", size: "800000" },
              { id: `mockaudio-mouse-${book.id}`, name: "If You Take A Mouse To School（可播放）.mp4", mimeType: "audio/mp4", size: "900000" },
            ]
          : /Brown Bear/.test(book.name)
            ? [wav, { id: `mockwma-${book.id}`, name: "Brown Bear 合唱.wma", mimeType: "audio/x-ms-wma", size: "800000" }]
            : [wav];
    const sheet = { id: `mocksheet-${book.id}`, name: `${title} worksheet.pdf`, mimeType: "application/pdf", size: "20000" };
    const videos = eggs
      ? [
          { id: `mockflv-${book.id}`, name: "Green Eggs And Ham.mp4", mimeType: "video/x-flv", size: "500000" },
          { id: `mockvideo-${book.id}`, name: "Green Eggs And Ham（可播放）.mp4", mimeType: "video/mp4", size: "114596" },
          { id: `mockmpg-${book.id}`, name: "Green Eggs And Ham film.mpg", mimeType: "video/mpeg", size: "8000000" },
        ]
      : [{ id: `mockvideo-${book.id}`, name: `${title}.mp4`, mimeType: "video/mp4", size: "114596" }];
    if (direct) {
      tree.set(book.id, intro ? [...audios, ...videos] : [pdf, ...audios, sheet, ...videos]);
      return;
    }
    const folders = [
      { id: `f02-${book.id}`, name: "02 音檔", mimeType: FOLDER },
      { id: `f03-${book.id}`, name: "03 學習單", mimeType: FOLDER },
      { id: `f04-${book.id}`, name: "04 影片", mimeType: FOLDER },
    ];
    if (!intro) folders.unshift({ id: `f01-${book.id}`, name: "01 繪本", mimeType: FOLDER });
    tree.set(book.id, folders);
    if (!intro) tree.set(`f01-${book.id}`, [pdf]);
    tree.set(`f02-${book.id}`, audios);
    tree.set(`f03-${book.id}`, [sheet]);
    tree.set(`f04-${book.id}`, videos);
  };
  tree.set(
    SHELVES[0].rootId,
    (folderA.files as Listing[]).map((file) => ({ id: file.id, name: file.name, mimeType: FOLDER })),
  );
  for (const file of folderA.files as Listing[]) addBook(file, false);
  tree.set(
    SHELVES[1].rootId,
    (folderB.files as Listing[]).map((file) => ({ id: file.id, name: file.name, mimeType: FOLDER })),
  );
  for (const file of folderB.files as Listing[]) addBook(file, true);
  return tree;
}

const SAMPLE_TREE = sampleTree();
const SAMPLE_PAGE = 20;

function sampleMedia(fileId: string): string | null {
  if (fileId.startsWith("mockbook-")) return asset("/sample/book.pdf");
  if (fileId.startsWith("mocksheet-")) return asset("/sample/sheet.pdf");
  if (fileId.startsWith("mockaudio-")) return asset("/sample/read-aloud.wav");
  if (fileId.startsWith("mockvideo-")) return asset("/sample/film.mp4");
  return null;
}

export function createSampleDrive(): DriveClient {
  return {
    kind: "sample",
    async listChildren(parentId, pageToken) {
      const all = SAMPLE_TREE.get(parentId) ?? [];
      const start = pageToken ? Number(pageToken) : 0;
      const next = start + SAMPLE_PAGE;
      return {
        files: all.slice(start, next),
        nextPageToken: next < all.length ? String(next) : undefined,
      };
    },
    mediaUrl(fileId) {
      return mediaPath(fileId);
    },
    pdfRequest(fileId) {
      return { url: sampleMedia(fileId) ?? asset("/sample/book.pdf") };
    },
    async readProgress() {
      return localStorage.getItem("picture-shelf-appdata");
    },
    async writeProgress(body) {
      localStorage.setItem("picture-shelf-appdata", body);
    },
  };
}

export function sampleCoverUrl(): string {
  return asset("/sample/cover.png");
}
