import { readFile } from "node:fs/promises";
import { personOrResponse, privateJson, viewerKey } from "@/lib/auth";
import { findFile } from "@/lib/books";
import { authorizedToken, driveRange, loadCatalog, proxyDrive } from "@/lib/google";
import { bytesResponse, sampleAudio, sampleBookPdf, sampleVideoPath, sampleWorksheet } from "@/lib/media";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: Request, context: { params: Promise<{ fileId: string }> }) {
  const person = await personOrResponse(request);
  if (person instanceof Response) return person;
  const { fileId } = await context.params;
  const decoded = decodeURIComponent(fileId);
  const catalog = await loadCatalog(viewerKey(person));
  const found = findFile(catalog, decoded);
  if (!found) return Response.json({ error: "找不到這個檔案" }, { status: 404, headers: privateJson });
  if (decoded.startsWith("sbook-")) {
    return bytesResponse(await sampleBookPdf(found.book), "application/pdf", request, `${found.book.title}.pdf`);
  }
  if (decoded.startsWith("saudio-")) {
    return bytesResponse(await sampleAudio(found.book), "audio/wav", request, "sample-read-aloud.wav");
  }
  if (decoded.startsWith("ssheet-")) {
    return bytesResponse(await sampleWorksheet(found.book), "application/pdf", request, `${found.book.title}-worksheet.pdf`);
  }
  if (decoded.startsWith("svideo-")) {
    const video = await readFile(sampleVideoPath());
    return bytesResponse(video, "video/mp4", request, "sample-film.mp4");
  }
  const token = await authorizedToken(viewerKey(person));
  if (!token) {
    return Response.json({ error: "雲端硬碟授權失效，請到設定重新連接。" }, { status: 401, headers: privateJson });
  }
  const upstream = await driveRange(token, decoded, request.headers.get("range"));
  if (upstream.status === 401 || upstream.status === 403) {
    return Response.json({ error: "雲端硬碟沒有把這個檔案交出來。" }, { status: upstream.status, headers: privateJson });
  }
  return proxyDrive(upstream);
}
