import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createCanvas, GlobalFonts, type SKRSContext2D } from "@napi-rs/canvas";
import type { Book } from "./books";

type Ctx = SKRSContext2D;

type Palette = {
  bg: string;
  ink: string;
  cream: string;
  sun: string;
  hill: string;
  leaf: string;
  fur: string;
};

const PALETTES: Palette[] = [
  { bg: "#E37B4D", ink: "#3A2418", cream: "#FFF6EA", sun: "#F6C445", hill: "#C45C38", leaf: "#2F6B4F", fur: "#8C4E2A" },
  { bg: "#F2C14E", ink: "#3A2712", cream: "#FFF9EE", sun: "#FFF1C2", hill: "#E08A2E", leaf: "#2E6B8A", fur: "#C4654A" },
  { bg: "#7EB0C9", ink: "#1C3340", cream: "#FFF8EE", sun: "#F6E7B2", hill: "#3E6B8A", leaf: "#E07A5F", fur: "#8C4E2A" },
  { bg: "#6E8B74", ink: "#1E2A22", cream: "#F7F1E4", sun: "#F2D48A", hill: "#3F624C", leaf: "#E6A15C", fur: "#C47A4A" },
  { bg: "#D9785D", ink: "#3A221C", cream: "#FFF6EA", sun: "#F2C14E", hill: "#A84B3A", leaf: "#355C7D", fur: "#6B3A28" },
  { bg: "#E8A23A", ink: "#3A2712", cream: "#FFF9EE", sun: "#FFF4D2", hill: "#C46A2C", leaf: "#2F6B4F", fur: "#8C4A32" },
  { bg: "#C96B7B", ink: "#3A2228", cream: "#FFF7F2", sun: "#F6D7A8", hill: "#A24E62", leaf: "#3E6B58", fur: "#8C4E2A" },
  { bg: "#3E6B8A", ink: "#102430", cream: "#F8F1E3", sun: "#F0C36A", hill: "#2C4E68", leaf: "#E07A5F", fur: "#C48955" },
];

const MOTIFS = ["bear", "bus", "duck", "moon", "boat", "tree", "bug", "rocket", "fox", "fish"] as const;

let fontsReady = false;

function ensureFonts() {
  if (fontsReady) return;
  const here = path.dirname(fileURLToPath(import.meta.url));
  const dirs = [path.join(process.cwd(), "assets/fonts"), path.join(here, "../../assets/fonts")];
  const file = (name: string) => dirs.map((dir) => path.join(dir, name)).find((candidate) => existsSync(candidate));
  const bold = file("LiberationSerif-Bold.ttf");
  const regular = file("LiberationSerif-Regular.ttf");
  const cjk = file("wqy-microhei.ttc");
  if (bold) GlobalFonts.registerFromPath(bold, "ShelfSerif");
  if (regular) GlobalFonts.registerFromPath(regular, "ShelfText");
  if (cjk) GlobalFonts.registerFromPath(cjk, "ShelfCjk");
  fontsReady = true;
}

