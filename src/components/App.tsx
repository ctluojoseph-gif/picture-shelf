"use client";

import { useNavReady, usePathname, useSearchParams } from "@/lib/nav";
import { BookScreen } from "./BookScreen";
import { ListenScreen } from "./ListenScreen";
import { SettingsScreen } from "./SettingsScreen";
import { SheetScreen } from "./SheetScreen";
import { ShelfApp } from "./ShelfApp";
import { SignInScreen } from "./SignInScreen";
import { useShelf } from "./session";

export function App() {
  const ready = useNavReady();
  const pathname = usePathname();
  const search = useSearchParams();
  const shelf = useShelf();

  if (!ready || shelf.status === "booting") {
    return (
      <main className="page">
        <p>正在打開書架…</p>
      </main>
    );
  }

  if (pathname === "/settings") return <SettingsScreen />;

  if (shelf.status === "signin" || (shelf.status === "error" && !shelf.home)) {
    return <SignInScreen />;
  }

  const listen = pathname.match(/^\/listen\/([^/]+)$/);
  if (listen) return <ListenScreen bookId={decodeURIComponent(listen[1])} />;
  const sheet = pathname.match(/^\/sheet\/([^/]+)\/([^/]+)$/);
  if (sheet) return <SheetScreen bookId={decodeURIComponent(sheet[1])} fileId={decodeURIComponent(sheet[2])} />;
  const book = pathname.match(/^\/book\/([^/]+)$/);
  if (book) {
    const mode = search.get("mode");
    return (
      <BookScreen
        bookId={decodeURIComponent(book[1])}
        initialMode={mode === "read" || mode === "along" ? mode : null}
      />
    );
  }
  return <ShelfApp />;
}
