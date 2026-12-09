import { forbidCrossSite, personOrResponse, privateJson, viewerKey } from "@/lib/auth";
import { disconnect } from "@/lib/google";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const blocked = forbidCrossSite(request);
  if (blocked) return blocked;
  const person = await personOrResponse(request);
  if (person instanceof Response) return person;
  await disconnect(viewerKey(person));
  return Response.json({ ok: true }, { headers: privateJson });
}
