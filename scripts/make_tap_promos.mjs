// 生成 TapTap 商店两版宣传图（严格只保留游戏名，不含游戏名以外的文字）。
// 需要本机可用的 Chromium（通过 playwright 启动）；输出到 release/taptap-store-assets/。
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const OUT = path.resolve("release/taptap-store-assets");
const SHOTS = path.join(OUT, "screenshots");
const shotB64 = fs.readFileSync(path.join(SHOTS, "01-board.png")).toString("base64");

const browser = await chromium.launch();

// ---- 16:9 横版宣传图 1920×1080：仅游戏名 + 全幅原创档案主视觉（无截图、无画中画、无其他文字） ----
{
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  await page.setContent(`<!doctype html><html><body style="margin:0;width:1920px;height:1080px;overflow:hidden;background:#090b10;font-family:'Songti SC','SimSun',serif;color:#f3e8d3">
  <div style="position:absolute;inset:0;background:
    radial-gradient(ellipse at 68% 40%, #1c2740 0%, #101623 46%, #090b10 100%)"></div>
  <svg style="position:absolute;inset:0" width="1920" height="1080" viewBox="0 0 1920 1080" fill="none">
    <defs>
      <pattern id="grid16" width="48" height="48" patternUnits="userSpaceOnUse">
        <path d="M48 0 H0 V48" stroke="#1b2538" stroke-width="1"/>
      </pattern>
      <linearGradient id="paper16" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#efe4cc"/><stop offset="1" stop-color="#d6c6a6"/>
      </linearGradient>
      <linearGradient id="paperBack16" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#e2d4b8"/><stop offset="1" stop-color="#b9a684"/>
      </linearGradient>
      <radialGradient id="vignette16" cx="46%" cy="48%" r="75%">
        <stop offset=".52" stop-color="#000" stop-opacity="0"/>
        <stop offset="1" stop-color="#000" stop-opacity=".6"/>
      </radialGradient>
    </defs>
    <rect width="1920" height="1080" fill="url(#grid16)" opacity=".55"/>

    <!-- 背景装饰档案线条 -->
    <g stroke="#4a1d26" stroke-width="3" opacity=".45">
      <path d="M70 140 H420 L500 220 H760"/>
      <path d="M70 980 H560"/>
    </g>

    <!-- 红线与图钉 -->
    <g stroke="#a02f3d" stroke-width="5" opacity=".8" stroke-linecap="round">
      <path d="M1180 86 C 1320 56, 1470 66, 1580 148" fill="none"/>
      <path d="M1180 86 C 1300 140, 1404 220, 1432 344" fill="none"/>
    </g>
    <g fill="#c23a47">
      <circle cx="1180" cy="86" r="11"/><circle cx="1580" cy="148" r="11"/><circle cx="1432" cy="344" r="11"/>
    </g>

    <!-- 档案夹主视觉（全幅插画，非截图） -->
    <g transform="translate(1234,128) rotate(4) scale(0.89)">
      <rect x="0" y="0" width="660" height="880" rx="12" fill="#141a27" stroke="#3a4150" stroke-width="3"/>
      <rect x="28" y="28" width="604" height="824" rx="6" fill="#0e131d" stroke="#2a3344" stroke-width="2"/>
      <g transform="translate(58,72) rotate(-3)">
        <rect x="0" y="0" width="520" height="700" fill="url(#paperBack16)" stroke="#8b7756" stroke-width="2"/>
      </g>
      <g transform="translate(84,92) rotate(2)">
        <rect x="0" y="0" width="510" height="700" fill="url(#paper16)" stroke="#8b7756" stroke-width="2"/>
        <!-- 证据照片卡 -->
        <rect x="40" y="48" width="200" height="240" fill="#f6f1e4" stroke="#b3a583" stroke-width="2"/>
        <rect x="54" y="64" width="172" height="170" fill="#232b3a"/>
        <path d="M80 200 C 118 140, 164 176, 194 112" stroke="#8a3a44" stroke-width="4" fill="none"/>
        <circle cx="130" cy="142" r="22" fill="none" stroke="#d8c9a8" stroke-width="3"/>
        <!-- 涂黑条 -->
        <g fill="#2a2a2a" opacity=".82">
          <rect x="276" y="72" width="188" height="17" rx="2"/>
          <rect x="276" y="114" width="150" height="17" rx="2"/>
          <rect x="276" y="156" width="174" height="17" rx="2"/>
          <rect x="276" y="198" width="112" height="17" rx="2"/>
          <rect x="46" y="360" width="414" height="15" rx="2"/>
          <rect x="46" y="404" width="348" height="15" rx="2"/>
          <rect x="46" y="448" width="396" height="15" rx="2"/>
          <rect x="46" y="492" width="250" height="15" rx="2"/>
          <rect x="46" y="570" width="320" height="15" rx="2"/>
          <rect x="46" y="614" width="226" height="15" rx="2"/>
        </g>
        <!-- 红色存疑标记 -->
        <g transform="translate(356,560) rotate(-8)">
          <rect x="0" y="0" width="140" height="62" rx="6" fill="none" stroke="#b8444f" stroke-width="4"/>
          <path d="M32 31 L62 31 M47 16 L47 46" stroke="#b8444f" stroke-width="4"/>
        </g>
      </g>
      <!-- 档案封条 -->
      <g transform="translate(470,290) rotate(18)">
        <rect x="-88" y="-27" width="176" height="54" rx="4" fill="#6f2732" stroke="#9b3c48" stroke-width="2"/>
        <rect x="-64" y="-9" width="128" height="18" fill="#2a1014" opacity=".55"/>
      </g>
      <!-- 夹子 -->
      <rect x="230" y="-24" width="190" height="56" rx="10" fill="#3a4254" stroke="#59647a" stroke-width="3"/>
      <circle cx="325" cy="8" r="14" fill="#1a2030" stroke="#59647a" stroke-width="3"/>
    </g>

    <!-- 红色印章 -->
    <g transform="translate(1626,846)">
      <circle r="112" fill="none" stroke="#6f2732" stroke-width="6" opacity=".9"/>
      <circle r="92" fill="none" stroke="#6f2732" stroke-width="3" stroke-dasharray="12 14" opacity=".9"/>
      <circle r="74" fill="#0d111a" stroke="#8a3a44" stroke-width="3"/>
      <g stroke="#c0525d" stroke-width="9" fill="none" stroke-linecap="round">
        <path d="M-42 14 C -30 -28, 16 -42, 38 -10 C 50 14, 26 42, 2 38 C -20 34, -22 6, -2 -6"/>
        <path d="M-58 38 C -36 56, 8 58, 28 44"/>
      </g>
    </g>

    <rect width="1920" height="1080" fill="url(#vignette16)"/>
  </svg>

  <div style="position:absolute;left:112px;top:440px;width:1060px">
    <div style="font-size:112px;font-weight:700;line-height:1.1;letter-spacing:5px;white-space:nowrap;text-shadow:0 14px 44px rgba(0,0,0,.6)">第七码：<span style="color:#c0525d">异常档案室</span></div>
    <div style="margin-top:54px;width:150px;height:5px;background:#6f2732"></div>
  </div>
  </body></html>`);
  await page.waitForTimeout(400);
  const file = path.join(OUT, "banner-1920x1080.png");
  await page.screenshot({ path: file });
  console.log("banner:", fs.statSync(file).size);
  await ctx.close();
}

