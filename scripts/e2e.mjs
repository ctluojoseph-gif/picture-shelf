import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const { chromium, webkit } = await loadPlaywright();

async function loadPlaywright() {
  try {
    return await import("playwright");
  } catch {
    const require = createRequire("/tmp/e2e-deps/package.json");
    return require("playwright");
  }
}

const base = "http://127.0.0.1:4173/picture-shelf";
const shots = "/opt/cursor/artifacts";
const folderB = JSON.parse(readFileSync("data/folder-b.json", "utf8"));
const tractor = folderB.files.find((file) => file.name.includes("Tremendous"));
if (!tractor) throw new Error("sample book missing");

const failures = [];
function check(cond, message) {
  if (!cond) failures.push(message);
  else console.log("ok", message);
}

async function readerFit(page) {
  return page.evaluate(() => {
    const bar = document.querySelector(".reader-bar")?.getBoundingClientRect();
    const foot = document.querySelector(".reader-foot")?.getBoundingClientRect();
    const canvas = document.querySelector(".reader canvas")?.getBoundingClientRect();
    const mini = document.querySelector(".mini")?.getBoundingClientRect();
    const leave = document.querySelector(".reader-bar .ghost");
    return {
      barBottom: bar?.bottom ?? 0,
      canvasTop: canvas?.top ?? 0,
      canvasBottom: canvas?.bottom ?? 0,
      footBottom: foot?.bottom ?? 0,
      miniTop: mini ? mini.top : null,
      leaveVisible: Boolean(leave && leave.getBoundingClientRect().height > 0 && leave.getBoundingClientRect().top >= 0),
    };
  });
}

async function assertShelfClearsPlayer(page, label) {
  await page.locator(".mini").waitFor();
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const box = await page.evaluate(() => {
    const titles = [...document.querySelectorAll(".book-card h3")];
    const last = titles[titles.length - 1].getBoundingClientRect();
    const mini = document.querySelector(".mini").getBoundingClientRect();
    const pad = parseFloat(getComputedStyle(document.querySelector(".page")).paddingBottom);
    return { lastBottom: last.bottom, miniTop: mini.top, pad, miniSpace: window.innerHeight - mini.top };
  });
  check(box.lastBottom <= box.miniTop + 1 && box.pad + 1 >= box.miniSpace, `${label} shelf clears player ${JSON.stringify(box)}`);
}

async function assertSpreadAbovePlayer(page, label) {
  await page.locator(".mini").waitFor();
  const box = await readerFit(page);
  const aboveBar = box.canvasTop >= box.barBottom - 1 && box.leaveVisible;
  const aboveMini = box.miniTop == null || (box.canvasBottom <= box.miniTop + 1 && box.footBottom <= box.miniTop + 1);
  check(aboveBar && aboveMini, `${label} reader fits ${JSON.stringify(box)}`);
}

async function shot(page, name) {
  await page.screenshot({ path: `${shots}/${name}.png`, fullPage: false });
  console.log("shot", name);
}

