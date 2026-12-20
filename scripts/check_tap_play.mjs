// 连接本地 TapTap Play Studio（taptap-play preview）做一次真实交互回归：
// 演示→接手→手动通关第 1 关→重载恢复→交还演示。仅用于本机自检。
import { chromium } from "playwright";

const STUDIO =
  process.env.TAP_STUDIO_URL ||
  "http://localhost:8792/_studio/?view=single&preset=iphone&mode=sandbox";

const log = (...a) => console.log(...a);
const assert = (cond, msg) => {
  if (!cond) throw new Error("ASSERT: " + msg);
  log("ok -", msg);
};

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 500, height: 900 } });
await page.addInitScript(() => {
  window.__g = [];
  window.addEventListener("message", (e) => {
    if (e.data && e.data.__g) window.__g.push(e.data);
  });
});
const errors = [];
page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
page.on("console", (m) => {
  if (m.type() === "error" && !m.text().includes("Permissions policy"))
    errors.push("console: " + m.text());
});

await page.goto(STUDIO, { waitUntil: "networkidle" });
await page.waitForTimeout(1200);
const gameFrame = () => page.frames().find((f) => f.url().includes("/game/dev"));
const feedFrame = () => page.frames().find((f) => f.url().includes("/_studio/feed"));
const game = gameFrame();
assert(!!game, "game iframe loaded");
assert(
  (await game.evaluate(() => document.documentElement.dataset.platform)) === "tap",
  "platform tap applied",
);

// 演示：触点出现并在 3 秒内移动
await page.waitForTimeout(700);
const dotA = await game.evaluate(() => {
  const d = document.querySelector(".tap-dot");
  return d ? { left: d.style.left, top: d.style.top, on: d.classList.contains("on") } : null;
});
await page.waitForTimeout(1300);
const dotB = await game.evaluate(() => {
  const d = document.querySelector(".tap-dot");
  return d ? { left: d.style.left, top: d.style.top, on: d.classList.contains("on") } : null;
});
assert(!!dotA && dotA.on, "demo touch dot visible");
assert(dotA.left !== dotB.left || dotA.top !== dotB.top, "demo touch dot moves");

const feed = feedFrame();
const msgs = await feed.evaluate(() => window.__g || []);
const ready = msgs.find((m) => m.type === "ready");
const states = msgs.filter((m) => m.type === "state");
assert(!!ready, "host received ready");
assert(states.length >= 2, "heartbeat state messages received");
assert(ready.round === 1, "ready reports round 1");
log("demo label:", ready.label);

// 等演示跑完一次错误提交并重新开始（约 10 秒）
const demoTextMid = await game.evaluate(() => document.body.innerText);
await game.waitForFunction(
  () =>
    document.body.innerText.includes("这组密码与伪证尚不能解释") ||
    document.querySelector("[data-attempts]")?.textContent === "1",
  null,
  { timeout: 15000 },
);
const failed = await game.evaluate(() => ({
  attempts: document.querySelector("[data-attempts]")?.textContent,
  feedback: document.querySelector("#feedback")?.textContent || "",
}));
log("demo failed submission:", JSON.stringify(failed));
assert(failed.attempts === "1", "demo makes a natural wrong submission");
await game.waitForFunction(
  () =>
    document.querySelector("[data-attempts]")?.textContent === "0" &&
    document.querySelector("#code")?.value === "" &&
    !!document.querySelector(".tap-dot.on"),
  null,
  { timeout: 8000 },
);
const afterRestart = await game.evaluate(() => ({
  attempts: document.querySelector("[data-attempts]")?.textContent,
  dotOn: !!document.querySelector(".tap-dot.on"),
  code: document.querySelector("#code")?.value,
}));
log("after demo restart:", JSON.stringify(afterRestart));
assert(afterRestart.code === "", "demo restart cleared code input");
assert(afterRestart.dotOn, "demo running again after restart");
assert(demoTextMid.length > 100, "demo shows playable case board");

// 演示期间绝不写玩家存档
const storeBeforeTakeover = await feed.evaluate(
  () => (window.__g || []).filter((m) => m.type === "store").length,
);
assert(storeBeforeTakeover === 0, "demo never writes the player save");

