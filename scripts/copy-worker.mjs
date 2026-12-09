import { copyFile, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";

const candidates = [
  "node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs",
  "node_modules/pdfjs-dist/build/pdf.worker.min.mjs",
];
const source = candidates.find((path) => existsSync(path));
if (!source) {
  console.log("copy-worker: pdfjs worker not installed yet");
  process.exit(0);
}
await mkdir("public", { recursive: true });
await copyFile(source, "public/pdf.worker.min.mjs");
console.log("copy-worker: public/pdf.worker.min.mjs");
