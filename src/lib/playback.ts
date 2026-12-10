const AUDIO_BAD = new Set(["wma", "ra", "ram", "asf", "aiff", "aif", "mid", "midi"]);
const VIDEO_BAD = new Set(["wmv", "avi", "flv", "rm", "rmvb"]);
const AUDIO_RANK = ["mp3", "m4a", "aac", "mp4", "m4b", "wav", "ogg", "opus", "flac", "webm", "caf"];

type Named = { name: string; mimeType?: string | null };

function extension(name: string): string {
  const match = /\.([a-z0-9]+)$/i.exec(name.trim());
  return (match?.[1] ?? "").toLowerCase();
}

export function formatLabel(name: string): string {
  const ext = extension(name);
  return ext ? ext.toUpperCase() : "未知";
}

function probe(mime: string, video: boolean): boolean {
  if (typeof document === "undefined" || !mime) return false;
  const el = document.createElement(video ? "video" : "audio");
  const support = el.canPlayType(mime);
  return support === "probably" || support === "maybe";
}

function audioMimes(ext: string, mimeType?: string | null): string[] {
  const hinted = (mimeType || "").toLowerCase();
  const list = [
    ext === "mp3" ? "audio/mpeg" : "",
    ext === "m4a" || ext === "m4b" || ext === "aac" || ext === "mp4" ? "audio/mp4" : "",
    ext === "wav" ? "audio/wav" : "",
    ext === "ogg" ? "audio/ogg" : "",
    ext === "opus" ? "audio/ogg; codecs=opus" : "",
    ext === "flac" ? "audio/flac" : "",
    ext === "webm" ? "audio/webm" : "",
    hinted.startsWith("audio/") ? hinted : "",
  ];
  return list.filter(Boolean);
}

function blockedByMime(file: Named): boolean {
  const mime = (file.mimeType || "").toLowerCase();
  return /flv|x-ms-wmv|x-msvideo|x-ms-wma|realmedia|realaudio|realvideo|x-pn-real/.test(mime);
}

export function isPlayableAudio(file: Named): boolean {
  if (blockedByMime(file)) return false;
  const ext = extension(file.name);
  if (AUDIO_BAD.has(ext)) return false;
  const mimes = audioMimes(ext, file.mimeType);
  if (mimes.some((mime) => probe(mime, false))) return true;
  if (typeof document === "undefined") return AUDIO_RANK.includes(ext);
  return false;
}

export function isPlayableVideo(file: Named): boolean {
  if (blockedByMime(file)) return false;
  const ext = extension(file.name);
  if (VIDEO_BAD.has(ext)) return false;
  const hinted = (file.mimeType || "").toLowerCase();
  const mimes = [ext === "mp4" || ext === "m4v" ? "video/mp4" : "", ext === "webm" ? "video/webm" : "", ext === "mov" ? "video/quicktime" : "", hinted.startsWith("video/") ? hinted : ""].filter(Boolean);
  if (mimes.some((mime) => probe(mime, true))) return true;
  if (typeof document === "undefined") return ["mp4", "m4v", "webm", "mov"].includes(ext);
  return false;
}

export function playableAudios<T extends Named>(files: T[]): T[] {
  return files
    .filter((file) => isPlayableAudio(file))
    .sort((a, b) => AUDIO_RANK.indexOf(extension(a.name)) - AUDIO_RANK.indexOf(extension(b.name)) || a.name.localeCompare(b.name));
}

export function unsupportedNote(name: string): string {
  return `這個檔案是 ${formatLabel(name)} 格式，瀏覽器無法播放`;
}

export type UnsupportedFile = { name: string; kind: "audio" | "video" };

export function unsupportedOnly<T extends Named & { role?: string }>(audios: T[], videos: T[]): UnsupportedFile[] {
  const out: UnsupportedFile[] = [];
  if (audios.length > 0 && !audios.some((file) => isPlayableAudio(file))) {
    for (const file of audios) out.push({ name: file.name, kind: "audio" });
  }
  if (videos.length > 0 && !videos.some((file) => isPlayableVideo(file))) {
    for (const file of videos) out.push({ name: file.name, kind: "video" });
  }
  return out;
}
