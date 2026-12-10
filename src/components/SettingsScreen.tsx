"use client";

import Link from "./Link";
import { BackBar } from "./BackBar";
import { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_PLACEHOLDER, JAVASCRIPT_ORIGIN, clientIdReady } from "@/lib/config";
import { useShelf } from "./session";
import { unsupportedOnly } from "@/lib/playback";

export function SettingsScreen() {
  const shelf = useShelf();
  const ready = clientIdReady();
  const unsupported = (shelf.home?.shelves ?? []).flatMap((shelfItem) =>
    shelfItem.books
      .map((book) => ({ book, files: unsupportedOnly(book.audios, book.videos) }))
      .filter((item) => item.files.length > 0),
  );
  return (
    <main className="page settings has-back">
      <BackBar />
      <header className="topbar">
        <Link href="/" className="brand">
          <span className="mark" aria-hidden />
          <span>
            <h1>設定</h1>
            <p>{shelf.demo ? "示範書架" : shelf.email ? `已登入 ${shelf.email}` : "連接 Google 雲端硬碟"}</p>
          </span>
        </Link>
      </header>
      {shelf.error ? <div className="banner">{shelf.error}</div> : null}

      <section className="card">
        <h2>雲端硬碟</h2>
        {shelf.demo ? <p>現在是示範書架。書名是範例，朗讀、繪本、學習單和影片也是示範檔。</p> : null}
        {!shelf.demo && shelf.status === "ready" ? (
          <p className="ok">已用 Google 帳號讀取雲端硬碟{shelf.email ? `：${shelf.email}` : ""}。這個書架只會讀取檔案，不會修改、移動或刪除。閱讀進度存在這個應用自己的隱藏資料夾。</p>
        ) : null}
        {shelf.status === "signin" ? <p>尚未登入。</p> : null}
        <p>
          用戶端 ID：{ready ? <span className="ok">已設定</span> : <span className="warn">尚未設定</span>}
          {ready ? <span className="mono"> {GOOGLE_CLIENT_ID}</span> : null}
        </p>
        <div className="top-actions">
          <button className="solid" onClick={() => void shelf.signInGoogle()} disabled={!ready}>用 Google 帳號開始</button>
          <button className="ghost" onClick={() => void shelf.enterDemo()}>先看示範書架</button>
          {shelf.status === "ready" ? <button className="ghost" onClick={shelf.signOut}>登出</button> : null}
        </div>
      </section>

      <section className="card">
        {!ready ? <p className="warn">還沒有 Google 用戶端 ID，所以還不能登入你的雲端硬碟。下面做一次就好。</p> : <p className="ok">用戶端 ID 已放進這個網站。若登入失敗，核對下面的網址是否一字不差。</p>}
        <h2>第一次使用：建立 Google 登入</h2>
        <p>
          只要做一次。同意畫面請維持「測試中」，並把 <span className="mono">ctluo.joseph@gmail.com</span> 加進測試使用者。
          這個書架要的範圍是 <span className="mono">drive.readonly</span>（只讀雲端硬碟）和 <span className="mono">drive.appdata</span>（只把閱讀進度存在這個應用的隱藏資料夾）。
          不需要用戶端密鑰。
        </p>
        <ol>
          <li>用自己的 Google 帳號打開 <a href="https://console.cloud.google.com/" target="_blank" rel="noreferrer">Google Cloud Console</a>。</li>
          <li>上方選專案，或按「新增專案」。名稱可以填「繪本書架」。</li>
          <li>左側「API 和服務」→「已啟用的 API 和服務」→「啟用 API 和服務」。搜尋「Google Drive API」，選它，按「啟用」。</li>
          <li>「API 和服務」→「OAuth 同意畫面」。使用者類型選「外部」，按建立。應用程式名稱填「繪本書架」。使用者支援電子郵件和開發人員聯絡資訊都填自己的 Gmail。儲存並繼續。</li>
          <li>範圍那一頁可以先略過。如果要自己加，新增 <span className="mono">https://www.googleapis.com/auth/drive.readonly</span> 和 <span className="mono">https://www.googleapis.com/auth/drive.appdata</span>。儲存並繼續。</li>
          <li>測試使用者：按「新增使用者」，輸入 <span className="mono">ctluo.joseph@gmail.com</span>，儲存。發布狀態維持「測試中」，不要按「發布正式版」。</li>
          <li>「API 和服務」→「憑證」→「建立憑證」→「OAuth 用戶端 ID」。應用程式類型選「網頁應用程式」。名稱填「繪本書架」。</li>
          <li>「已授權的 JavaScript 來源」按「新增 URI」，貼上 <span className="mono">{JAVASCRIPT_ORIGIN}</span>（只有這個網址，不要加 <span className="mono">/picture-shelf</span>，也不要加結尾斜線）。不要填用戶端密鑰。建立。</li>
          <li>複製畫面上的用戶端 ID（結尾是 <span className="mono">.apps.googleusercontent.com</span>）。</li>
          <li>打開 GitHub 儲存庫 ctluojoseph-gif/picture-shelf → Settings → Secrets and variables → Actions → Variables → New repository variable。名稱填 <span className="mono">NEXT_PUBLIC_GOOGLE_CLIENT_ID</span>，值貼上用戶端 ID。儲存。</li>
          <li>到 Actions 分頁，打開「Deploy GitHub Pages」，按「Run workflow」。等它變成綠色。然後重新整理這個書架，按「用 Google 帳號開始」。</li>
        </ol>
        <p className="warn">不要把用戶端 ID 以外的密碼貼到聊天或寫進檔案。測試模式的登入大約維持有效，若突然要再同意一次，回到這裡再按登入即可。</p>
        {!ready ? <p>現在建置裡的用戶端 ID 是空白。畫面上用「{GOOGLE_CLIENT_PLACEHOLDER}」提醒這個位置還沒填。</p> : null}
      </section>

      <section className="card">
        <h2>音檔和影片</h2>
        <p>朗讀和影片由瀏覽器直接跟 Google 一段一段讀取，不會先把整部影片下載進這個網頁。若某部影片在 iPad 上播不起來，會改顯示 Google 的預覽畫面。</p>
      </section>

      <section className="card">
        <h2>播不了的檔案</h2>
        <p>下面只列出音檔或影片全部都是瀏覽器不支援的格式的書。可以截圖這一段。</p>
        {unsupported.length === 0 ? <p>目前沒有這種書。</p> : (
          <ul className="diag-list">
            {unsupported.map(({ book, files }) => (
              <li key={book.id}>
                <strong>{book.label} {book.title}</strong>
                <span>{files.map((file) => file.name).join("、")}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card">
        <h2>加到 iPad 主畫面</h2>
        <p>用 Safari 打開這個書架，按分享按鈕，選「加入主畫面」。之後會像一個 App 一樣打開，朗讀可以在鎖定畫面暫停和繼續。請保持連線，這個書架不提供離線閱讀。</p>
      </section>
    </main>
  );
}
