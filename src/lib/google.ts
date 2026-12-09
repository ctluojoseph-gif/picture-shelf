import { sql } from "./db";
import {
  type Book,
  type Catalog,
  type MediaFile,
  type Role,
  SHELVES,
  classifyFile,
  compareBooks,
  parseFolderName,
  roleFromFolderName,
  sampleCatalog,
} from "./books";

const FOLDER = "application/vnd.google-apps.folder";
const DRIVE = "https://www.googleapis.com/drive/v3/files";

type DriveFile = {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  modifiedTime?: string;
};

type Stored = Catalog;

export function secretsReady(): boolean {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET && appBaseUrl());
}

export function appBaseUrl(): string | null {
  const raw = process.env.APP_BASE_URL?.trim().replace(/\/$/, "") ?? "";
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    return url.origin;
  } catch {
    return null;
  }
}

export function redirectUri(): string | null {
  const base = appBaseUrl();
  return base ? `${base}/api/google/callback` : null;
}

export function secretFlags() {
  return {
    clientId: Boolean(process.env.GOOGLE_CLIENT_ID),
    clientSecret: Boolean(process.env.GOOGLE_CLIENT_SECRET),
    appBaseUrl: Boolean(appBaseUrl()),
  };
}

export async function connectionStatus(viewerKey: string): Promise<{ connected: boolean; email: string | null }> {
  const rows = await sql<{ google_email: string | null }>(
    "select google_email from google_connections where viewer_key = $1",
    [viewerKey],
  );
  if (!rows[0]) return { connected: false, email: null };
  return { connected: true, email: rows[0].google_email };
}

export async function saveConnection(viewerKey: string, refreshToken: string, accessToken: string, expiresIn: number, email: string | null) {
  const expiry = new Date(Date.now() + expiresIn * 1000).toISOString();
  await sql(
    `insert into google_connections (viewer_key, refresh_token, access_token, access_expires_at, google_email)
     values ($1, $2, $3, $4, $5)
     on conflict (viewer_key) do update set
       refresh_token = coalesce(nullif($2, ''), google_connections.refresh_token),
       access_token = $3,
       access_expires_at = $4,
       google_email = coalesce($5, google_connections.google_email),
       updated_at = now()`,
    [viewerKey, refreshToken, accessToken, expiry, email],
  );
}

export async function disconnect(viewerKey: string) {
  await sql("delete from google_connections where viewer_key = $1", [viewerKey]);
  await sql("delete from drive_catalog where viewer_key = $1", [viewerKey]);
}

export async function loadCatalog(viewerKey: string): Promise<Catalog> {
  if (!secretsReady()) return sampleCatalog();
  const connected = await connectionStatus(viewerKey);
  if (!connected.connected) return sampleCatalog();
  const rows = await sql<{ payload: string }>("select payload from drive_catalog where viewer_key = $1", [viewerKey]);
  if (!rows[0]) {
    return { source: "drive", books: [], liaoMayHaveMore: false, rootsListed: false, updatedAt: null };
  }
  try {
    const parsed = JSON.parse(rows[0].payload) as Stored;
    if (!parsed || !Array.isArray(parsed.books)) throw new Error("bad catalog");
    return { ...parsed, source: "drive" };
  } catch {
    return { source: "drive", books: [], liaoMayHaveMore: false, rootsListed: false, updatedAt: null };
  }
}

async function saveCatalog(viewerKey: string, catalog: Catalog) {
  await sql(
    `insert into drive_catalog (viewer_key, payload) values ($1, $2)
     on conflict (viewer_key) do update set payload = $2, updated_at = now()`,
    [viewerKey, JSON.stringify(catalog)],
  );
}

async function getAccessToken(viewerKey: string): Promise<string | null> {
  const rows = await sql<{ refresh_token: string; access_token: string | null; access_expires_at: string | Date | null }>(
    "select refresh_token, access_token, access_expires_at from google_connections where viewer_key = $1",
    [viewerKey],
  );
  const row = rows[0];
  if (!row) return null;
  const expiry = row.access_expires_at ? new Date(row.access_expires_at).getTime() : 0;
  if (row.access_token && expiry > Date.now() + 60_000) return row.access_token;
  const clientId = process.env.GOOGLE_CLIENT_ID ?? "";
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET ?? "";
  if (!clientId || !clientSecret) return null;
  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: row.refresh_token,
    grant_type: "refresh_token",
  });
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!response.ok) return null;
  const json = (await response.json()) as { access_token?: string; expires_in?: number };
  if (!json.access_token) return null;
  const expiresIn = Number(json.expires_in ?? 3600);
  await sql(
    `update google_connections set access_token = $2, access_expires_at = $3, updated_at = now() where viewer_key = $1`,
    [viewerKey, json.access_token, new Date(Date.now() + expiresIn * 1000).toISOString()],
  );
  return json.access_token;
}

function assertDriveId(id: string) {
  if (!/^[A-Za-z0-9_-]{10,80}$/.test(id)) throw new Error("bad id");
}

async function driveJson(token: string, url: URL): Promise<{ nextPageToken?: string; files?: DriveFile[]; user?: { emailAddress?: string } }> {
  const response = await fetch(url, { headers: { authorization: `Bearer ${token}` } });
  if (!response.ok) throw new Error(`drive ${response.status}`);
  return (await response.json()) as { nextPageToken?: string; files?: DriveFile[]; user?: { emailAddress?: string } };
}

