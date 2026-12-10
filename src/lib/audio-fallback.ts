import { asset } from "./config";
import { getAccessToken } from "./google-auth";

export async function fallbackAudioBlob(fileId: string): Promise<string> {
  const sample = fileId.startsWith("mockaudio-")
    ? asset("/sample/read-aloud.wav")
    : fileId.startsWith("mockvideo-")
      ? asset("/sample/film.mp4")
      : "";
  const response = sample
    ? await fetch(sample)
    : await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`, {
        headers: { authorization: `Bearer ${getAccessToken()}` },
      });
  if (!response.ok) throw new Error(String(response.status));
  return URL.createObjectURL(await response.blob());
}
