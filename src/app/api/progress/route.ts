import { forbidCrossSite, personOrResponse, privateJson, viewerKey } from "@/lib/auth";
import { findBook } from "@/lib/books";
import { loadCatalog } from "@/lib/google";
import { applyProgress, listProgress } from "@/lib/progress";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const person = await personOrResponse(request);
  if (person instanceof Response) return person;
  const progress = await listProgress(viewerKey(person));
  return Response.json({ progress }, { headers: privateJson });
}

export async function POST(request: Request) {
  const blocked = forbidCrossSite(request);
  if (blocked) return blocked;
  const person = await personOrResponse(request);
  if (person instanceof Response) return person;
  let body: { op?: string; bookId?: string; favorite?: boolean; page?: number; seconds?: number; audioFileId?: string | null };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return Response.json({ error: "格式不對" }, { status: 400, headers: privateJson });
  }
  const op = body.op;
  if (op !== "favorite" && op !== "read" && op !== "listen" && op !== "position") {
    return Response.json({ error: "不認得這個動作" }, { status: 400, headers: privateJson });
  }
  if (!body.bookId || body.bookId.length > 200) {
    return Response.json({ error: "沒有這本書" }, { status: 400, headers: privateJson });
  }
  const catalog = await loadCatalog(viewerKey(person));
  if (!findBook(catalog, body.bookId)) {
    return Response.json({ error: "沒有這本書" }, { status: 404, headers: privateJson });
  }
  await applyProgress(viewerKey(person), body.bookId, op, body);
  return Response.json({ ok: true }, { headers: privateJson });
}
