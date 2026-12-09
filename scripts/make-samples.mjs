// One-off generator for public/sample. Not part of the Pages build.
// It needs the optional packages pdf-lib and @napi-rs/canvas, which this app does not install.
import { writeFileSync } from "node:fs";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { createCanvas } from "@napi-rs/canvas";

const pages = [
  "A green bus went out to see the day.",
  "The wheels on the bus went round and round.",
  "Brown bear, brown bear, what do you see?",
  "Five little monkeys jumping on the bed.",
  "The little engine said, I think I can.",
  "Time to turn the page and say good night.",
];

const pdf = await PDFDocument.create();
const font = await pdf.embedFont(StandardFonts.TimesRoman);
const bold = await pdf.embedFont(StandardFonts.TimesRomanBold);
for (let index = 0; index < pages.length; index += 1) {
  const page = pdf.addPage([720, 960]);
  page.drawRectangle({ x: 0, y: 0, width: 720, height: 960, color: rgb(0.97, 0.93, 0.86) });
  page.drawRectangle({ x: 48, y: 48, width: 624, height: 864, borderColor: rgb(0.55, 0.32, 0.2), borderWidth: 3 });
  page.drawText(`Page ${index + 1}`, { x: 72, y: 820, size: 42, font: bold, color: rgb(0.45, 0.25, 0.16) });
  page.drawText(pages[index], { x: 72, y: 740, size: 22, font, color: rgb(0.2, 0.14, 0.1) });
  page.drawText("Picture Shelf sample", { x: 72, y: 120, size: 16, font, color: rgb(0.4, 0.28, 0.18) });
}
writeFileSync("public/sample/book.pdf", await pdf.save());

const sheet = await PDFDocument.create();
const sheetPage = sheet.addPage([720, 960]);
sheetPage.drawText("Worksheet", { x: 72, y: 860, size: 36, font: bold, color: rgb(0.2, 0.14, 0.1) });
sheetPage.drawText("Draw your favorite page.", { x: 72, y: 800, size: 20, font, color: rgb(0.2, 0.14, 0.1) });
writeFileSync("public/sample/sheet.pdf", await sheet.save());

const canvas = createCanvas(900, 1200);
const ctx = canvas.getContext("2d");
const sky = ctx.createLinearGradient(0, 0, 0, 1200);
sky.addColorStop(0, "#f6d7a8");
sky.addColorStop(1, "#e7b07a");
ctx.fillStyle = sky;
ctx.fillRect(0, 0, 900, 1200);
ctx.fillStyle = "#c4654a";
ctx.fillRect(70, 160, 760, 820);
ctx.fillStyle = "#fff8ee";
ctx.fillRect(110, 210, 680, 720);
ctx.fillStyle = "#2f6b4f";
ctx.beginPath();
ctx.arc(450, 520, 120, 0, Math.PI * 2);
ctx.fill();
ctx.fillStyle = "#3a2718";
ctx.font = "bold 72px serif";
ctx.fillText("Story", 300, 860);
writeFileSync("public/sample/cover.png", canvas.toBuffer("image/png"));

const sampleRate = 22050;
const seconds = 24;
const samples = sampleRate * seconds;
const data = Buffer.alloc(samples * 2);
for (let i = 0; i < samples; i += 1) {
  const t = i / sampleRate;
  const env = Math.min(1, i / 1500, (samples - i) / 1500);
  const tone = Math.sin(2 * Math.PI * 440 * t) * 0.55 + Math.sin(2 * Math.PI * 554.37 * t) * 0.25;
  data.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(tone * env * 12000))), i * 2);
}
const header = Buffer.alloc(44);
header.write("RIFF", 0);
header.writeUInt32LE(36 + data.length, 4);
header.write("WAVE", 8);
header.write("fmt ", 12);
header.writeUInt32LE(16, 16);
header.writeUInt16LE(1, 20);
header.writeUInt16LE(1, 22);
header.writeUInt32LE(sampleRate, 24);
header.writeUInt32LE(sampleRate * 2, 28);
header.writeUInt16LE(2, 32);
header.writeUInt16LE(16, 34);
header.write("data", 36);
header.writeUInt32LE(data.length, 40);
writeFileSync("public/sample/read-aloud.wav", Buffer.concat([header, data]));
console.log("sample media written");