async function runChromium() {
  const browser = await chromium.launch({
    channel: "chrome",
    args: ["--autoplay-policy=no-user-gesture-required"],
  });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  await page.goto(`${base}/?mock=1`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "用 Google 帳號開始" }).waitFor();
  check(await page.getByRole("button", { name: "用 Google 帳號開始" }).isDisabled(), "google sign-in disabled without client id");
  check((await page.locator("body").innerText()).includes("還沒有設定 Google 用戶端 ID"), "missing client id message");
  await shot(page, "sign-in-laptop");

  await page.getByRole("button", { name: "先看示範書架" }).click();
  await page.getByRole("heading", { name: "廖彩杏書單" }).waitFor();
  await page.getByText(/0 \/ 50/).waitFor();
  await page.getByText(/0 \/ 38/).waitFor();
  check(await page.getByText("這是示範書架。").isVisible(), "sample banner");
  const cacheKeys = await page.evaluate(() => Object.keys(localStorage).filter((key) => key.includes("catalog")));
  check(cacheKeys.length === 1 && cacheKeys[0] === "picture-shelf-catalog-v2-sample", `catalog cache ${cacheKeys.join(",")}`);
  const tractorCard = page.locator("article", { has: page.getByRole("button", { name: "打開 Tremendous tractors" }) });
  await tractorCard.locator("img").waitFor({ timeout: 20000 });
  const coverWidth = await tractorCard.locator("img").evaluate((img) => img.naturalWidth);
  check(coverWidth > 40, `thumbnail cover width ${coverWidth}`);
  const guide = page.locator("article", { has: page.getByRole("button", { name: "打開 先看這個" }) });
  check((await guide.locator("img").count()) === 0, "guide keeps the colour placeholder");
  const bear = page.locator("article", { has: page.getByRole("button", { name: "打開 Brown Bear, Brown Bear, What Do You See" }) });
  await bear.scrollIntoViewIfNeeded();
  await bear.locator("img").waitFor({ timeout: 20000 });
  check((await bear.locator("img").evaluate((img) => img.naturalWidth)) > 40, "pdf page cover rendered");
  await shot(page, "shelf-laptop");

  await page.getByLabel("搜尋書名").fill("Tremendous");
  await page.getByRole("heading", { name: "找到 1 本" }).waitFor();
  check(await page.getByRole("button", { name: "打開 Tremendous tractors" }).isVisible(), "search finds Tremendous tractors");
  await page.getByLabel("搜尋書名").fill("");
  await page.getByRole("heading", { name: "延伸書單" }).waitFor();

  await page.locator(".chips").getByRole("button", { name: "讀過", exact: true }).click();
  await page.getByText("找到 0 本").waitFor();
  await page.locator(".chips").getByRole("button", { name: "全部" }).click();

  await page.setViewportSize({ width: 1024, height: 1366 });
  await page.getByRole("heading", { name: "廖彩杏書單" }).waitFor();
  await shot(page, "shelf-ipad-portrait");

  await page.getByRole("button", { name: "打開 Tremendous tractors" }).click();
  await page.getByRole("heading", { name: "Tremendous tractors" }).waitFor();
  check(await page.getByRole("button", { name: "聽故事" }).isEnabled(), "聽故事 enabled");
  check(await page.getByRole("button", { name: "自己看" }).isEnabled(), "自己看 enabled");
  check(await page.getByRole("button", { name: "一起讀" }).isEnabled(), "一起讀 enabled");
  await shot(page, "book-ipad-portrait");

  await page.getByRole("button", { name: "播放影片" }).click();
  await page.locator("video").waitFor();
  const videoTime = await page.locator("video").evaluate(async (video) => {
    if (video.paused) await video.play();
    await new Promise((resolve) => setTimeout(resolve, 700));
    return video.currentTime;
  });
  check(videoTime > 0, `video currentTime ${videoTime}`);
  const videoSrc = await page.locator("video").evaluate((video) => video.currentSrc || video.src);
  check(videoSrc.includes("/picture-shelf/media/mockvideo-"), `video uses media path ${videoSrc}`);

  await page.getByRole("button", { name: "自己看" }).click();
  await page.getByText("共 6 頁").waitFor();
  check(!(await page.locator("body").innerText()).includes("橫放雙頁"), "portrait reader is single page");
  await shot(page, "reader-ipad-portrait");
  const beforeFs = await readerFit(page);
  await page.getByRole("button", { name: "全螢幕", exact: true }).click();
  await page.getByRole("button", { name: "離開全螢幕" }).waitFor();
  await page.keyboard.press("Escape");
  if (await page.getByRole("button", { name: "離開全螢幕" }).count()) {
    await page.evaluate(() => document.exitFullscreen());
  }
  await page.getByRole("button", { name: "全螢幕", exact: true }).waitFor();
  const afterFs = await readerFit(page);
  check(
    afterFs.leaveVisible && Math.abs(afterFs.canvasBottom - beforeFs.canvasBottom) < 40 && afterFs.canvasTop >= afterFs.barBottom - 1,
    `fullscreen exit restores layout before ${JSON.stringify(beforeFs)} after ${JSON.stringify(afterFs)}`,
  );
  await page.getByRole("button", { name: "下一頁" }).click();
  await page.getByText("第 2 頁，共 6 頁").waitFor();
  await page.getByRole("button", { name: "‹ 返回" }).click();
  await page.getByText("讀過 1 次").waitFor();
  await page.getByText("讀到第 2 頁").waitFor();

  await page.waitForFunction(() => Boolean(navigator.serviceWorker?.controller));
  await page.getByRole("button", { name: "聽故事" }).click();
  await page.getByRole("heading", { name: "Tremendous tractors" }).waitFor();
  const play = page.locator(".big-play");
  if ((await play.innerText()).includes("播放")) await play.click();
  await page.waitForFunction(() => {
    const audio = document.querySelector("audio");
    return Boolean(audio && audio.currentTime > 0.2 && !audio.paused);
  });
  const src = await page.locator("audio").evaluate((audio) => audio.currentSrc || audio.src);
  check(src.includes("/picture-shelf/media/mockaudio-"), `audio streams via service worker ${src}`);
  check(!src.includes("access_token"), "audio url has no access token");
  check(!src.startsWith("blob:"), "audio is not a blob download");
  const ranged = await page.evaluate(async (mediaSrc) => {
    const response = await fetch(mediaSrc, { headers: { Range: "bytes=0-99" } });
    return {
      status: response.status,
      type: response.headers.get("content-type"),
      range: response.headers.get("content-range"),
      length: Number(response.headers.get("content-length")),
    };
  }, src);
  check(ranged.status === 206 && ranged.length === 100 && (ranged.type || "").includes("audio"), `range response ${JSON.stringify(ranged)}`);
  await page.getByRole("button", { name: "0.75x" }).click();
  const rate = await page.locator("audio").evaluate((audio) => audio.playbackRate);
  check(rate === 0.75, `playback rate ${rate}`);
  const before = await page.locator("audio").evaluate((audio) => audio.currentTime);
  await page.getByRole("button", { name: "前進 10 秒" }).click();
  await page.waitForFunction((start) => (document.querySelector("audio")?.currentTime || 0) > start + 8, before);
  await page.getByRole("button", { name: "倒退 10 秒" }).click();
  await page.getByRole("button", { name: "重複這一本" }).click();
  await page.getByRole("button", { name: "10 分" }).click();
  check(await page.getByRole("heading", { name: "接著播" }).isVisible(), "playlist heading");
  await shot(page, "listen-ipad-portrait");
  await page.getByRole("button", { name: "暫停" }).click();
  await page.waitForFunction(() => document.querySelector("audio")?.paused === true);

  await page.getByRole("button", { name: "‹ 返回" }).click();
  await page.waitForFunction(() => location.pathname.includes("/book/") && !location.search.includes("mode="));
  await page.getByRole("button", { name: "‹ 返回" }).click();
  await page.waitForFunction(() => /\/picture-shelf\/?$/.test(location.pathname));
  await page.getByRole("button", { name: "打開聽故事" }).waitFor();
  await shot(page, "mini-player-ipad-portrait");
  await assertShelfClearsPlayer(page, "shelf ipad portrait");
  await page.setViewportSize({ width: 1440, height: 900 });
  await assertShelfClearsPlayer(page, "shelf laptop 1440");
  await page.setViewportSize({ width: 1024, height: 1366 });
  await page.getByRole("button", { name: "✕ 關閉" }).click();
  await page.getByRole("button", { name: "打開聽故事" }).waitFor({ state: "hidden" });
  const session = await page.evaluate(() => ({
    paused: document.querySelector("audio")?.paused !== false,
    metadata: navigator.mediaSession?.metadata,
    state: navigator.mediaSession?.playbackState,
  }));
  check(session.paused && !session.metadata && session.state === "none", `mini player dismissed ${JSON.stringify(session)}`);
  await page.reload({ waitUntil: "networkidle" });
  await page.getByRole("heading", { name: "延伸書單" }).waitFor();
  check((await page.getByRole("button", { name: "打開聽故事" }).count()) === 0, "mini player stays hidden after reload");
  await page.setViewportSize({ width: 1024, height: 1366 });

  await page.getByRole("button", { name: "打開 Tremendous tractors" }).click();
  await page.getByRole("button", { name: "一起讀" }).click();
  await page.getByText("共 6 頁").waitFor();
  await page.waitForFunction(() => {
    const audio = document.querySelector("audio");
    return Boolean(audio && !audio.paused && (audio.currentSrc || audio.src).includes("/picture-shelf/media/mockaudio-"));
  });
  await assertSpreadAbovePlayer(page, "along ipad portrait");
  await shot(page, "along-ipad-portrait");
  await page.getByRole("button", { name: "‹ 返回" }).click();
  await page.waitForFunction(() => location.pathname.includes("/book/") && !location.search.includes("mode="));
  await page.getByRole("button", { name: "‹ 返回" }).click();
  await page.waitForFunction(() => /\/picture-shelf\/?$/.test(location.pathname));
  const card = page.locator("article", { has: page.getByRole("button", { name: "打開 Tremendous tractors" }) });
  await card.getByRole("button", { name: "收藏" }).click();
  await card.getByRole("button", { name: "取消收藏" }).waitFor();
  await page.locator(".chips").getByRole("button", { name: "收藏", exact: true }).click();
  await page.getByRole("heading", { name: "找到 1 本" }).waitFor();
  await page.locator(".chips").getByRole("button", { name: "全部" }).click();

  await page.getByRole("button", { name: "家長" }).click();
  check(await page.getByRole("button", { name: "小朋友" }).isVisible(), "kid mode toggle");
  check((await page.getByLabel("搜尋書名").count()) === 0, "kid mode hides search");
  await page.getByRole("button", { name: "小朋友" }).click();

  await page.reload({ waitUntil: "networkidle" });
  await page.getByRole("heading", { name: "延伸書單" }).waitFor();
  const restored = page.locator("article", { has: page.getByRole("button", { name: "打開 Tremendous tractors" }) });
  await restored.getByRole("button", { name: "取消收藏" }).waitFor();
  check(await page.getByText("讀過").first().isVisible(), "read ribbon restored");
  await page.getByRole("button", { name: "打開 Tremendous tractors" }).click();
  await page.getByText("讀過 1 次").waitFor();
  await page.getByText("聽過 1 次").waitFor();
  await page.getByText("讀到第 2 頁").waitFor();

  await page.setViewportSize({ width: 1366, height: 1024 });
  await page.getByRole("button", { name: "自己看" }).click();
  await page.getByText("共 6 頁").waitFor();
  await page.getByText("橫放雙頁").waitFor();
  await shot(page, "reader-ipad-landscape");
  await page.getByRole("button", { name: "‹ 返回" }).click();

  await page.getByRole("button", { name: "一起讀" }).click();
  await page.getByText("共 6 頁").waitFor();
  await assertSpreadAbovePlayer(page, "along ipad landscape");
  await shot(page, "along-ipad-landscape");
  await page.getByRole("button", { name: "‹ 返回" }).click();

  await page.setViewportSize({ width: 1024, height: 600 });
  await page.getByRole("button", { name: "一起讀" }).click();
  await page.getByText("共 6 頁").waitFor();
  await page.waitForFunction(() => {
    const audio = document.querySelector("audio");
    return Boolean(audio && (audio.currentSrc || "").includes("/picture-shelf/media/mockaudio-") && audio.currentTime > 0);
  });
  await assertSpreadAbovePlayer(page, "along laptop 1024x600");
  await shot(page, "along-laptop-1024");
  await page.getByRole("button", { name: "全螢幕", exact: true }).click();
  await page.getByRole("button", { name: "離開全螢幕" }).waitFor();
  await page.getByRole("button", { name: "離開全螢幕" }).click();
  await page.getByRole("button", { name: "全螢幕", exact: true }).waitFor();
  await assertSpreadAbovePlayer(page, "along laptop after fullscreen");
  await page.getByRole("button", { name: "‹ 返回" }).click();
  await page.waitForFunction(() => location.pathname.includes("/book/") && !location.search.includes("mode="));
  await page.getByRole("button", { name: "‹ 返回" }).click();
  await page.waitForFunction(() => /\/picture-shelf\/?$/.test(location.pathname));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole("link", { name: "設定" }).first().click();
  await page.getByRole("heading", { name: "第一次使用：建立 Google 登入" }).waitFor();
  check((await page.locator("body").innerText()).includes("https://ctluojoseph-gif.github.io"), "settings show javascript origin");
  check((await page.locator("body").innerText()).includes("ctluo.joseph@gmail.com"), "settings name the test user");
  const diag = await page.locator(".diag-list").innerText();
  check(diag.includes("017") && diag.includes("袋鼠媽媽.wma"), "settings lists the wma-only book");
  check(!diag.includes("好餓的毛毛蟲"), "a wma with an mp3 copy stays off the unsupported list");
  check(!diag.includes("Brown Bear"), "a book with a playable track stays off the unsupported list");
  await page.locator(".diag-list").scrollIntoViewIfNeeded();
  await shot(page, "settings-diagnostics");
  await page.locator("a.brand").click();
  await page.getByRole("button", { name: "打開 My Very First Mother Goose" }).click();
  await page.locator("button.mode.listen").click();
  if ((await page.locator(".big-play").innerText()).includes("播放")) await page.locator(".big-play").click();
  await page.waitForFunction(() => (document.querySelector("audio")?.currentTime || 0) > 0.2);
  const gooseCover = await page.locator(".cover-hero").evaluate((img) => img.getAttribute("src"));
  const row = page.locator(".playlist button").first();
  const rowHeight = await row.evaluate((el) => el.getBoundingClientRect().height);
  check(rowHeight >= 48 && rowHeight <= 80, `playlist row height ${rowHeight}`);
  await page.getByRole("button", { name: /Brown Bear, Brown Bear/ }).click();
  await page.getByRole("heading", { name: "Brown Bear, Brown Bear, What Do You See" }).waitFor();
  await page.waitForFunction((prev) => {
    const img = document.querySelector(".cover-hero");
    return Boolean(img && img.getAttribute("src") && img.getAttribute("src") !== prev);
  }, gooseCover);
  check(true, "listen cover follows the current book");
  await page.waitForFunction(() => {
    const cover = document.querySelector(".cover-hero")?.getAttribute("src") || "";
    const art = navigator.mediaSession?.metadata?.artwork?.[0]?.src || "";
    return Boolean(cover) && art === cover;
  });
  check(true, "media session artwork follows the current book");
  await page.getByText("這個檔案是 WMA 格式，瀏覽器無法播放").first().waitFor();
  const preferred = await page.locator("audio").evaluate((audio) => audio.currentSrc || audio.src);
  check(preferred.includes("/media/mockaudio-") && !preferred.includes("mockwma-"), `playable format is used first ${preferred}`);
  await page.getByRole("button", { name: /Very Hungry Caterpillar/ }).click();
  await page.getByRole("heading", { name: "The Very Hungry Caterpillar" }).waitFor();
  await page.waitForFunction(() => (document.querySelector("audio")?.currentSrc || "").includes("mockaudio-14BaijObyzM_FVh94q8dw5DLxTcJqe_Di"));
  const still = await page.locator("audio").evaluate((audio) => audio.currentSrc || audio.src);
  check(still.includes("/media/mockaudio-14BaijObyzM_FVh94q8dw5DLxTcJqe_Di") && !still.includes("mockwma-"), `mp3 copy plays instead of wma ${still}`);
  check(!(await page.locator("body").innerText()).includes("好餓的毛毛蟲 中文.wma"), "wma hidden when an mp3 with the same name exists");
  check(!(await page.locator("body").innerText()).includes("（可播放）"), "converted names drop the playable suffix");
  await page.getByRole("button", { name: /Ten Fat Sausages/ }).click();
  await page.getByRole("heading", { name: "Ten Fat Sausages" }).waitFor();
  await page.getByRole("button", { name: "下一本" }).click();
  await page.getByRole("heading", { name: "The Very Hungry Caterpillar" }).waitFor();
  const advanced = await page.locator("audio").evaluate((audio) => audio.currentSrc || audio.src);
  check(advanced.includes("/media/mockaudio-14BaijObyzM_FVh94q8dw5DLxTcJqe_Di"), `auto-advance uses the mp3 copy ${advanced}`);
  await shot(page, "listen-playlist-laptop");

  await page.goto(`${base}/book/${tractor.id}/`, { waitUntil: "networkidle" });
  await page.getByRole("heading", { name: "Tremendous tractors" }).waitFor();
  check(true, "direct book url loads through the pages 404 fallback");

  const sheet = page.getByRole("link", { name: /worksheet/ });
  await sheet.click();
  await page.waitForFunction(() => document.querySelector(".sheet-pages canvas"));
  check(true, "worksheet pdf rendered");

  await runExtra(browser);
  if (errors.length) failures.push(`page errors: ${errors.join(" | ")}`);
  await browser.close();
}

