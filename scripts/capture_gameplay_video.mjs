// 录制真实游戏画面作为 TapTap 商店「实机录屏」（无配音、无字幕、无设备 UI）。
// 需要 `vite preview --host 127.0.0.1 --port 4173` 已启动。
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const BASE = process.env.GAME_PREVIEW_URL || "http://127.0.0.1:4173/";
const OUT = path.resolve("release/taptap-store-assets");
const VIDEO_DIR = path.join(OUT, "_video");
fs.rmSync(VIDEO_DIR, { recursive: true, force: true });
fs.mkdirSync(VIDEO_DIR, { recursive: true });

const levels = JSON.parse(fs.readFileSync("data/levels.json", "utf8")).levels;
const lv = levels.find((l) => l.id === 1);
const marks = {};
for (const c of lv.clues) marks[c.id] = "未判断";
const run = {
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
const save = {
  version: 1,
  contentVersion: "chapter-02-ladder",
  screen: "playing",
  levelId: 1,
  run,
  runs: { "1": run },
  firstCompletion: null,
  completions: {},
  restorations: {},
  endingCompleted: false,
  tutorialSeen: true,
  settings: { largeText: false, reduceMotion: false, sound: false },
};

const browser = await chromium.launch();
const ctx = await browser.newContext({
  viewport: { width: 540, height: 960 },
  deviceScaleFactor: 1,
  recordVideo: { dir: VIDEO_DIR, size: { width: 540, height: 960 } },
});
await ctx.addInitScript((s) => {
  try {
    localStorage.setItem("seventh-code:prototype:v1", JSON.stringify(s));
  } catch {}
}, save);
const page = await ctx.newPage();
const wait = (ms) => page.waitForTimeout(ms);

await page.goto(BASE, { waitUntil: "networkidle" });
await wait(500);
const scrollTo = async (sel, offset = 40) => {
  await page.evaluate(
    ([selector, off]) => {
      const el = document.querySelector(selector);
      if (el)
        window.scrollTo({
          top: el.getBoundingClientRect().top + window.scrollY - off,
          behavior: "smooth",
        });
    },
    [sel, offset],
  );
};
const clickMark = async (id) => {
  await page.evaluate((clue) => {
    document.querySelector(`[data-action="mark"][data-id="${clue}"]`)?.click();
  }, id);
};

// 第 1 关：标记存疑 → 亮红线 → 核验台输入 12 与假记录 A → 提交 → 解封原件
await scrollTo("#board", 40);
await wait(1200);
await clickMark("A");
await wait(700);
await clickMark("A");
await wait(900);
await clickMark("B");
await wait(700);
await clickMark("B");
await wait(1200);
await scrollTo(".verification-panel", 40);
await wait(900);
await page.locator('[data-action="digit"][data-digit="1"]').click();
await wait(550);
await page.locator('[data-action="digit"][data-digit="2"]').click();
await wait(550);
await page.evaluate(() => {
  document.querySelector('.false-choice input[value="A"]')?.click();
});
await wait(900);
await page.locator('[data-action="submit"]').click();
await wait(1600);
await page.evaluate(() => window.scrollTo({ top: 0, behavior: "smooth" }));
await wait(800);
await page.locator('[data-action="toggle-answer-details"]').click();
await wait(1500);
await scrollTo(".original-document", 30);
await wait(1800);

// 第 2 关：进入下一份档案，演示同样的核心循环
await wait(400);
const next = page.locator('[data-action="next-level"]');
if (await next.count()) {
  await scrollTo(".result-footer", 0);
  await wait(400);
  await next.first().click();
  await wait(1200);
  await scrollTo("#board", 40);
  await wait(1000);
  await clickMark("A");
  await wait(600);
  await clickMark("A");
  await wait(900);
  await scrollTo(".verification-panel", 40);
  await wait(900);
  for (const d of ["1", "3", "2"]) {
    await page.locator(`[data-action="digit"][data-digit="${d}"]`).click();
    await wait(500);
  }
  await page.evaluate(() => {
    document.querySelector('.false-choice input[value="C"]')?.click();
  });
  await wait(900);
  await page.locator('[data-action="submit"]').click();
  await wait(1800);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "smooth" }));
  await wait(1200);
}

const video = page.video();
await ctx.close();
const webmPath = await video.path();
await browser.close();

const ffmpeg = process.env.FFMPEG_PATH || "ffmpeg";
const outMp4 = path.join(OUT, "gameplay-demo-540x960.mp4");
execFileSync(
  ffmpeg,
  [
    "-y",
    "-i",
    webmPath,
    "-c:v",
    "libx264",
    "-preset",
    "medium",
    "-crf",
    "23",
    "-pix_fmt",
    "yuv420p",
    "-movflags",
    "+faststart",
    "-an",
    outMp4,
  ],
  { stdio: "inherit" },
);
console.log("video:", outMp4, fs.statSync(outMp4).size);
