import { asset } from "./config";

type PdfDoc = {
  numPages: number;
  getPage: (page: number) => Promise<PdfPage>;
  destroy: () => Promise<void>;
};

type PdfPage = {
  getViewport: (opts: { scale: number }) => { width: number; height: number };
  render: (opts: { canvasContext: CanvasRenderingContext2D; viewport: unknown }) => { promise: Promise<void>; cancel: () => void };
};

export type LoadedPdf = PdfDoc;

export async function loadPdf(url: string, httpHeaders?: Record<string, string>): Promise<LoadedPdf> {
  const pdfjs = (await import("pdfjs-dist/legacy/build/pdf.mjs")) as {
    GlobalWorkerOptions: { workerSrc: string };
    getDocument: (opts: { url: string; httpHeaders?: Record<string, string>; rangeChunkSize: number; withCredentials: boolean }) => {
      promise: Promise<LoadedPdf>;
    };
  };
  pdfjs.GlobalWorkerOptions.workerSrc = asset("/pdf.worker.min.mjs");
  return pdfjs.getDocument({
    url,
    httpHeaders,
    rangeChunkSize: 65536,
    withCredentials: false,
  }).promise;
}
