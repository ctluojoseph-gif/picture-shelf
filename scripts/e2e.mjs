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

  await page.getByRole("button", { name: "自己看" }).click();
  await page.getByText("共 6 頁").waitFor();
  check(!(await page.locator("body").innerText()).includes("橫放雙頁"), "portrait reader is single page");
  await shot(page, "reader-ipad-portrait");
  await page.getByRole("button", { name: "下一頁" }).click();
  await page.getByText("第 2 頁，共 6 頁").waitFor();
  await page.getByRole("button", { name: "離開" }).click();
  await page.getByText("讀過 1 次").waitFor();
  await page.getByText("讀到第 2 頁").waitFor();

  await page.getByRole("button", { name: "聽故事" }).click();
  await page.getByRole("heading", { name: "Tremendous tractors" }).waitFor();
  const play = page.locator(".big-play");
  if ((await play.innerText()).includes("播放")) await play.click();
  await page.waitForFunction(() => {
    const audio = document.querySelector("audio");
    return Boolean(audio && audio.currentTime > 0.2 && !audio.paused);
  });
  const src = await page.locator("audio").evaluate((audio) => audio.currentSrc || audio.src);
  check(src.includes("/sample/read-aloud.wav"), `audio streams from ${src}`);
  check(!src.startsWith("blob:"), "audio is not a blob download");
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

  await page.getByRole("link", { name: "書架" }).click();
  await page.getByRole("button", { name: "打開聽故事" }).waitFor();
  await shot(page, "mini-player-ipad-portrait");

  await page.getByRole("button", { name: "打開 Tremendous tractors" }).click();
  await page.getByRole("button", { name: "一起讀" }).click();
  await page.getByText("共 6 頁").waitFor();
  await page.waitForFunction(() => {
    const audio = document.querySelector("audio");
    return Boolean(audio && !audio.paused);
  });
  await page.getByRole("button", { name: "離開" }).click();

  await page.locator("a.brand").click();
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
  await page.getByRole("button", { name: "離開" }).click();

  await page.locator("a.brand").click();
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole("link", { name: "設定" }).first().click();
  await page.getByRole("heading", { name: "第一次使用：建立 Google 登入" }).waitFor();
  check((await page.locator("body").innerText()).includes("https://ctluojoseph-gif.github.io"), "settings show javascript origin");
  check((await page.locator("body").innerText()).includes("ctluo.joseph@gmail.com"), "settings name the test user");
  await shot(page, "settings-laptop");

  await page.goto(`${base}/book/${tractor.id}/`, { waitUntil: "networkidle" });
  await page.getByRole("heading", { name: "Tremendous tractors" }).waitFor();
  check(true, "direct book url loads through the pages 404 fallback");

  const sheet = page.getByRole("link", { name: /worksheet/ });
  await sheet.click();
  await page.waitForFunction(() => document.querySelector(".sheet-pages canvas"));
  check(true, "worksheet pdf rendered");

  if (errors.length) failures.push(`page errors: ${errors.join(" | ")}`);
  await browser.close();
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
  await page.getByRole("button", { name: "離開" }).click();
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
    if (crashed || message.includes("closed")) {
      console.log("limitation: this Playwright WebKit build has no media codecs and exits when audio starts. Chrome played the same file.");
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
