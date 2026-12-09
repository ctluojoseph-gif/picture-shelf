import { personOrResponse, privateJson, viewerKey } from "@/lib/auth";
import { compareBooks, findBook, presentBook } from "@/lib/books";
import { loadCatalog } from "@/lib/google";
import { listProgress } from "@/lib/progress";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const person = await personOrResponse(request);
  if (person instanceof Response) return person;
  const { id } = await context.params;
  const catalog = await loadCatalog(viewerKey(person));
  const book = findBook(catalog, decodeURIComponent(id));
  if (!book) return Response.json({ error: "找不到這本書" }, { status: 404, headers: privateJson });
  const siblings = catalog.books.filter((item) => item.shelfId === book.shelfId).sort(compareBooks);
  const index = siblings.findIndex((item) => item.id === book.id);
  const progress = await listProgress(viewerKey(person));
  return Response.json(
    {
      source: catalog.source,
      book: presentBook(book),
      progress: progress[book.id] ?? null,
      shelfBooks: siblings.map(presentBook),
      prevId: index > 0 ? siblings[index - 1].id : null,
      nextId: index >= 0 && index < siblings.length - 1 ? siblings[index + 1].id : null,
    },
    { headers: privateJson },
  );
}
