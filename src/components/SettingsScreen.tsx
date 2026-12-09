"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";

type Status = {
  viewerName: string;
  source: "sample" | "drive";
  connected: boolean;
  email: string | null;
  secrets: { clientId: boolean; clientSecret: boolean; appBaseUrl: boolean };
  redirectUri: string | null;
  bookCount: number;
  scanned: number;
};

const NOTES: Record<string, string> = {
  connected: "已經連上 Google 雲端硬碟。回到書架就會開始讀取書單。",
  missing: "還沒有把三個密鑰設齊，所以還不能連接。",
  denied: "你在 Google 那一頁按了取消。要使用雲端硬碟的書，需要再連接一次並允許查看檔案。",
  state: "連線被中斷了。請再按一次連接。",
  token: "Google 沒有換成授權。請確認重新導向網址和密鑰是否正確。",
  norefresh: "Google 沒有給長期授權。請再連接一次；按鈕會要求重新同意。",
};

export function SettingsScreen() {
  const search = useSearchParams();
  const [status, setStatus] = useState<Status | null>(null);
  const [note, setNote] = useState("");
  const flag = search.get("google");

  async function reload() {
    const response = await fetch("/api/google/status");
    if (!response.ok) return;
    setStatus((await response.json()) as Status);
  }

  useEffect(() => {
    void reload();
  }, []);

  async function sync() {
    setNote("正在讀取雲端硬碟…");
    for (let step = 0; step < 80; step += 1) {
      const response = await fetch("/api/catalog/sync", { method: "POST" });
      const body = (await response.json().catch(() => null)) as { done?: boolean; message?: string } | null;
      setNote(body?.message ?? "讀取時出錯");
      if (!response.ok || body?.done) break;
    }
    await reload();
  }

  async function disconnect() {
    await fetch("/api/google/disconnect", { method: "POST" });
    setNote("已停止使用雲端硬碟，書架回到示範資料。");
    await reload();
  }

  const redirect = status?.redirectUri ?? "https://你的應用網址/api/google/callback";

  return (
    <main className="page settings">
      <header className="topbar">
        <Link href="/" className="brand">
          <span className="mark" aria-hidden />
          <span>
            <h1>設定</h1>
            <p>{status?.viewerName ? `你好，${status.viewerName}` : "連接你的 Google 雲端硬碟"}</p>
          </span>
        </Link>
      </header>
      {flag && NOTES[flag] ? <div className="banner">{NOTES[flag]}</div> : null}
      {note ? <div className="banner">{note}</div> : null}

      <section className="card">
        <h2>雲端硬碟</h2>
        {status?.connected ? (
          <p className="ok">已連接{status.email ? `：${status.email}` : ""}。書單 {status.scanned} / {status.bookCount} 本已讀取檔案。這個應用只會讀取，不會修改、移動或刪除任何檔案。</p>
        ) : (
          <p>尚未連接。現在看到的是示範書架。</p>
        )}
        <p>
          密鑰：用戶端 ID {mark(status?.secrets.clientId)}、用戶端密鑰 {mark(status?.secrets.clientSecret)}、應用網址 {mark(status?.secrets.appBaseUrl)}
        </p>
        <div className="top-actions" style={{ margin: "12px 0" }}>
          <a className="solid" href="/api/google/start">連接 Google 雲端硬碟</a>
          {status?.connected ? <button className="ghost" onClick={() => void sync()}>更新書單</button> : null}
          {status?.connected ? <button className="ghost" onClick={() => void disconnect()}>停止連接</button> : null}
        </div>
        <p>重新導向網址（要一字不差貼到 Google）：</p>
        <p className="mono">{redirect}</p>
      </section>

      <section className="card">
        <h2>第一次連接：建立 Google 憑證</h2>
        <p>只要做一次。同意畫面請維持「測試中」，並把自己的 Gmail 加進測試使用者。這個應用要求的範圍只有 <span className="mono">https://www.googleapis.com/auth/drive.readonly</span>（只讀）。</p>
        <ol>
          <li>用自己的 Google 帳號打開 <a href="https://console.cloud.google.com/" target="_blank" rel="noreferrer">Google Cloud Console</a>。</li>
          <li>上方選專案，或按「新增專案」。名稱可以填「繪本書架」。</li>
          <li>左側「API 和服務」→「已啟用的 API 和服務」→「啟用 API 和服務」。搜尋「Google Drive API」，選它，按「啟用」。</li>
          <li>「API 和服務」→「OAuth 同意畫面」。使用者類型選「外部」，按建立。應用程式名稱填「繪本書架」。使用者支援電子郵件和開發人員聯絡資訊都填自己的 Gmail。儲存並繼續。</li>
          <li>範圍那一頁可以先略過（連接時會要求 drive.readonly）。如果要自己加，新增範圍 <span className="mono">https://www.googleapis.com/auth/drive.readonly</span>。儲存並繼續。</li>
          <li>測試使用者：按「新增使用者」，輸入自己的 Gmail，儲存。只有這份名單裡的帳號能完成授權。發布狀態維持「測試中」，不要按「發布正式版」。</li>
          <li>「API 和服務」→「憑證」→「建立憑證」→「OAuth 用戶端 ID」。應用程式類型選「網頁應用程式」。名稱填「繪本書架」。</li>
          <li>「已授權的重新導向 URI」按「新增 URI」，貼上上面那一行（以 https 開頭，結尾是 <span className="mono">/api/google/callback</span>，沒有多餘的斜線）。建立。</li>
          <li>畫面上會出現用戶端 ID 和用戶端密鑰。在這個應用的密鑰設定填三個名字：<span className="mono">GOOGLE_CLIENT_ID</span>（用戶端 ID）、<span className="mono">GOOGLE_CLIENT_SECRET</span>（用戶端密鑰）、<span className="mono">APP_BASE_URL</span>（應用網址，例如 <span className="mono">https://picture-shelf.example</span>，不要加結尾斜線，也不要加路徑）。</li>
          <li>密鑰存好後重新整理這一頁，按「連接 Google 雲端硬碟」，用測試使用者裡的那個 Gmail 登入，並允許查看雲端硬碟的檔案。</li>
          <li>回到書架。書單會依兩個資料夾自動讀取：廖彩杏書單，以及另一個延伸書單。也可以在這裡按「更新書單」。</li>
        </ol>
        <p className="warn">測試模式的授權大約 7 天會過期。過期後朗讀或繪本打不開時，回到這裡再按一次「連接 Google 雲端硬碟」即可。不要把用戶端密鑰貼到聊天或寫進檔案。</p>
      </section>

      <section className="card">
        <h2>加到 iPad 主畫面</h2>
        <p>用 Safari 打開這個書架，按分享按鈕，選「加入主畫面」。之後會像一個 App 一樣打開，朗讀可以在鎖定畫面暫停和繼續。請保持連線，這個書架不提供離線閱讀。</p>
      </section>
    </main>
  );
}

function mark(on: boolean | undefined) {
  return on ? "已設定" : "尚未設定";
}
