const MEDIA_PREFIX = "/picture-shelf/media/";
let token = "";

self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "token") token = event.data.token || "";
});

function samplePath(fileId) {
  if (fileId.startsWith("mockbook-") || fileId.startsWith("mocksheet-")) return "/picture-shelf/sample/book.pdf";
  if (fileId.startsWith("mockaudio-")) return "/picture-shelf/sample/read-aloud.wav";
  if (fileId.startsWith("mockvideo-")) return "/picture-shelf/sample/film.mp4";
  return "";
}

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith(MEDIA_PREFIX)) return;
  event.respondWith(proxyMedia(event.request, url));
});

async function proxyMedia(request, url) {
  const fileId = decodeURIComponent(url.pathname.slice(MEDIA_PREFIX.length).replace(/\/$/, ""));
  const headers = new Headers();
  const range = request.headers.get("range");
  if (range) headers.set("range", range);
  const sample = samplePath(fileId);
  if (sample) return fetch(new URL(sample, self.location.origin), { headers });
  if (fileId.startsWith("mockmpg-") || fileId.startsWith("mockmov-")) {
    return new Response(new Uint8Array([0, 0, 1, 186]), {
      status: 200,
      headers: { "content-type": "video/mpeg", "content-length": "4" },
    });
  }
  if (!/^[A-Za-z0-9_-]{8,200}$/.test(fileId)) return new Response("bad id", { status: 400 });
  if (!token) return new Response("missing token", { status: 401 });
  headers.set("authorization", `Bearer ${token}`);
  const drive = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`;
  const upstream = await fetch(drive, { headers });
  const out = new Headers();
  for (const name of ["content-type", "content-length", "content-range", "accept-ranges"]) {
    const value = upstream.headers.get(name);
    if (value) out.set(name, value);
  }
  if (!out.has("content-type")) out.set("content-type", "application/octet-stream");
  if (!out.has("accept-ranges")) out.set("accept-ranges", "bytes");
  return new Response(upstream.body, { status: upstream.status, statusText: upstream.statusText, headers: out });
}
