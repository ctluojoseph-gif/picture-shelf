import { readFile, writeFile, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { personOrResponse, privateJson, viewerKey } from "@/lib/auth";
import { findBook, pickPrimaryBook } from "@/lib/books";
import { authorizedToken, driveRange, loadCatalog } from "@/lib/google";
import { bytesResponse, cacheFile, sampleCover } from "@/lib/media";
import { renderPdfFirstPage, renderPdfFirstPageByRange } from "@/lib/pdfthumb";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function placeholder(title: string) {
  const safe = title.replace(/[&<>"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[char] ?? char);
  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 800">
  <rect width="600" height="800" fill="#E7C39A"/>
  <circle cx="460" cy="160" r="70" fill="#F6C445"/>
  <rect x="70" y="560" width="460" height="150" rx="28" fill="#FFF6EA"/>
  <text x="300" y="650" text-anchor="middle" font-family="serif" font-size="36" fill="#3A2418">${safe.slice(0, 42)}</text>
</svg>`;
  return new Response(svg, { headers: { "content-type": "image/svg+xml", "cache-control": "private, max-age=300" } });
}

export async function GET(request: Request, context: { params: Promise<{ bookId: string }> }) {
  const person = await personOrResponse(request);
  if (person instanceof Response) return person;
  const { bookId } = await context.params;
  const catalog = await loadCatalog(viewerKey(person));
  const book = findBook(catalog, decodeURIComponent(bookId));
  if (!book) return Response.json({ error: "找不到這本書" }, { status: 404, headers: privateJson });
  if (book.files.some((file) => file.id.startsWith("sbook-"))) {
    return bytesResponse(await sampleCover(book), "image/png", request);
  }
  const primary = pickPrimaryBook(book.files, book.title);
  if (!primary) return placeholder(book.title);
  const stamp = `${primary.id}-${primary.modifiedTime ?? "0"}`;
  const file = cacheFile("drive-cover", `${stamp}.png`);
  if (existsSync(file)) return bytesResponse(await readFile(file), "image/png", request);
  const token = await authorizedToken(viewerKey(person));
  if (!token) return placeholder(book.title);
  try {
    let png: Buffer;
    const size = primary.size ?? 0;
    if (size > 0 && size <= 24_000_000) {
      const upstream = await driveRange(token, primary.id, null);
      if (!upstream.ok) return placeholder(book.title);
      png = await renderPdfFirstPage(new Uint8Array(await upstream.arrayBuffer()));
    } else if (size > 0) {
      png = await renderPdfFirstPageByRange(size, async (begin, end) => {
        const upstream = await driveRange(token, primary.id, `bytes=${begin}-${Math.max(begin, end - 1)}`);
        if (!upstream.ok && upstream.status !== 206) throw new Error("range");
        return new Uint8Array(await upstream.arrayBuffer());
      });
    } else {
      return placeholder(book.title);
    }
    await mkdir(cacheFile("drive-cover"), { recursive: true });
    await writeFile(file, png);
    return bytesResponse(png, "image/png", request);
  } catch {
    return placeholder(book.title);
  }
}
