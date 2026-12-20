// 构建后修正 dist-xhs/index.html：
// Vite legacy 生成的入口是内联 `System.import(...)` 引导，小工具容器 CSP 禁止内联脚本，
// 这里改为经典 <script src> 引用；polyfills 脚本同时定义 SystemJS，执行入口后即注册模块。
// 用法：node scripts/fix_xhs_html.mjs（npm run build:xhs 之后自动执行）
import { readFileSync, writeFileSync } from "node:fs";

const path = "dist-xhs/index.html";
let html = readFileSync(path, "utf8");

const entry = html.match(
  /<script crossorigin id="vite-legacy-entry" data-src="([^"]+)">/,
);
if (!entry) {
  console.log("OK: index.html 已是经典脚本引用，无需修正");
  process.exit(0);
}
html = html.replace(
  /<script crossorigin id="vite-legacy-entry"[^>]*>[\s\S]*?<\/script>/,
  `<script crossorigin src="${entry[1]}"></script>`,
);
html = html.replace(' id="vite-legacy-polyfill"', "");
writeFileSync(path, html, "utf8");
console.log(`OK: 入口改为 <script src="${entry[1]}">`);
