import { personOrResponse, safeEqual, viewerKey } from "@/lib/auth";
import { googleEmail, redirectUri, saveConnection } from "@/lib/google";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function cookieValue(request: Request, name: string): string {
  const header = request.headers.get("cookie") ?? "";
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return decodeURIComponent(rest.join("="));
  }
  return "";
}

function go(path: string, clear: boolean) {
  const headers = new Headers({ location: path, "cache-control": "private, no-store" });
  if (clear) headers.append("set-cookie", "ps_oauth=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0");
  return new Response(null, { status: 302, headers });
}

export async function GET(request: Request) {
  const person = await personOrResponse(request);
  if (person instanceof Response) return person;
  const url = new URL(request.url);
  const error = url.searchParams.get("error");
  if (error) return go("/settings?google=denied", true);
  const code = url.searchParams.get("code") ?? "";
  const state = url.searchParams.get("state") ?? "";
  const saved = cookieValue(request, "ps_oauth");
  if (!code || !state || !saved || !safeEqual(state, saved)) return go("/settings?google=state", true);
  const uri = redirectUri();
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!uri || !clientId || !clientSecret) return go("/settings?google=missing", true);
  const body = new URLSearchParams({
    code,
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: uri,
    grant_type: "authorization_code",
  });
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!response.ok) return go("/settings?google=token", true);
  const json = (await response.json()) as { access_token?: string; refresh_token?: string; expires_in?: number };
  if (!json.access_token || !json.refresh_token) return go("/settings?google=norefresh", true);
  const email = await googleEmail(json.access_token);
  await saveConnection(viewerKey(person), json.refresh_token, json.access_token, Number(json.expires_in ?? 3600), email);
  return go("/settings?google=connected", true);
}
