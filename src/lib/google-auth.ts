"use client";

import { GOOGLE_CLIENT_ID, GOOGLE_SCOPES, clientIdReady } from "./config";

type TokenClient = {
  requestAccessToken: (opts: { prompt: "" | "consent" }) => void;
};

type TokenResponse = {
  access_token?: string;
  expires_in?: number;
  error?: string;
};

declare global {
  interface Window {
    google?: {
      accounts: {
        oauth2: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            callback: (response: TokenResponse) => void;
            error_callback?: (error: { type?: string }) => void;
          }) => TokenClient;
          revoke: (token: string, done?: () => void) => void;
        };
      };
    };
  }
}

export type AccessToken = { accessToken: string; expiresAt: number };

export const TOKEN_STORAGE_KEY = "picture-shelf-token";

let client: TokenClient | null = null;
let pending: ((token: AccessToken | null) => void) | null = null;
let current: AccessToken | null = readStoredToken();
const listeners = new Set<(token: string) => void>();

function readStoredToken(): AccessToken | null {
  if (typeof sessionStorage === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(TOKEN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AccessToken;
    if (!parsed?.accessToken || !parsed.expiresAt) return null;
    if (parsed.expiresAt < Date.now() + 15_000) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeStoredToken(token: AccessToken | null) {
  if (typeof sessionStorage === "undefined") return;
  try {
    if (!token) sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    else sessionStorage.setItem(TOKEN_STORAGE_KEY, JSON.stringify(token));
  } catch {
    /* private mode can refuse storage; the in-memory token still works */
  }
}

function loadScript(): Promise<void> {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-gis="1"]');
    if (existing) {
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener("error", () => reject(new Error("gis")), { once: true });
      return;
    }
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.dataset.gis = "1";
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("gis"));
    document.head.appendChild(script);
  });
}

async function tokenClient(): Promise<TokenClient> {
  if (!clientIdReady()) throw new Error("missing-client");
  await loadScript();
  if (!window.google?.accounts?.oauth2) throw new Error("gis");
  if (!client) {
    client = window.google.accounts.oauth2.initTokenClient({
      client_id: GOOGLE_CLIENT_ID,
      scope: GOOGLE_SCOPES,
      callback: (response) => {
        const done = pending;
        pending = null;
        if (!response.access_token) {
          done?.(null);
          return;
        }
        const expiresIn = Number(response.expires_in ?? 3600);
        current = { accessToken: response.access_token, expiresAt: Date.now() + expiresIn * 1000 };
        writeStoredToken(current);
        listeners.forEach((listener) => listener(current!.accessToken));
        publishAccessToken(current.accessToken);
        done?.(current);
      },
      error_callback: () => {
        const done = pending;
        pending = null;
        done?.(null);
      },
    });
  }
  return client;
}

export function restoreAccessToken(): string {
  const stored = readStoredToken();
  if (!stored) return "";
  current = stored;
  return stored.accessToken;
}

export function getAccessToken(): string {
  if (!current || current.expiresAt < Date.now() + 15_000) return "";
  return current.accessToken;
}

export function tokenExpiresAt(): number {
  return current?.expiresAt ?? 0;
}

export function subscribeAccessToken(listener: (token: string) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export async function requestAccessToken(prompt: "" | "consent"): Promise<AccessToken | null> {
  const tokenApi = await tokenClient();
  return new Promise((resolve) => {
    pending = resolve;
    try {
      tokenApi.requestAccessToken({ prompt });
    } catch {
      pending = null;
      resolve(null);
    }
  });
}

export function revokeAccessToken(): void {
  const token = current?.accessToken;
  current = null;
  writeStoredToken(null);
  if (token && window.google?.accounts?.oauth2) {
    window.google.accounts.oauth2.revoke(token, () => undefined);
  }
  listeners.forEach((listener) => listener(""));
  publishAccessToken("");
}

export function publishAccessToken(token: string): void {
  if (typeof navigator === "undefined" || !navigator.serviceWorker) return;
  const send = (worker: ServiceWorker | null | undefined) => worker?.postMessage({ type: "token", token });
  send(navigator.serviceWorker.controller);
  void navigator.serviceWorker.ready.then((registration) => send(registration.active)).catch(() => undefined);
}