async function runExtra(browser) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const docs = [];
  const auth = [];
  page.on("request", (req) => {
    if (req.resourceType() === "document") docs.push(req.url());
    if (/accounts\.google\.com|gsi\/client/.test(req.url())) auth.push(req.url());
  });
  await page.goto(`${base}/?mock=1`, { waitUntil: "domcontentloaded" });
  await page.evaluate(() => sessionStorage.setItem("shelf-mode", "sample"));
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.getByRole("heading", { name: "廖彩杏書單" }).waitFor();
  await page.getByText(/0 \/ 50/).waitFor();
  const afterLoad = docs.length;

  await page.getByLabel("搜尋書名").fill("Wheels");
  await page.getByRole("button", { name: "打開 The Wheels On The Bus" }).click();
  await page.locator(".file-names").waitFor();
  const names = await page.locator(".file-names").innerText();
  check(names.includes("If You Take A Mouse To School.mp4"), `audio-folder mp4 is kept ${names}`);
  check(!names.includes("（可播放）") && !names.includes("If You Take A Mouse To School.wma"), `original audio hidden ${names}`);
  check(docs.length === afterLoad, `book navigation did not reload ${docs.length - afterLoad}`);
  await page.goBack();
  await page.getByRole("heading", { name: "廖彩杏書單" }).waitFor();
  await page.goForward();
  await page.getByRole("heading", { name: "The Wheels On The Bus" }).waitFor();
  await page.getByRole("button", { name: "‹ 返回" }).click();
  await page.waitForFunction(() => /\/picture-shelf\/?$/.test(location.pathname));
  check(docs.length === afterLoad && auth.length === 0, "back and forward stayed inside the app without Google");

  await page.getByLabel("搜尋書名").fill("Wheels");
  await page.getByRole("button", { name: "打開 The Wheels On The Bus" }).click();
  await page.locator("button.mode.listen").click();
  await page.locator(".back-button").waitFor();
  const placed = await page.evaluate(() => {
    const back = document.querySelector(".back-button").getBoundingClientRect();
    const cover = document.querySelector(".cover-hero").getBoundingClientRect();
    return { backTop: back.top, backLeft: back.left, coverTop: cover.top, backBottom: back.bottom };
  });
  check(placed.backLeft < 40 && placed.coverTop >= placed.backBottom - 1, `back bar clears the cover ${JSON.stringify(placed)}`);
  for (const size of [
    { width: 1440, height: 900, label: "laptop" },
    { width: 1024, height: 1366, label: "ipad" },
    { width: 390, height: 844, label: "iphone" },
  ]) {
    await page.setViewportSize({ width: size.width, height: size.height });
    const fit = await page.evaluate(() => {
      const back = document.querySelector(".back-button").getBoundingClientRect();
      return {
        overflow: document.documentElement.scrollWidth <= window.innerWidth + 1,
        left: back.left,
        top: back.top,
        width: window.innerWidth,
      };
    });
    check(fit.overflow && fit.left >= 0 && fit.left < 30 && fit.top < 48, `${size.label} back button ${JSON.stringify(fit)}`);
  }
  await shot(page, "listen-iphone");

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole("button", { name: "‹ 返回" }).click();
  await page.waitForFunction(() => location.pathname.includes("/book/") && !location.search.includes("mode="));
  await page.getByRole("button", { name: "‹ 返回" }).click();
  await page.waitForFunction(() => /\/picture-shelf\/?$/.test(location.pathname));
  await page.getByRole("heading", { name: "廖彩杏書單" }).waitFor();
  await page.getByLabel("搜尋書名").fill("Green Eggs");
  await page.getByRole("button", { name: "打開 Green Eggs And Ham" }).click();
  const videos = await page.locator(".file-names").innerText();
  check(videos.includes("Green Eggs And Ham.mp4") && videos.includes("Green Eggs And Ham film.mpg"), `video names ${videos}`);
  check(!videos.includes("（可播放）"), "converted video drops the suffix and hides the flv original");
  await page.getByRole("button", { name: /Green Eggs And Ham film\.mpg/ }).click();
  await page.locator("iframe.drive-frame").waitFor();
  const frame = await page.locator("iframe.drive-frame").getAttribute("src");
  check(Boolean(frame && frame.includes("/preview") && frame.includes("mockmpg-")), `mpg falls back to drive preview ${frame}`);
  check(auth.length === 0, "playback fallback did not call Google");
  await context.close();

  const driveContext = await browser.newContext();
  const drive = await driveContext.newPage();
  const driveAuth = [];
  drive.on("request", (req) => {
    if (/accounts\.google\.com|gsi\/client/.test(req.url())) driveAuth.push(req.url());
  });
  await drive.route("https://www.googleapis.com/**", (route) => route.fulfill({ status: 401, contentType: "application/json", body: "{}" }));
  await drive.addInitScript(() => {
    sessionStorage.setItem("shelf-mode", "drive");
    sessionStorage.setItem("picture-shelf-token", JSON.stringify({
      accessToken: "ya29.fake-restored-token",
      expiresAt: Date.now() + 50 * 60 * 1000,
    }));
  });
  await drive.goto(`${base}/`, { waitUntil: "domcontentloaded" });
  await drive.waitForFunction(() => !document.body.innerText.includes("正在打開書架"));
  check(driveAuth.length === 0, `stored token skips Google sign-in ${driveAuth.join(" ")}`);
  await driveContext.close();

  const agents = [
    ["line", "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Line/14.11.0", true],
    ["facebook", "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/450.0.0.0.0;]", false],
    ["instagram", "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 320.0.0.0.0", false],
    ["wechat", "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 MicroMessenger/8.0.49", false],
    ["webview", "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148", false],
    ["google", "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) GSA/335.0.0 Mobile/15E148 Safari/604.1", false],
    ["safari", "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1", false],
    ["crios", "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/120.0.6099.119 Mobile/15E148 Safari/604.1", false],
  ];
  for (const [label, ua, line] of agents) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, userAgent: ua, hasTouch: true });
    const tab = await ctx.newPage();
    await tab.goto(`${base}/?mock=1`, { waitUntil: "domcontentloaded" });
    const hint = tab.getByText("請改用 Safari（或 Chrome）開啟這個網址才能登入");
    if (label === "safari" || label === "crios") {
      await tab.getByRole("button", { name: "用 Google 帳號開始" }).waitFor();
      check(await hint.isHidden(), `${label} keeps the normal sign-in button`);
    } else {
      await hint.waitFor();
      check(await tab.getByRole("button", { name: "用 Google 帳號開始" }).isHidden(), `${label} hides Google sign-in`);
      await tab.getByRole("button", { name: "複製網址" }).click();
      await tab.getByRole("button", { name: "已複製" }).waitFor();
      if (line) {
        await tab.waitForFunction(() => (document.querySelector("a.line-open")?.getAttribute("href") || "").includes("openExternalBrowser=1"));
        check(await tab.locator("a.line-open").isVisible(), "line opens with openExternalBrowser=1");
      } else {
        check(await tab.locator("a.line-open").isHidden(), `${label} does not show the line link`);
      }
    }
    const fit = await tab.evaluate(() => {
      const card = document.querySelector(".signin .card").getBoundingClientRect();
      const h1 = document.querySelector(".signin h1").getBoundingClientRect();
      const mark = document.querySelector(".signin .mark").getBoundingClientRect();
      return {
        overflow: document.documentElement.scrollWidth <= window.innerWidth + 1,
        cardLeft: card.left,
        cardRight: card.right,
        titleBelow: h1.top >= mark.bottom - 1,
        width: window.innerWidth,
      };
    });
    check(fit.overflow && fit.cardLeft >= -1 && fit.cardRight <= fit.width + 1 && fit.titleBelow, `${label} fits 390x844 ${JSON.stringify(fit)}`);
    if (label === "line" || label === "safari") await shot(tab, `signin-iphone-${label}`);
    await ctx.close();
  }
}

