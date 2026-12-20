// 把 TapTap Play 构建产物同步进 taptap-play 游戏目录（保留 game.json / 封面 / 说明等文件）。
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const src = path.join(root, "dist-tap");
const dest = path.join(root, "taptap-play");

if (!fs.existsSync(path.join(src, "index.html"))) {
  console.error("dist-tap/index.html 不存在，请先运行 vite build --mode tap");
  process.exit(1);
}

fs.rmSync(path.join(dest, "assets"), { recursive: true, force: true });
fs.cpSync(path.join(src, "assets"), path.join(dest, "assets"), { recursive: true });
fs.copyFileSync(path.join(src, "index.html"), path.join(dest, "index.html"));
console.log("已同步 dist-tap -> taptap-play");