async function listAll(token: string, folderId: string): Promise<DriveFile[]> {
  assertDriveId(folderId);
  const files: DriveFile[] = [];
  let pageToken = "";
  for (let page = 0; page < 15; page += 1) {
    const url = new URL(DRIVE);
    url.searchParams.set("q", `'${folderId}' in parents and trashed = false`);
    url.searchParams.set("fields", "nextPageToken,files(id,name,mimeType,size,modifiedTime)");
    url.searchParams.set("pageSize", "200");
    url.searchParams.set("orderBy", "name");
    url.searchParams.set("supportsAllDrives", "false");
    if (pageToken) url.searchParams.set("pageToken", pageToken);
    const json = await driveJson(token, url);
    for (const file of json.files ?? []) {
      if (file?.id && file.name && file.mimeType && /^[A-Za-z0-9_-]{10,80}$/.test(file.id)) files.push(file);
    }
    if (!json.nextPageToken) break;
    pageToken = json.nextPageToken;
  }
  return files;
}

function toMedia(file: DriveFile, role: Role): MediaFile {
  return {
    id: file.id,
    name: file.name,
    mimeType: file.mimeType,
    size: file.size ? Number(file.size) : null,
    modifiedTime: file.modifiedTime ?? null,
    role,
  };
}

async function scanBook(token: string, folderId: string): Promise<MediaFile[]> {
  const children = await listAll(token, folderId);
  const files: MediaFile[] = [];
  const push = (file: DriveFile, folderRole: Role | null) => {
    if (file.mimeType === FOLDER) return;
    const role = classifyFile(file.name, file.mimeType, folderRole);
    if (role !== "other") files.push(toMedia(file, role));
  };
  for (const child of children) {
    if (child.mimeType !== FOLDER) {
      push(child, null);
      continue;
    }
    const folderRole = roleFromFolderName(child.name);
    const inner = await listAll(token, child.id);
    for (const file of inner) {
      if (file.mimeType === FOLDER) {
        const deeper = await listAll(token, file.id);
        for (const item of deeper) push(item, folderRole);
      } else push(file, folderRole);
    }
  }
  return files;
}

export async function syncCatalog(viewerKey: string): Promise<{ done: boolean; scanned: number; total: number; message: string }> {
  const token = await getAccessToken(viewerKey);
  if (!token) return { done: false, scanned: 0, total: 0, message: "授權失效了，請再連接一次 Google 雲端硬碟。" };
  let catalog = await loadCatalog(viewerKey);
  if (catalog.source !== "drive") {
    return { done: false, scanned: 0, total: 0, message: "還沒有連接雲端硬碟。" };
  }
  if (!catalog.rootsListed) {
    const books: Book[] = [];
    for (const shelf of SHELVES) {
      const children = await listAll(token, shelf.rootId);
      for (const child of children) {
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
    catalog = {
      source: "drive",
      books: books.sort(compareBooks),
      liaoMayHaveMore: false,
      rootsListed: true,
      updatedAt: new Date().toISOString(),
    };
    await saveCatalog(viewerKey, catalog);
  }
  const pending = catalog.books.filter((book) => !book.scanned).slice(0, 4);
  for (const book of pending) {
    book.files = await scanBook(token, book.id);
    book.scanned = true;
  }
  if (pending.length) {
    catalog.updatedAt = new Date().toISOString();
    await saveCatalog(viewerKey, catalog);
  }
  const scanned = catalog.books.filter((book) => book.scanned).length;
  const total = catalog.books.length;
  return {
    done: total > 0 && scanned === total,
    scanned,
    total,
    message: total === 0 ? "這兩個資料夾裡沒有找到書。" : `已讀取 ${scanned} / ${total} 本`,
  };
}

export async function googleEmail(accessToken: string): Promise<string | null> {
  try {
    const url = new URL("https://www.googleapis.com/drive/v3/about");
    url.searchParams.set("fields", "user/emailAddress");
    const json = await driveJson(accessToken, url);
    return json.user?.emailAddress ?? null;
  } catch {
    return null;
  }
}

export async function authorizedToken(viewerKey: string): Promise<string | null> {
  return getAccessToken(viewerKey);
}

export async function driveRange(token: string, fileId: string, range: string | null): Promise<Response> {
  assertDriveId(fileId);
  const headers = new Headers({ authorization: `Bearer ${token}` });
  if (range) headers.set("range", range);
  return fetch(`${DRIVE}/${fileId}?alt=media`, { headers });
}

export function proxyDrive(upstream: Response): Response {
  const headers = new Headers();
  headers.set("content-type", upstream.headers.get("content-type") || "application/octet-stream");
  headers.set("accept-ranges", upstream.headers.get("accept-ranges") || "bytes");
  headers.set("cache-control", "private, max-age=3600");
  const length = upstream.headers.get("content-length");
  if (length) headers.set("content-length", length);
  const contentRange = upstream.headers.get("content-range");
  if (contentRange) headers.set("content-range", contentRange);
  return new Response(upstream.body, { status: upstream.status, headers });
}
