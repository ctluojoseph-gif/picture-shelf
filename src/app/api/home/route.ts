import { personOrResponse, privateJson, viewerKey } from "@/lib/auth";
import { SHELVES, presentBook } from "@/lib/books";
import { loadCatalog } from "@/lib/google";
import { listProgress } from "@/lib/progress";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const person = await personOrResponse(request);
  if (person instanceof Response) return person;
  try {
    const catalog = await loadCatalog(viewerKey(person));
    const progress = await listProgress(viewerKey(person));
    const shelves = SHELVES.map((shelf) => ({
      id: shelf.id,
      title: shelf.title,
      blurb: shelf.blurb,
      books: catalog.books.filter((book) => book.shelfId === shelf.id).map(presentBook),
    }));
    const needsSync = catalog.source === "drive" && (!catalog.rootsListed || catalog.books.some((book) => !book.scanned));
    return Response.json(
      {
        source: catalog.source,
        liaoMayHaveMore: catalog.liaoMayHaveMore,
        needsSync,
        updatedAt: catalog.updatedAt,
        viewerName: person.name,
        shelves,
        progress,
      },
      { headers: privateJson },
    );
  } catch {
    return Response.json({ error: "書架暫時讀不到" }, { status: 500, headers: privateJson });
  }
}
