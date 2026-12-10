/** GitHub Pages project site. Asset and router prefix, no trailing slash. */
export const BASE_PATH = "/picture-shelf";

/**
 * Public OAuth client id, inlined at build time from NEXT_PUBLIC_GOOGLE_CLIENT_ID.
 * This is not a secret. An empty value means the published build has no client yet.
 */
export const GOOGLE_CLIENT_ID = (process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? "").trim();

export const GOOGLE_CLIENT_PLACEHOLDER = "你的用戶端 ID.apps.googleusercontent.com";

export function clientIdReady(): boolean {
  return GOOGLE_CLIENT_ID.length > 20 && !GOOGLE_CLIENT_ID.includes("YOUR_") && GOOGLE_CLIENT_ID.includes(".apps.googleusercontent.com");
}

export const GOOGLE_SCOPES = [
  "https://www.googleapis.com/auth/drive.readonly",
  "https://www.googleapis.com/auth/drive.appdata",
].join(" ");

export const JAVASCRIPT_ORIGIN = "https://ctluojoseph-gif.github.io";

export const PROGRESS_FILE_NAME = "picture-shelf-progress.json";

export function asset(path: string): string {
  const suffix = path.startsWith("/") ? path : `/${path}`;
  return `${BASE_PATH}${suffix}`;
}

/** Same-origin URL the service worker proxies to Drive with an Authorization header. */
export function mediaPath(fileId: string): string {
  return asset(`/media/${encodeURIComponent(fileId)}`);
}