export function hashString(value: string): number {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function paletteFor(id: string): Palette {
  return PALETTES[hashString(id) % PALETTES.length];
}

function motifFor(id: string): (typeof MOTIFS)[number] {
  return MOTIFS[hashString(`${id}:motif`) % MOTIFS.length];
}

function circle(ctx: Ctx, x: number, y: number, r: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function ellipse(ctx: Ctx, x: number, y: number, rx: number, ry: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

function roundBox(ctx: Ctx, x: number, y: number, w: number, h: number, radius: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fill();
}

function drawMotif(ctx: Ctx, kind: (typeof MOTIFS)[number], cx: number, cy: number, s: number, pal: Palette) {
  const fur = pal.fur;
  const dark = pal.ink;
  if (kind === "bear") {
    circle(ctx, cx - s * 0.42, cy - s * 0.46, s * 0.24, fur);
    circle(ctx, cx + s * 0.42, cy - s * 0.46, s * 0.24, fur);
    circle(ctx, cx - s * 0.42, cy - s * 0.46, s * 0.12, pal.cream);
    circle(ctx, cx + s * 0.42, cy - s * 0.46, s * 0.12, pal.cream);
    ellipse(ctx, cx, cy + s * 0.42, s * 0.62, s * 0.48, fur);
    ellipse(ctx, cx, cy + s * 0.5, s * 0.34, s * 0.26, pal.cream);
    circle(ctx, cx, cy - s * 0.02, s * 0.48, fur);
    ellipse(ctx, cx, cy + s * 0.12, s * 0.22, s * 0.16, pal.cream);
    circle(ctx, cx, cy + s * 0.06, s * 0.07, dark);
    circle(ctx, cx - s * 0.16, cy - s * 0.08, s * 0.05, dark);
    circle(ctx, cx + s * 0.16, cy - s * 0.08, s * 0.05, dark);
    circle(ctx, cx - s * 0.18, cy - s * 0.1, s * 0.018, pal.cream);
    circle(ctx, cx + s * 0.14, cy - s * 0.1, s * 0.018, pal.cream);
  } else if (kind === "bus") {
    roundBox(ctx, cx - s * 0.7, cy - s * 0.28, s * 1.4, s * 0.7, s * 0.12, pal.leaf);
    roundBox(ctx, cx - s * 0.55, cy - s * 0.16, s * 0.28, s * 0.28, s * 0.06, pal.cream);
    roundBox(ctx, cx - s * 0.16, cy - s * 0.16, s * 0.28, s * 0.28, s * 0.06, pal.cream);
    roundBox(ctx, cx + s * 0.22, cy - s * 0.16, s * 0.28, s * 0.28, s * 0.06, pal.sun);
    circle(ctx, cx - s * 0.38, cy + s * 0.48, s * 0.16, dark);
    circle(ctx, cx + s * 0.4, cy + s * 0.48, s * 0.16, dark);
    circle(ctx, cx - s * 0.38, cy + s * 0.48, s * 0.07, pal.cream);
    circle(ctx, cx + s * 0.4, cy + s * 0.48, s * 0.07, pal.cream);
  } else if (kind === "duck") {
    ellipse(ctx, cx, cy + s * 0.2, s * 0.55, s * 0.38, pal.sun);
    circle(ctx, cx + s * 0.38, cy - s * 0.22, s * 0.28, pal.sun);
    ctx.fillStyle = "#E07A3D";
    ctx.beginPath();
    ctx.moveTo(cx + s * 0.58, cy - s * 0.22);
    ctx.lineTo(cx + s * 0.92, cy - s * 0.12);
    ctx.lineTo(cx + s * 0.58, cy - s * 0.02);
    ctx.fill();
    circle(ctx, cx + s * 0.46, cy - s * 0.3, s * 0.045, dark);
    ellipse(ctx, cx - s * 0.1, cy + s * 0.18, s * 0.22, s * 0.12, "#F0B429");
  } else if (kind === "moon") {
    circle(ctx, cx, cy, s * 0.55, pal.cream);
    circle(ctx, cx + s * 0.22, cy - s * 0.12, s * 0.42, pal.bg);
    circle(ctx, cx - s * 0.7, cy - s * 0.45, s * 0.06, pal.cream);
    circle(ctx, cx + s * 0.72, cy + s * 0.1, s * 0.04, pal.cream);
    circle(ctx, cx - s * 0.2, cy + s * 0.62, s * 0.05, pal.sun);
  } else if (kind === "boat") {
    ctx.fillStyle = pal.leaf;
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.7, cy + s * 0.05);
    ctx.lineTo(cx + s * 0.7, cy + s * 0.05);
    ctx.quadraticCurveTo(cx + s * 0.4, cy + s * 0.5, cx, cy + s * 0.5);
    ctx.quadraticCurveTo(cx - s * 0.4, cy + s * 0.5, cx - s * 0.7, cy + s * 0.05);
    ctx.fill();
    ctx.fillStyle = pal.cream;
    ctx.fillRect(cx - s * 0.03, cy - s * 0.55, s * 0.06, s * 0.62);
    ctx.fillStyle = pal.sun;
    ctx.beginPath();
    ctx.moveTo(cx + s * 0.03, cy - s * 0.5);
    ctx.lineTo(cx + s * 0.48, cy - s * 0.12);
    ctx.lineTo(cx + s * 0.03, cy - s * 0.12);
    ctx.fill();
  } else if (kind === "tree") {
    ctx.fillStyle = fur;
    ctx.fillRect(cx - s * 0.08, cy + s * 0.05, s * 0.16, s * 0.5);
    circle(ctx, cx, cy - s * 0.05, s * 0.42, pal.leaf);
    circle(ctx, cx - s * 0.28, cy + s * 0.08, s * 0.28, pal.leaf);
    circle(ctx, cx + s * 0.3, cy + s * 0.06, s * 0.26, "#3E7A58");
    circle(ctx, cx - s * 0.12, cy - s * 0.08, s * 0.07, "#E05A4F");
    circle(ctx, cx + s * 0.16, cy + s * 0.02, s * 0.06, pal.sun);
  } else if (kind === "bug") {
    const greens = [pal.leaf, "#3E8A5A", "#6EAA62", pal.sun, "#E07A5F", pal.cream];
    for (let i = 0; i < 6; i += 1) {
      circle(ctx, cx - s * 0.55 + i * s * 0.22, cy + Math.sin(i) * s * 0.08, s * 0.16, greens[i]);
    }
    circle(ctx, cx - s * 0.62, cy - s * 0.08, s * 0.05, dark);
    circle(ctx, cx - s * 0.48, cy - s * 0.1, s * 0.05, dark);
  } else if (kind === "rocket") {
    ctx.fillStyle = pal.cream;
    ctx.beginPath();
    ctx.moveTo(cx, cy - s * 0.7);
    ctx.lineTo(cx + s * 0.28, cy + s * 0.15);
    ctx.lineTo(cx - s * 0.28, cy + s * 0.15);
    ctx.fill();
    ctx.fillStyle = pal.leaf;
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.28, cy - s * 0.05);
    ctx.lineTo(cx - s * 0.58, cy + s * 0.28);
    ctx.lineTo(cx - s * 0.16, cy + s * 0.18);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx + s * 0.28, cy - s * 0.05);
    ctx.lineTo(cx + s * 0.58, cy + s * 0.28);
    ctx.lineTo(cx + s * 0.16, cy + s * 0.18);
    ctx.fill();
    circle(ctx, cx, cy - s * 0.18, s * 0.1, pal.sun);
    ctx.fillStyle = "#E05A4F";
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.12, cy + s * 0.15);
    ctx.lineTo(cx + s * 0.12, cy + s * 0.15);
    ctx.lineTo(cx, cy + s * 0.48);
    ctx.fill();
  } else if (kind === "fox") {
    ctx.fillStyle = "#E07A3D";
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.5, cy - s * 0.15);
    ctx.lineTo(cx - s * 0.28, cy - s * 0.62);
    ctx.lineTo(cx - s * 0.05, cy - s * 0.2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx + s * 0.5, cy - s * 0.15);
    ctx.lineTo(cx + s * 0.28, cy - s * 0.62);
    ctx.lineTo(cx + s * 0.05, cy - s * 0.2);
    ctx.fill();
    circle(ctx, cx, cy + s * 0.05, s * 0.42, "#E07A3D");
    ellipse(ctx, cx, cy + s * 0.16, s * 0.18, s * 0.14, pal.cream);
    circle(ctx, cx, cy + s * 0.1, s * 0.05, dark);
    circle(ctx, cx - s * 0.14, cy - s * 0.02, s * 0.045, dark);
    circle(ctx, cx + s * 0.14, cy - s * 0.02, s * 0.045, dark);
  } else {
    ellipse(ctx, cx, cy, s * 0.62, s * 0.32, pal.leaf);
    ctx.fillStyle = pal.leaf;
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.55, cy);
    ctx.lineTo(cx - s * 0.95, cy - s * 0.28);
    ctx.lineTo(cx - s * 0.95, cy + s * 0.28);
    ctx.fill();
    circle(ctx, cx + s * 0.28, cy - s * 0.06, s * 0.06, dark);
    circle(ctx, cx + s * 0.3, cy - s * 0.08, s * 0.02, pal.cream);
  }
}

