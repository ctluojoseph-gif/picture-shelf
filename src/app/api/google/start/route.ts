import { randomBytes } from "node:crypto";
import { personOrResponse } from "@/lib/auth";
import { redirectUri } from "@/lib/google";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const person = await personOrResponse(request);
  if (person instanceof Response) return person;
  const uri = redirectUri();
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!uri || !clientId || !process.env.GOOGLE_CLIENT_SECRET) {
    return new Response(null, { status: 302, headers: { location: "/settings?google=missing" } });
  }
  const state = randomBytes(24).toString("hex");
  const auth = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  auth.searchParams.set("client_id", clientId);
  auth.searchParams.set("redirect_uri", uri);
  auth.searchParams.set("response_type", "code");
  auth.searchParams.set("scope", "https://www.googleapis.com/auth/drive.readonly");
  auth.searchParams.set("access_type", "offline");
  auth.searchParams.set("prompt", "consent");
  auth.searchParams.set("state", state);
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  const headers = new Headers({
    location: auth.toString(),
    "set-cookie": `ps_oauth=${state}; HttpOnly; SameSite=Lax; Path=/; Max-Age=600${secure}`,
    "cache-control": "private, no-store",
  });
  return new Response(null, { status: 302, headers });
}