// 接手
await page.getByRole("button", { name: "我来玩" }).click();
await page.waitForTimeout(900);
const human = await game.evaluate(() => ({
  demoMode: document.documentElement.classList.contains("demo-mode"),
  dotOn: !!document.querySelector(".tap-dot.on"),
  attempts: document.querySelector("[data-attempts]")?.textContent,
  code: document.querySelector("#code")?.value,
  text: document.body.innerText.slice(0, 200),
}));
log("after takeover:", JSON.stringify({ ...human, text: human.text.slice(0, 80) }));
assert(!human.demoMode, "takeover leaves demo mode");
assert(human.attempts === "0" && human.code === "", "takeover starts a fresh round (demo draft not kept)");
const humanStates = await feed.evaluate(() =>
  (window.__g || []).filter((m) => m.type === "state" && !m.label.includes("演示")),
);
assert(humanStates.length >= 1, "human state reported after takeover");
assert(humanStates.at(-1).label.includes("第 1 关"), "human state label shows case 1");

// 手动完成第 1 关：密码 12 + 假记录 A
await game.evaluate(() => {
  document.querySelector('[data-action="mark"][data-id="A"]')?.click();
  document.querySelector('[data-action="mark"][data-id="A"]')?.click();
});
await page.waitForTimeout(200);
await game.locator('[data-action="digit"][data-digit="1"]').click();
await game.locator('[data-action="digit"][data-digit="2"]').click();
await game.evaluate(() => {
  document.querySelector('.false-choice input[value="A"]')?.click();
});
await game.locator('[data-action="submit"]').click();
await page.waitForTimeout(1400);
const result = await game.evaluate(() => document.body.innerText.slice(0, 400));
assert(
  result.includes("核验完成") || result.includes("核验结论已封存"),
  "submitting correct answer opens the result page",
);
// 存档已写入宿主 store
const storeMsgs = await feed.evaluate(() =>
  (window.__g || []).filter((m) => m.type === "store"),
);
assert(storeMsgs.length >= 1, "save data sent to host via store message");

// 重载页面后接手，进度应恢复
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(1600);
const game2 = gameFrame();
await page.getByRole("button", { name: "我来玩" }).click();
await page.waitForTimeout(900);
const resumed = await game2.evaluate(() => document.body.innerText.slice(0, 400));
log("resumed text:", resumed.slice(0, 120).replace(/\n/g, " / "));
assert(
  resumed.includes("核验完成") || resumed.includes("核验结论已封存") || resumed.includes("下一份档案"),
  "progress restored after reload + takeover",
);

// 交还给演示
await page.getByRole("button", { name: "AI 演示" }).click();
await page.waitForTimeout(1600);
const handed = await game2.evaluate(() => ({
  demoMode: document.documentElement.classList.contains("demo-mode"),
  dotOn: !!document.querySelector(".tap-dot.on"),
}));
assert(handed.demoMode && handed.dotOn, "handing back restarts demo");

assert(errors.length === 0, "no page errors in game (got: " + errors.join(" | ") + ")");

// 简单尺寸检查
const metrics = await game2.evaluate(() => {
  const small = [];
  const tiny = [];
  for (const el of document.querySelectorAll("button, a, summary, input, label.false-choice")) {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    if (r.width < 44 || r.height < 44) small.push(`${el.tagName}.${el.className}:${Math.round(r.width)}x${Math.round(r.height)}`);
  }
  for (const el of document.querySelectorAll("p, span, small, button, a, label, legend, summary")) {
    if (!el.textContent?.trim() || el.children.length) continue;
    const fs = parseFloat(getComputedStyle(el).fontSize);
    if (fs < 11) tiny.push(`${el.tagName}.${el.className}:${fs}`);
  }
  return {
    scrollW: document.documentElement.scrollWidth,
    clientW: document.documentElement.clientWidth,
    small: [...new Set(small)].slice(0, 20),
    tiny: [...new Set(tiny)].slice(0, 20),
  };
});
log("metrics:", JSON.stringify(metrics, null, 1));

await browser.close();
log("ALL TAP PLAY CHECKS PASSED");
