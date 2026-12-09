import { mkdir, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { PDFDocument } from "pdf-lib";
import type { Book } from "./books";
import { coverPng, hashString, storyPngs, worksheetPng } from "./paint";

const cacheDir = path.join(os.tmpdir(), "picture-shelf");

function safeName(value: string): string {
  return value.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 160);
}

export function cacheFile(...parts: string[]): string {
  return path.join(cacheDir, ...parts.map(safeName));
}

async function cached(file: string, make: () => Promise<Buffer>): Promise<Buffer> {
  if (existsSync(file)) return readFile(file);
  const bytes = await make();
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, bytes);
  return bytes;
}

async function pngsToPdf(pages: Buffer[]): Promise<Buffer> {
  const pdf = await PDFDocument.create();
  for (const png of pages) {
    const image = await pdf.embedPng(png);
    const page = pdf.addPage([image.width, image.height]);
    page.drawImage(image, { x: 0, y: 0, width: image.width, height: image.height });
  }
  return Buffer.from(await pdf.save());
}

let slots = 0;
const waiters: Array<() => void> = [];

function withSlot<T>(work: () => Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const run = () => {
      slots += 1;
      work().then(resolve, reject).finally(() => {
        slots -= 1;
        waiters.shift()?.();
      });
    };
    if (slots < 2) run();
    else waiters.push(run);
  });
}

export function sampleCover(book: Book): Promise<Buffer> {
  return withSlot(() => cached(cacheFile("cover", `${book.id}.png`), async () => coverPng(book)));
}

export function sampleBookPdf(book: Book): Promise<Buffer> {
  return withSlot(() => cached(cacheFile("book", `${book.id}.pdf`), async () => pngsToPdf(storyPngs(book))));
}

export function sampleWorksheet(book: Book): Promise<Buffer> {
  return withSlot(() =>
    cached(cacheFile("sheet", `${book.id}.pdf`), async () => pngsToPdf([worksheetPng(book)])),
  );
}

export function sampleAudio(book: Book): Promise<Buffer> {
  const variant = hashString(book.id) % 6;
  return cached(cacheFile("audio", `tune-${variant}.wav`), async () => buildWav(variant));
}

export function sampleVideoPath(): string {
  return path.join(process.cwd(), "public/sample/film.mp4");
}

function buildWav(variant: number): Buffer {
  const sampleRate = 22050;
  const seconds = 42;
  const count = sampleRate * seconds;
  const data = Buffer.alloc(44 + count * 2);
  data.write("RIFF", 0);
  data.writeUInt32LE(36 + count * 2, 4);
  data.write("WAVE", 8);
  data.write("fmt ", 12);
  data.writeUInt32LE(16, 16);
  data.writeUInt16LE(1, 20);
  data.writeUInt16LE(1, 22);
  data.writeUInt32LE(sampleRate, 24);
  data.writeUInt32LE(sampleRate * 2, 28);
  data.writeUInt16LE(2, 32);
  data.writeUInt16LE(16, 34);
  data.write("data", 36);
  data.writeUInt32LE(count * 2, 40);
  const scale = [0, 2, 4, 7, 9, 12, 9, 7, 4, 2, 0, 4, 7, 4];
  const root = 246.94 * 2 ** ((variant * 2) / 12);
  const noteLength = 0.62;
  for (let i = 0; i < count; i += 1) {
    const time = i / sampleRate;
    const note = Math.floor(time / noteLength);
    const step = scale[note % scale.length];
    const freq = root * 2 ** (step / 12);
    const local = (time % noteLength) / noteLength;
    const envelope = Math.sin(Math.PI * Math.min(1, local * 1.2)) * Math.exp(-1.7 * local);
    const tone =
      Math.sin(2 * Math.PI * freq * time) * 0.55 +
      Math.sin(2 * Math.PI * freq * 2 * time) * 0.16 +
      Math.sin(2 * Math.PI * freq * 3 * time) * 0.05;
    const value = Math.max(-1, Math.min(1, tone * envelope * 0.9));
    data.writeInt16LE((value * 32767) | 0, 44 + i * 2);
  }
  return data;
}

export function bytesResponse(bytes: Buffer, mime: string, request: Request, filename?: string): Response {
  const size = bytes.length;
  const headers = new Headers({
    "content-type": mime,
    "accept-ranges": "bytes",
    "cache-control": "private, max-age=86400",
  });
  if (filename) headers.set("content-disposition", `inline; filename*=UTF-8''${encodeURIComponent(filename)}`);
  const range = request.headers.get("range");
  if (!range) {
    headers.set("content-length", String(size));
    return new Response(new Uint8Array(bytes), { status: 200, headers });
  }
  const match = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
  if (!match) {
    return new Response(null, { status: 416, headers: { "content-range": `bytes */${size}` } });
  }
  let start = match[1] ? Number(match[1]) : 0;
  let end = match[2] ? Number(match[2]) : size - 1;
  if (match[1] === "" && match[2]) {
    const suffix = Number(match[2]);
    start = Math.max(0, size - suffix);
    end = size - 1;
  }
  if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= size) {
    return new Response(null, { status: 416, headers: { "content-range": `bytes */${size}` } });
  }
  end = Math.min(end, size - 1);
  const slice = bytes.subarray(start, end + 1);
  headers.set("content-length", String(slice.length));
  headers.set("content-range", `bytes ${start}-${end}/${size}`);
  return new Response(new Uint8Array(slice), { status: 206, headers });
}