function wrapLines(ctx: Ctx, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [text];
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (ctx.measureText(next).width <= maxWidth) current = next;
    else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function drawWrapped(ctx: Ctx, text: string, cx: number, top: number, maxWidth: number, fontCss: string, color: string, lineGap: number) {
  ctx.font = fontCss;
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  const lines = wrapLines(ctx, text, maxWidth).slice(0, 4);
  lines.forEach((line, index) => {
    ctx.fillText(line, cx, top + index * lineGap);
  });
  return lines.length;
}

function cjkFont(size: number) {
  return `${size}px ShelfCjk, ShelfSerif`;
}

export function coverPng(book: Book): Buffer {
  ensureFonts();
  const width = 900;
  const height = 1200;
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext("2d");
  const pal = paletteFor(book.id);
  ctx.fillStyle = pal.bg;
  ctx.fillRect(0, 0, width, height);
  ellipse(ctx, 680, 210, 150, 150, pal.sun);
  ellipse(ctx, 470, 980, 620, 230, pal.hill);
  drawMotif(ctx, motifFor(book.id), 450, 560, 280, pal);
  circle(ctx, 118, 118, 58, pal.cream);
  ctx.fillStyle = pal.ink;
  ctx.font = `${book.label.length > 2 ? 32 : 40}px ShelfSerif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(book.label || "•", 118, 122);
  const stamp = "示範";
  circle(ctx, 782, 118, 52, pal.ink);
  ctx.fillStyle = pal.cream;
  ctx.font = cjkFont(28);
  ctx.textBaseline = "middle";
  ctx.fillText(stamp, 782, 120);
  const cjk = /[\u3400-\u9fff]/.test(book.title);
  ctx.font = cjk ? cjkFont(54) : "58px ShelfSerif";
  const rough = wrapLines(ctx, book.title, 680);
  const size = rough.length > 2 ? 40 : rough.length > 1 ? 48 : 56;
  const used = cjk ? cjkFont(size) : `${size}px ShelfSerif`;
  ctx.font = used;
  const lines = wrapLines(ctx, book.title, 680).slice(0, 3);
  const lineGap = size + 8;
  const boxH = lines.length * lineGap + 48;
  const boxY = 1148 - boxH;
  roundBox(ctx, 64, boxY, 772, boxH, 32, pal.cream);
  ctx.fillStyle = pal.ink;
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  lines.forEach((line, index) => {
    ctx.fillText(line, 450, boxY + 24 + index * lineGap);
  });
  return canvas.toBuffer("image/png");
}

const HEROES = ["A little lantern", "A small boat", "A red kite", "A yellow duck", "Two good friends", "A quiet fox", "A round moon", "A green bus"];
const PLACES = ["a warm green hill", "a bright blue puddle", "the wide market street", "a very tall tree", "the little station", "a sandy path", "a garden gate"];
const FRIENDS = ["a bear", "a fox", "a duck", "a child", "a cat", "a bird"];
const SOUNDS = ["the wind", "a soft song", "the rain on the leaves", "the waves", "a small bell"];
const SKIES = ["gold", "pink", "deep blue", "soft violet", "amber"];

function storyLines(book: Book): string[] {
  const h = hashString(book.id);
  const pick = <T,>(list: T[], salt: number) => list[(h + salt) % list.length];
  return [
    `${pick(HEROES, 1)} went out to see the day.`,
    `It passed ${pick(PLACES, 2)}.`,
    `${pick(FRIENDS, 3)[0].toUpperCase()}${pick(FRIENDS, 3).slice(1)} waved hello.`,
    `They listened to ${pick(SOUNDS, 4)}.`,
    `The sky turned ${pick(SKIES, 5)}, and it was time to rest.`,
  ];
}

function storyPage(book: Book, line: string, index: number): Buffer {
  ensureFonts();
  const width = 900;
  const height = 1200;
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext("2d");
  const pal = paletteFor(`${book.id}:${index}`);
  ctx.fillStyle = pal.cream;
  ctx.fillRect(0, 0, width, height);
  roundBox(ctx, 50, 50, 800, 760, 40, pal.bg);
  ellipse(ctx, 700, 180, 90, 90, pal.sun);
  drawMotif(ctx, motifFor(`${book.id}:${index}`), 450, 420, 240, pal);
  ctx.fillStyle = pal.ink;
  ctx.font = "22px ShelfText, ShelfSerif";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(String(index + 1), 78, 92);
  drawWrapped(ctx, line, 450, 900, 760, "42px ShelfText, ShelfSerif", pal.ink, 56);
  return canvas.toBuffer("image/png");
}

function endPage(book: Book): Buffer {
  ensureFonts();
  const width = 900;
  const height = 1200;
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext("2d");
  const pal = paletteFor(book.id);
  ctx.fillStyle = "#243044";
  ctx.fillRect(0, 0, width, height);
  circle(ctx, 450, 430, 160, "#F6E7B2");
  circle(ctx, 520, 390, 130, "#243044");
  for (const [x, y, r] of [[140, 180, 8], [760, 240, 6], [200, 300, 4], [700, 140, 5]] as const) {
    circle(ctx, x, y, r, pal.cream);
  }
  ctx.fillStyle = pal.cream;
  ctx.textAlign = "center";
  ctx.font = "84px ShelfSerif";
  ctx.textBaseline = "middle";
  ctx.fillText("The End", 450, 820);
  ctx.font = "36px ShelfText, ShelfSerif";
  ctx.fillText("Good night.", 450, 910);
  return canvas.toBuffer("image/png");
}

export function storyPngs(book: Book): Buffer[] {
  const lines = storyLines(book);
  return [coverPng(book), ...lines.map((line, index) => storyPage(book, line, index)), endPage(book)];
}

export function worksheetPng(book: Book): Buffer {
  ensureFonts();
  const width = 900;
  const height = 1200;
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext("2d");
  const pal = paletteFor(book.id);
  ctx.fillStyle = "#FFF9F1";
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = pal.bg;
  ctx.fillRect(0, 0, width, 28);
  ctx.fillStyle = pal.ink;
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  const titleFont = /[\u3400-\u9fff]/.test(book.title) ? cjkFont(40) : "40px ShelfSerif";
  drawWrapped(ctx, book.title, 450, 70, 760, titleFont, pal.ink, 48);
  ctx.font = "32px ShelfText, ShelfSerif";
  ctx.fillText("Color the big shapes.", 450, 230);
  ctx.lineWidth = 8;
  ctx.strokeStyle = pal.leaf;
  ctx.beginPath();
  ctx.arc(250, 460, 90, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = pal.bg;
  ctx.beginPath();
  ctx.roundRect(430, 370, 180, 180, 24);
  ctx.stroke();
  ctx.strokeStyle = "#E07A3D";
  ctx.beginPath();
  ctx.moveTo(760, 360);
  ctx.lineTo(830, 500);
  ctx.lineTo(690, 500);
  ctx.closePath();
  ctx.stroke();
  ctx.fillStyle = pal.ink;
  ctx.font = "32px ShelfText, ShelfSerif";
  ctx.fillText("Trace the lines.", 450, 640);
  ctx.strokeStyle = "#D7C4A8";
  ctx.lineWidth = 3;
  for (let i = 0; i < 6; i += 1) {
    const y = 740 + i * 64;
    ctx.beginPath();
    ctx.moveTo(120, y);
    ctx.lineTo(780, y);
    ctx.stroke();
  }
  ctx.font = cjkFont(24);
  ctx.fillStyle = pal.bg;
  ctx.fillText("示範學習單", 450, 1140);
  return canvas.toBuffer("image/png");
}
