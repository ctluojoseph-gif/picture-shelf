import { existsSync } from "node:fs";
import path from "node:path";
import { createCanvas, DOMMatrix, ImageData, Path2D } from "@napi-rs/canvas";

type Pdfjs = typeof import("pdfjs-dist/legacy/build/pdf.mjs");

let pdfjsPromise: Promise<Pdfjs> | null = null;
let fontUrl = "";

function setupDom() {
  const globals = globalThis as unknown as {
    DOMMatrix?: typeof DOMMatrix;
    ImageData?: typeof ImageData;
    Path2D?: typeof Path2D;
  };
  globals.DOMMatrix ??= DOMMatrix;
  globals.ImageData ??= ImageData;
  globals.Path2D ??= Path2D;
}

function fontDirectory(): string {
  const candidates = [
    path.join(process.cwd(), "node_modules/pdfjs-dist/standard_fonts"),
    path.join(process.cwd(), "..", "node_modules/pdfjs-dist/standard_fonts"),
  ];
  const found = candidates.find((dir) => existsSync(path.join(dir, "LiberationSans-Bold.ttf")));
  if (!found) throw new Error("找不到 PDF 標準字型");
  return found + path.sep;
}

async function loadPdfjs(): Promise<Pdfjs> {
  if (!pdfjsPromise) {
    setupDom();
    fontUrl = fontDirectory();
    pdfjsPromise = import("pdfjs-dist/legacy/build/pdf.mjs");
  }
  return pdfjsPromise;
}

export async function renderPdfFirstPage(data: Uint8Array): Promise<Buffer> {
  const pdfjs = await loadPdfjs();
  const doc = await pdfjs
    .getDocument({
      data,
      standardFontDataUrl: fontUrl,
      disableFontFace: true,
      isEvalSupported: false,
      verbosity: 0,
    })
    .promise;
  try {
    const page = await doc.getPage(1);
    const base = page.getViewport({ scale: 1 });
    const scale = Math.min(1.1, 800 / Math.max(base.width, base.height));
    const viewport = page.getViewport({ scale });
    const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
    const context = canvas.getContext("2d") as unknown as CanvasRenderingContext2D;
    await page.render({ canvasContext: context, viewport }).promise;
    return canvas.toBuffer("image/png");
  } finally {
    await doc.destroy();
  }
}

export async function renderPdfFirstPageByRange(
  length: number,
  fetchRange: (begin: number, end: number) => Promise<Uint8Array>,
): Promise<Buffer> {
  const pdfjs = await loadPdfjs();
  const transport = new pdfjs.PDFDataRangeTransport(length, null);
  transport.requestDataRange = (begin: number, end: number) => {
    fetchRange(begin, end)
      .then((chunk) => {
        transport.onDataRange(begin, chunk);
      })
      .catch(() => {
        transport.onDataRange(begin, new Uint8Array());
      });
  };
  const doc = await pdfjs
    .getDocument({
      range: transport,
      length,
      disableAutoFetch: true,
      disableStream: true,
      standardFontDataUrl: fontUrl,
      disableFontFace: true,
      isEvalSupported: false,
      verbosity: 0,
    })
    .promise;
  try {
    const page = await doc.getPage(1);
    const base = page.getViewport({ scale: 1 });
    const scale = Math.min(1.1, 800 / Math.max(base.width, base.height));
    const viewport = page.getViewport({ scale });
    const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
    const context = canvas.getContext("2d") as unknown as CanvasRenderingContext2D;
    await page.render({ canvasContext: context, viewport }).promise;
    return canvas.toBuffer("image/png");
  } finally {
    await doc.destroy();
  }
}
