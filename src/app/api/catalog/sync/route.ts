import { forbidCrossSite, personOrResponse, privateJson, viewerKey } from "@/lib/auth";
import { syncCatalog } from "@/lib/google";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request) {
  const blocked = forbidCrossSite(request);
  if (blocked) return blocked;
  const person = await personOrResponse(request);
  if (person instanceof Response) return person;
  try {
    const result = await syncCatalog(viewerKey(person));
    return Response.json(result, { headers: privateJson });
  } catch {
    return Response.json(
      { done: false, scanned: 0, total: 0, message: "讀取雲端硬碟時出錯，請稍後再試。" },
      { status: 502, headers: privateJson },
    );
  }
}
