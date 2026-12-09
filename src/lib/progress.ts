import type { ProgressRow } from "./books";
import { sql } from "./db";

type ProgressRecord = {
  book_id: string;
  read_count: number;
  listen_count: number;
  favorite: boolean;
  last_page: number;
  audio_seconds: number;
  audio_file_id: string | null;
  updated_at: string | Date | null;
};

export async function listProgress(viewerKey: string): Promise<Record<string, ProgressRow>> {
  const rows = await sql<ProgressRecord>(
    `select book_id, read_count, listen_count, favorite, last_page, audio_seconds, audio_file_id, updated_at
     from book_progress where viewer_key = $1`,
    [viewerKey],
  );
  const map: Record<string, ProgressRow> = {};
  for (const row of rows) {
    map[row.book_id] = {
      bookId: row.book_id,
      readCount: Number(row.read_count) || 0,
      listenCount: Number(row.listen_count) || 0,
      favorite: Boolean(row.favorite),
      lastPage: Number(row.last_page) || 1,
      audioSeconds: Number(row.audio_seconds) || 0,
      audioFileId: row.audio_file_id,
      updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : null,
    };
  }
  return map;
}

export async function applyProgress(
  viewerKey: string,
  bookId: string,
  op: "favorite" | "read" | "listen" | "position",
  input: { favorite?: boolean; page?: number; seconds?: number; audioFileId?: string | null },
): Promise<void> {
  const page = clampInt(input.page, 1, 2000, 1);
  const seconds = clampNumber(input.seconds, 0, 60 * 60 * 12, 0);
  const audioFileId = input.audioFileId && input.audioFileId.length < 200 ? input.audioFileId : null;
  if (op === "favorite") {
    await sql(
      `insert into book_progress (viewer_key, book_id, favorite)
       values ($1, $2, $3)
       on conflict (viewer_key, book_id) do update set favorite = $3, updated_at = now()`,
      [viewerKey, bookId, Boolean(input.favorite)],
    );
    return;
  }
  if (op === "read") {
    await sql(
      `insert into book_progress (viewer_key, book_id, read_count, last_page)
       values ($1, $2, 1, $3)
       on conflict (viewer_key, book_id) do update
         set read_count = book_progress.read_count + 1, last_page = $3, updated_at = now()`,
      [viewerKey, bookId, page],
    );
    return;
  }
  if (op === "listen") {
    await sql(
      `insert into book_progress (viewer_key, book_id, listen_count, audio_file_id)
       values ($1, $2, 1, $3)
       on conflict (viewer_key, book_id) do update
         set listen_count = book_progress.listen_count + 1, audio_file_id = coalesce($3, book_progress.audio_file_id), updated_at = now()`,
      [viewerKey, bookId, audioFileId],
    );
    return;
  }
  await sql(
    `insert into book_progress (viewer_key, book_id, last_page, audio_seconds, audio_file_id)
     values ($1, $2, $3, $4, $5)
     on conflict (viewer_key, book_id) do update
       set last_page = $3, audio_seconds = $4, audio_file_id = coalesce($5, book_progress.audio_file_id), updated_at = now()`,
    [viewerKey, bookId, page, seconds, audioFileId],
  );
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const number = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, Math.round(number)));
}

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const number = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, number));
}