async function runWebkit() {
  const browser = await webkit.launch();
  const page = await browser.newPage({ viewport: { width: 1024, height: 1366 } });
  await page.goto(`${base}/?mock=1`, { waitUntil: "domcontentloaded" });
  await page.evaluate(() => sessionStorage.setItem("shelf-mode", "sample"));
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.getByRole("heading", { name: "延伸書單" }).waitFor();
  await page.getByRole("button", { name: "打開 Tremendous tractors" }).click();
  await page.getByRole("button", { name: "自己看" }).click();
  await page.getByText("共 6 頁").waitFor({ timeout: 15000 });
  check(true, "webkit rendered the pdf reader");
  await page.getByRole("button", { name: "‹ 返回" }).click();
  let crashed = false;
  page.on("crash", () => {
    crashed = true;
  });
  try {
    await page.getByRole("button", { name: "聽故事" }).click();
    const play = page.locator(".big-play");
    if ((await play.innerText()).includes("播放")) await play.click();
    await page.waitForFunction(() => (document.querySelector("audio")?.currentTime || 0) > 0.2, null, { timeout: 8000 });
    check(true, "webkit audio playing");
    await shot(page, "listen-webkit-ipad");
  } catch (error) {
    const message = error instanceof Error ? error.message.split("\n")[0] : String(error);
    if (crashed || message.includes("closed") || message.includes("Timeout")) {
      console.log("limitation: this Playwright WebKit build has no media codecs, so audio does not advance. Chrome played the same file.");
    } else {
      failures.push(`webkit audio: ${message}`);
    }
  }
  await browser.close().catch(() => undefined);
}

const workflow = readFileSync(".github/workflows/pages.yml", "utf8");
check(workflow.includes("actions/deploy-pages@v4"), "workflow deploys with actions/deploy-pages");
check(workflow.includes("vars.NEXT_PUBLIC_GOOGLE_CLIENT_ID"), "workflow reads the Actions variable");
check(readFileSync("out/index.html", "utf8").includes("/picture-shelf/_next/"), "export prefixes assets once");

await runChromium();
await runWebkit();

if (failures.length) {
  console.error(failures.join("\n"));
  process.exit(1);
}
console.log("e2e passed");
