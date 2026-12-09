import { personOrResponse, privateJson, viewerKey } from "@/lib/auth";
import { connectionStatus, loadCatalog, redirectUri, secretFlags } from "@/lib/google";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const person = await personOrResponse(request);
  if (person instanceof Response) return person;
  const key = viewerKey(person);
  const [connection, catalog] = await Promise.all([connectionStatus(key), loadCatalog(key)]);
  const scanned = catalog.books.filter((book) => book.scanned).length;
  return Response.json(
    {
      viewerName: person.name,
      source: catalog.source,
      connected: connection.connected,
      email: connection.email,
      secrets: secretFlags(),
      redirectUri: redirectUri(),
      bookCount: catalog.books.length,
      scanned,
    },
    { headers: privateJson },
  );
}
