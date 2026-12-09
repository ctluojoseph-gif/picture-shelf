import { timingSafeEqual } from "node:crypto";
import { requireIdentity } from "../../cursor/identity.js";

export type Person = {
  verified: true;
  kind: "person";
  sub: string;
  email: string;
  name: string;
  stage: "production" | "preview";
  simulated: boolean;
};

const PRIVATE = { "cache-control": "private, no-store" };

export async function personOrResponse(request: Request): Promise<Person | Response> {
  const identity = (await requireIdentity(request)) as Person | Response | { verified: false; kind?: string };
  if (identity instanceof Response) return identity;
  if (!("verified" in identity) || !identity.verified || identity.kind !== "person") {
    return Response.json({ error: "請用本人帳號開啟這個書架" }, { status: 403, headers: PRIVATE });
  }
  return identity;
}

export function viewerKey(person: Person): string {
  const stage = person.stage === "preview" ? "preview" : "production";
  return `${stage}:${person.sub}`;
}

export function forbidCrossSite(request: Request): Response | null {
  const site = request.headers.get("sec-fetch-site");
  if (site === "same-origin" || site === "none") return null;
  if (site) return new Response("不接受跨站請求", { status: 403 });
  const origin = request.headers.get("origin");
  if (!origin || origin === "null") return new Response("缺少來源", { status: 403 });
  return null;
}

export function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

export const privateJson = PRIVATE;
