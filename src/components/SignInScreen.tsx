"use client";

import Link from "./Link";
import { useShelf } from "./session";
import { GOOGLE_CLIENT_PLACEHOLDER } from "@/lib/config";

export function SignInScreen() {
  const shelf = useShelf();
  return (
    <main className="signin">
      <section className="card">
        <span className="mark" aria-hidden />
        <h1>繪本書架</h1>
        <p>聽故事、自己看，或一起讀。登入之後，iPad 和電腦會共用讀到哪裡、聽到哪裡。</p>
        <button className="solid big-start" onClick={() => void shelf.signInGoogle()} disabled={!shelf.clientIdOk}>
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
