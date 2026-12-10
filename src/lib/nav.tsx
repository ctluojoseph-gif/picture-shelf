"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { BASE_PATH } from "./config";

type LocationState = { pathname: string; search: string; ready: boolean };

type NavValue = LocationState & { push: (href: string) => void; back: () => void };

type ShelfHistory = { shelf?: number; index?: number };

const NavContext = createContext<NavValue | null>(null);

export function toHref(input: string): string {
  const url = new URL(input, "https://shelf.local");
  let path = url.pathname;
  if (!path.endsWith("/")) path += "/";
  return `${BASE_PATH}${path}${url.search}`;
}

export function parsePath(fullPathname: string, search: string): { pathname: string; search: string } {
  let path = fullPathname;
  if (path.startsWith(BASE_PATH)) path = path.slice(BASE_PATH.length) || "/";
  if (path.length > 1 && path.endsWith("/")) path = path.slice(0, -1);
  if (!path.startsWith("/")) path = `/${path}`;
  return { pathname: path, search };
}

function readWindow(): { pathname: string; search: string } {
  if (typeof window === "undefined") return { pathname: "/", search: "" };
  return parsePath(window.location.pathname, window.location.search);
}

export function NavProvider({ children }: { children: React.ReactNode }) {
  const [loc, setLoc] = useState<LocationState>({ pathname: "/", search: "", ready: false });

  useEffect(() => {
    const state = window.history.state as ShelfHistory | null;
    if (!state?.shelf) window.history.replaceState({ shelf: 1, index: 0 }, "", window.location.href);
    const read = () => {
      const next = readWindow();
      setLoc({ ...next, ready: true });
    };
    read();
    window.addEventListener("shelf-pop", read);
    window.addEventListener("popstate", read);
    return () => {
      window.removeEventListener("shelf-pop", read);
      window.removeEventListener("popstate", read);
    };
  }, []);

  const value = useMemo<NavValue>(() => {
    const push = (href: string) => {
      const url = toHref(href);
      const current = `${window.location.pathname}${window.location.search}`;
      if (current !== url) {
        const index = Number((window.history.state as ShelfHistory | null)?.index ?? 0) + 1;
        window.history.pushState({ shelf: 1, index }, "", url);
      }
      const next = readWindow();
      setLoc({ ...next, ready: true });
    };
    return {
      ...loc,
      push,
      back: () => {
        const state = window.history.state as ShelfHistory | null;
        if (state?.shelf && Number(state.index) > 0) {
          window.history.back();
          return;
        }
        push("/");
      },
    };
  }, [loc]);

  return <NavContext.Provider value={value}>{children}</NavContext.Provider>;
}

function useNav(): NavValue {
  const value = useContext(NavContext);
  if (!value) throw new Error("nav missing");
  return value;
}

export function usePathname(): string {
  return useNav().pathname;
}

export function useSearchParams(): URLSearchParams {
  return new URLSearchParams(useNav().search);
}

export function useRouter(): { push: (href: string) => void; back: () => void } {
  const { push, back } = useNav();
  return { push, back };
}

export function useNavReady(): boolean {
  return useNav().ready;
}
