import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join } from "node:path";

const root = join(process.cwd(), "out");
const prefix = "/picture-shelf";
const port = Number(process.env.PORT || 4173);

const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".png": "image/png",
  ".pdf": "application/pdf",
  ".wav": "audio/wav",
  ".mp4": "video/mp4",
  ".webmanifest": "application/manifest+json",
  ".json": "application/json",
  ".svg": "image/svg+xml",
};

function resolve(urlPath) {
  let path = urlPath.split("?")[0];
  if (path.startsWith(prefix)) path = path.slice(prefix.length) || "/";
  if (path.endsWith("/")) path += "index.html";
  const full = join(root, path);
  if (existsSync(full) && statSync(full).isFile()) return { file: full, missing: false };
  return { file: join(root, "404.html"), missing: true };
}

createServer((request, response) => {
  const { file, missing } = resolve(request.url || "/");
  const status = missing ? 404 : 200;
  const type = types[extname(file)] || "application/octet-stream";
  const size = statSync(file).size;
  const range = request.headers.range;
  if (range && !missing) {
    const match = /bytes=(\d+)-(\d*)/.exec(range);
    if (match) {
      const start = Number(match[1]);
      const end = match[2] ? Number(match[2]) : Math.min(start + 65535, size - 1);
      response.writeHead(206, {
        "content-type": type,
        "accept-ranges": "bytes",
        "content-range": `bytes ${start}-${end}/${size}`,
        "content-length": end - start + 1,
        "cache-control": "no-cache",
      });
      createReadStream(file, { start, end }).pipe(response);
      return;
    }
  }
  response.writeHead(status, {
    "content-type": type,
    "accept-ranges": "bytes",
    "content-length": size,
    "cache-control": "no-cache",
  });
  if (request.method === "HEAD") {
    response.end();
    return;
  }
  createReadStream(file).pipe(response);
}).listen(port, "127.0.0.1", () => {
  console.log(`pages http://127.0.0.1:${port}${prefix}/`);
});
