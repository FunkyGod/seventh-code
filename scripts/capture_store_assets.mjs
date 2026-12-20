// 用真实运行中的游戏画面生成 TapTap 商店素材（截图 / 图标）。
// 先运行 `npm run build` 与 `vite preview --host 127.0.0.1 --port 4173`。
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const BASE = process.env.GAME_PREVIEW_URL || "http://127.0.0.1:4173/";
const OUT = path.resolve("release/taptap-store-assets");
const SHOTS = path.join(OUT, "screenshots");
fs.mkdirSync(SHOTS, { recursive: true });
const levels = JSON.parse(fs.readFileSync("data/levels.json", "utf8")).levels;

function freshRun(levelId) {
  const lv = levels.find((l) => l.id === levelId);
  const marks = {};
  for (const c of lv.clues) marks[c.id] = "未判断";
  return {
    code: "",
    falseId: "",
    restored: "",
    notes: "",
    candidates: lv.digits.slice(0, lv.length).map(() => []),
    marks,
    attempts: 0,
    hintLevel: 0,
    completed: false,
  };
}

function saveFor(levelId, completedThrough) {
  const completions = {};
  const runs = {};
  for (let i = 1; i <= completedThrough; i++) {
    completions[String(i)] = { attempts: 1, hintLevel: 0 };
  }
  const run = freshRun(levelId);
  runs[String(levelId)] = run;
  return {
    version: 1,
    contentVersion: "chapter-02-ladder",
    screen: "playing",
    levelId,
    run,
    runs,
    firstCompletion: { attempts: 1, hintLevel: 0 },
    completions,
    restorations: {},
    endingCompleted: false,
    tutorialSeen: true,
    settings: { largeText: false, reduceMotion: false, sound: false },
  };
}

const browser = await chromium.launch();

async function openGame(viewport, dpr, save) {
  const ctx = await browser.newContext({
    viewport,
    deviceScaleFactor: dpr,
    locale: "zh-CN",
  });
  if (save) {
    await ctx.addInitScript((s) => {
      try {
        localStorage.setItem("seventh-code:prototype:v1", JSON.stringify(s));
      } catch {}
    }, save);
  }
  const page = await ctx.newPage();
  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.waitForTimeout(600);
  return { ctx, page };
}

const shot = async (page, name, opts = {}) => {
  const file = path.join(SHOTS, name);
  await page.screenshot({ path: file, ...opts });
  console.log("shot:", name, fs.statSync(file).size);
};

// ---- 第 1 关：案情板 / 核验台 / 结果页 / 原件 ----
{
  const { ctx, page } = await openGame({ width: 390, height: 844 }, 3);
  await page.locator('[data-action="begin"]').click();
  await page.waitForTimeout(500);
  await page.evaluate(() => {
    for (let i = 0; i < 2; i++)
      document.querySelector('[data-action="mark"][data-id="A"]')?.click();
  });
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    const board = document.querySelector("#board");
    window.scrollTo(0, board.getBoundingClientRect().top + window.scrollY - 64);
  });
  await page.waitForTimeout(500);
  await shot(page, "01-案情板.png");

  // 核验台：输入 12，选择假记录 A
  await page.locator('[data-action="digit"][data-digit="1"]').click();
  await page.locator('[data-action="digit"][data-digit="2"]').click();
  await page.evaluate(() => {
    document.querySelector('.false-choice input[value="A"]')?.click();
  });
  await page.waitForTimeout(250);
  await page.evaluate(() => {
    const panel = document.querySelector(".verification-panel");
    window.scrollTo(0, panel.getBoundingClientRect().top + window.scrollY - 70);
  });
  await page.waitForTimeout(400);
  await shot(page, "02-核验台.png");

  await page.locator('[data-action="submit"]').click();
  await page.waitForTimeout(1200);
  await page.locator('[data-action="toggle-answer-details"]').click();
  await page.waitForTimeout(400);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(300);
  await shot(page, "03-核验结论.png");

  await page.evaluate(() => {
    const doc = document.querySelector(".original-document");
    window.scrollTo(0, doc.getBoundingClientRect().top + window.scrollY - 60);
  });
  await page.waitForTimeout(300);
  await shot(page, "04-原件对照.png");
  await ctx.close();
}

// ---- 第 5 关案情板（不同房间 / 拼贴） ----
{
  const { ctx, page } = await openGame({ width: 390, height: 844 }, 3, saveFor(5, 4));
  const marks = await page.evaluate(() => [...document.querySelectorAll("[data-clue]")].map((c) => c.dataset.clue));
  await page.evaluate((ids) => {
    for (const id of ids.slice(0, 2)) {
      for (let i = 0; i < 2; i++)
        document.querySelector(`[data-action="mark"][data-id="${id}"]`)?.click();
    }
  }, marks);
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    const board = document.querySelector("#board");
    window.scrollTo(0, board.getBoundingClientRect().top + window.scrollY - 64);
  });
  await page.waitForTimeout(500);
  await shot(page, "05-第5关案情板.png");
  await ctx.close();
}

// ---- 档案目录 ----
{
  const save = saveFor(6, 5);
  save.screen = "directory";
  const { ctx, page } = await openGame({ width: 390, height: 844 }, 3, save);
  await page.waitForTimeout(400);
  await shot(page, "06-档案目录.png");
  await ctx.close();
}

// ---- 图标 512×512（直角、不带圆角） ----
{
  const ctx = await browser.newContext({ viewport: { width: 512, height: 512 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  await page.setContent(`<!doctype html><html><body style="margin:0;width:512px;height:512px;background:#090b10;overflow:hidden">
  <svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 1024 1024">
    <rect width="1024" height="1024" fill="#090b10"/>
    <rect x="54" y="54" width="916" height="916" fill="none" stroke="#6f2732" stroke-width="10"/>
    <g fill="none" stroke="#8a3a44" stroke-width="14">
      <circle cx="512" cy="470" r="250"/>
      <circle cx="512" cy="470" r="204" stroke-dasharray="14 16"/>
    </g>
    <text x="512" y="560" text-anchor="middle" font-family="Songti SC, SimSun, serif" font-size="330" font-weight="bold" fill="#f3e8d3">7</text>
    <text x="512" y="880" text-anchor="middle" font-family="Songti SC, SimSun, serif" font-size="96" fill="#b8444f" letter-spacing="18">第七码</text>
  </svg></body></html>`);
  await page.waitForTimeout(200);
  const file = path.join(OUT, "icon-512.png");
  await page.screenshot({ path: file, omitBackground: true });
  console.log("icon:", fs.statSync(file).size);
  await ctx.close();
}

// 横版 16:9 与方形 1:1 宣传图由 scripts/make_tap_promos.mjs 生成（审核要求：仅保留游戏名、无画中画）。

await browser.close();
console.log("assets written to", OUT);
