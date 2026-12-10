"use client";

import { useEffect, useState } from "react";
import Link from "./Link";
import { useShelf } from "./session";
import { GOOGLE_CLIENT_PLACEHOLDER } from "@/lib/config";
import { detectInAppBrowser } from "@/lib/in-app-browser";

export function SignInScreen() {
  const shelf = useShelf();
  const [copied, setCopied] = useState(false);
  const [externalHref, setExternalHref] = useState("");

  useEffect(() => {
    const kind = detectInAppBrowser(navigator.userAgent);
    if (kind) document.documentElement.dataset.inapp = kind;
    else delete document.documentElement.dataset.inapp;
    const url = new URL(window.location.href);
    url.searchParams.set("openExternalBrowser", "1");
    setExternalHref(url.toString());
  }, []);

  async function copyUrl() {
    const url = window.location.href;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      const area = document.createElement("textarea");
      area.value = url;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.left = "-9999px";
      document.body.appendChild(area);
      area.select();
      document.execCommand("copy");
      area.remove();
    }
    setCopied(true);
  }

  return (
    <main className="signin">
      <section className="card">
        <span className="mark" aria-hidden />
        <h1>繪本書架</h1>
        <p>聽故事、自己看，或一起讀。登入之後，iPad 和電腦會共用讀到哪裡、聽到哪裡。</p>
        <div className="inapp-hint">
          <p>請改用 Safari（或 Chrome）開啟這個網址才能登入</p>
          <button type="button" className="solid" onClick={() => void copyUrl()}>{copied ? "已複製" : "複製網址"}</button>
          <a className="ghost line-open" href={externalHref || "#"}>用瀏覽器開啟</a>
        </div>
        <button className="solid big-start google-start" onClick={() => void shelf.signInGoogle()} disabled={!shelf.clientIdOk}>
          用 Google 帳號開始
        </button>
        {!shelf.clientIdOk ? (
          <p className="warn">還沒有設定 Google 用戶端 ID（{GOOGLE_CLIENT_PLACEHOLDER}）。可以先看示範書架，或到設定看怎麼完成。</p>
        ) : (
          <p>請用測試使用者裡的那個 Gmail。這個書架只會讀取檔案，不會修改或刪除。</p>
        )}
        {shelf.error ? <p className="warn">{shelf.error}</p> : null}
        <div className="top-actions" style={{ justifyContent: "center" }}>
          <button className="ghost" onClick={() => void shelf.enterDemo()}>先看示範書架</button>
          <Link className="ghost" href="/settings">設定</Link>
        </div>
      </section>
    </main>
  );
}