// ---- 1:1 方版宣传图 1440×1440：仅游戏名 + 原创档案题材主视觉（非游戏截图） ----
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1440 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  await page.setContent(`<!doctype html><html><body style="margin:0;width:1440px;height:1440px;overflow:hidden;background:#090b10;font-family:'Songti SC','SimSun',serif;color:#f3e8d3">
  <div style="position:absolute;inset:0;background:
    radial-gradient(ellipse at 68% 34%, #1c2740 0%, #101623 46%, #090b10 100%)"></div>
  <div style="position:absolute;inset:44px;border:2px solid #6f2732"></div>
  <svg style="position:absolute;inset:0" width="1440" height="1440" viewBox="0 0 1440 1440" fill="none">
    <defs>
      <pattern id="grid" width="48" height="48" patternUnits="userSpaceOnUse">
        <path d="M48 0 H0 V48" stroke="#1b2538" stroke-width="1"/>
      </pattern>
      <linearGradient id="paper" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#efe4cc"/><stop offset="1" stop-color="#d6c6a6"/>
      </linearGradient>
      <linearGradient id="paperBack" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#e2d4b8"/><stop offset="1" stop-color="#b9a684"/>
      </linearGradient>
      <radialGradient id="vignette" cx="50%" cy="46%" r="72%">
        <stop offset=".55" stop-color="#000" stop-opacity="0"/>
        <stop offset="1" stop-color="#000" stop-opacity=".55"/>
      </radialGradient>
    </defs>
    <rect width="1440" height="1440" fill="url(#grid)" opacity=".55"/>

    <!-- 红线与图钉 -->
    <g stroke="#a02f3d" stroke-width="5" opacity=".8" stroke-linecap="round">
      <path d="M900 520 C 1010 560, 1010 700, 880 760" fill="none"/>
      <path d="M880 760 C 760 820, 720 940, 840 1060" fill="none"/>
      <path d="M1120 640 C 1180 760, 1090 880, 960 900" fill="none"/>
    </g>
    <g fill="#c23a47">
      <circle cx="900" cy="520" r="11"/><circle cx="880" cy="760" r="11"/>
      <circle cx="840" cy="1060" r="11"/><circle cx="1120" cy="640" r="11"/><circle cx="960" cy="900" r="11"/>
    </g>

    <!-- 档案夹主体 -->
    <g transform="translate(660,560) rotate(-6)">
      <rect x="0" y="0" width="560" height="720" rx="10" fill="#141a27" stroke="#3a4150" stroke-width="3"/>
      <rect x="26" y="26" width="508" height="668" rx="4" fill="#0e131d" stroke="#2a3344" stroke-width="2"/>
      <!-- 纸张堆叠 -->
      <g transform="translate(52,64) rotate(-3)">
        <rect x="0" y="0" width="440" height="580" fill="url(#paperBack)" stroke="#8b7756" stroke-width="2"/>
      </g>
      <g transform="translate(74,80) rotate(2)">
        <rect x="0" y="0" width="430" height="580" fill="url(#paper)" stroke="#8b7756" stroke-width="2"/>
        <!-- 照片/证据卡 -->
        <rect x="34" y="40" width="170" height="208" fill="#f6f1e4" stroke="#b3a583" stroke-width="2"/>
        <rect x="46" y="54" width="146" height="148" fill="#232b3a"/>
        <path d="M70 172 C 100 120, 140 150, 166 96" stroke="#8a3a44" stroke-width="4" fill="none"/>
        <circle cx="112" cy="122" r="18" fill="none" stroke="#d8c9a8" stroke-width="3"/>
        <!-- 涂黑条（无文字） -->
        <g fill="#2a2a2a" opacity=".82">
          <rect x="230" y="62" width="158" height="15" rx="2"/>
          <rect x="230" y="98" width="126" height="15" rx="2"/>
          <rect x="230" y="134" width="146" height="15" rx="2"/>
          <rect x="230" y="170" width="96" height="15" rx="2"/>
          <rect x="40" y="300" width="348" height="13" rx="2"/>
          <rect x="40" y="336" width="292" height="13" rx="2"/>
          <rect x="40" y="372" width="332" height="13" rx="2"/>
          <rect x="40" y="408" width="210" height="13" rx="2"/>
          <rect x="40" y="470" width="270" height="13" rx="2"/>
          <rect x="40" y="506" width="190" height="13" rx="2"/>
        </g>
        <!-- 红色存疑标记块 -->
        <g transform="translate(300,470) rotate(-8)">
          <rect x="0" y="0" width="120" height="54" rx="6" fill="none" stroke="#b8444f" stroke-width="4"/>
          <path d="M28 27 L52 27 M40 15 L40 39" stroke="#b8444f" stroke-width="4"/>
        </g>
      </g>
      <!-- 档案封条 -->
      <g transform="translate(388,232) rotate(18)">
        <rect x="-76" y="-24" width="152" height="48" rx="4" fill="#6f2732" stroke="#9b3c48" stroke-width="2"/>
        <rect x="-56" y="-8" width="112" height="16" fill="#2a1014" opacity=".55"/>
      </g>
      <!-- 夹板夹子 -->
      <rect x="200" y="-22" width="160" height="52" rx="10" fill="#3a4254" stroke="#59647a" stroke-width="3"/>
      <circle cx="280" cy="8" r="13" fill="#1a2030" stroke="#59647a" stroke-width="3"/>
    </g>

    <!-- 放大镜/印章图形 -->
    <g transform="translate(1150,1030)">
      <circle r="112" fill="none" stroke="#6f2732" stroke-width="6" opacity=".9"/>
      <circle r="92" fill="none" stroke="#6f2732" stroke-width="3" stroke-dasharray="12 14" opacity=".9"/>
      <circle r="74" fill="#0d111a" stroke="#8a3a44" stroke-width="3"/>
      <g stroke="#c0525d" stroke-width="9" fill="none" stroke-linecap="round">
        <path d="M-42 14 C -30 -28, 16 -42, 38 -10 C 50 14, 26 42, 2 38 C -20 34, -22 6, -2 -6"/>
        <path d="M-58 38 C -36 56, 8 58, 28 44"/>
      </g>
    </g>

    <!-- 底部暗角 -->
    <rect width="1440" height="1440" fill="url(#vignette)"/>
  </svg>

  <div style="position:absolute;left:128px;top:128px;width:900px">
    <div style="font-size:196px;font-weight:700;line-height:1.04;letter-spacing:10px;text-shadow:0 14px 44px rgba(0,0,0,.6)">第七码</div>
    <div style="margin-top:20px;font-size:96px;color:#c0525d;letter-spacing:16px;text-shadow:0 10px 32px rgba(0,0,0,.55)">异常档案室</div>
    <div style="margin-top:48px;width:132px;height:5px;background:#6f2732"></div>
  </div>
  </body></html>`);
  await page.waitForTimeout(400);
  const file = path.join(OUT, "square-1440x1440.png");
  await page.screenshot({ path: file });
  console.log("square:", fs.statSync(file).size);
  await ctx.close();
}

await browser.close();
console.log("promo assets written to", OUT);
