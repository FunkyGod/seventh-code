// 一次性物料导出：把 marketing/*.svg 渲染为平台上传用 PNG。
// 用法：node scripts/export_marketing_png.mjs
import { chromium } from "@playwright/test";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const jobs = [
  { src: "marketing/cover.svg", out: "marketing/export/cover-1080x1440.png", w: 1080, h: 1440, scale: 1 },
  { src: "marketing/intro-1.svg", out: "marketing/export/intro-1-1080x1440.png", w: 1080, h: 1440, scale: 1 },
  { src: "marketing/intro-2.svg", out: "marketing/export/intro-2-1080x1440.png", w: 1080, h: 1440, scale: 1 },
  { src: "marketing/intro-3.svg", out: "marketing/export/intro-3-1080x1440.png", w: 1080, h: 1440, scale: 1 },
];

const browser = await chromium.launch();
await mkdir(resolve(root, "marketing/export"), { recursive: true });

for (const job of jobs) {
  const svg = await readFile(resolve(root, job.src), "utf8");
  const page = await browser.newPage({
    viewport: { width: job.w, height: job.h },
    deviceScaleFactor: job.scale,
  });
  await page.setContent(
    `<!doctype html><html><head><meta charset="utf-8"><style>*{margin:0;padding:0}html,body{width:${job.w}px;height:${job.h}px;overflow:hidden}svg{display:block}</style></head><body>${svg}</body></html>`,
    { waitUntil: "load" },
  );
  await page.screenshot({ path: resolve(root, job.out), type: "png" });
  console.log(`OK ${job.out}`);
  await page.close();
}
await browser.close();
