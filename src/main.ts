import "./style.css";
import "./theme.css";
import "./wall.css";
import "./taptap.css";
import { archiveRail, visualView, imageDialog } from "./visuals";
import { packFor } from "./packs";
import { originalFor, sceneFor } from "./levelArt";
import {
  freshRun,
  freshSave,
  parseSave,
  SAVE_KEY,
  contentFor,
  ending,
  tutorial,
  finaleAnswer,
  finaleFor,
  finaleSolved,
  incorrectMessage,
  levelFor,
  levels,
  titles,
  unlockedThrough,
  validateCode,
  validateSubmission,
  type Save,
  type Screen,
  type Mark,
  hintGateFor,
} from "./game";
import { createStorage, type StorageAdapter } from "./storage";
import { playLevelCue, playUiCue, audioState } from "./audio";
import { tapHost, type TapMode } from "./tapHost";

const IS_TAP = import.meta.env.VITE_PLATFORM === "tap";
const app = document.querySelector<HTMLDivElement>("#app")!;
let state: Save = freshSave();
let demo = false;
let currentMode: TapMode | null = null;
let demoGen = 0;
let tapDot: HTMLElement | null = null;
let storage: StorageAdapter | undefined;
let temporary = false;
let saveError = "";
let saveLabel = "进度尚未变化";
let saveTimer: ReturnType<typeof setTimeout> | undefined;
let submitTimer: ReturnType<typeof setTimeout> | undefined;
let submitting = false;
let answerExpanded = false;
let message = "";
let dialogName:
  | "notes"
  | "hints"
  | "settings"
  | "clear-notes"
  | "reset"
  | "replay"
  | "answer"
  | "scene"
  | "wall"
  | "original"
  | "share"
  | "tutorial"
  | null = null;
let dialogReturn: HTMLElement | null = null;
let torchOn = false;
let panelObserver: IntersectionObserver | undefined;
let lampOff = false;
let writeQueue = Promise.resolve();
const escape = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
const button = (label: string, action: string, cls = "", attrs = "") =>
  `<button type="button" class="${cls}" data-action="${action}" ${attrs}>${label}</button>`;
const chevron = '<span aria-hidden="true">↗</span>';
type CaseLayout = { name: string; tag: string; deck: string };
const caseLayouts: Record<number, CaseLayout> = {
  1: { name: "勘察台", tag: "INTAKE", deck: "四张条件卡摊在台灯下，先证明你能读懂规矩。" },
  2: { name: "门禁台", tag: "ACCESS", deck: "门禁副本、访客登记与读卡日志，沿走廊重新排一遍。" },
  3: { name: "账页桌", tag: "LEDGER", deck: "账本、领用单与校准记录，把数量按列对齐。" },
  4: { name: "标签架", tag: "TAG", deck: "三色标签被挪过位置，按拍立得里的挂架还原。" },
  5: { name: "值班墙", tag: "ROSTER", deck: "值班表、交接记录与时钟读数，时间被换算成锁位。" },
  6: { name: "证词桌", tag: "TESTIMONY", deck: "三份证词摊在同一张桌上，找那一句对不上的话。" },
  7: { name: "刻度台", tag: "CODE", deck: "符号表、刻度盘与封存协议，编码要换回数字。" },
  8: { name: "双源桌", tag: "DUAL", deck: "纸面记录与设备日志并排，两条来源指向同一次封存。" },
  9: { name: "权限台", tag: "CLEARANCE", deck: "权限、时段与移交口，追查 W17 的经手路径。" },
  10: { name: "归档墙", tag: "ARCHIVE", deck: "十份原件沿时间线归位，最后一份还压在最下面。" },
};
function layoutFor(id: number): CaseLayout {
  return caseLayouts[id] ?? caseLayouts[1];
}
const wearSets: Record<number, string[]> = {
  1: ["water", "crease", "fray", "burn"],
  2: ["rust", "fold", "stain", "ghost"],
  3: ["stain", "crease", "scuff", "fold"],
  4: ["ghost", "fray", "burn", "hole"],
  5: ["water", "fold", "rust", "crease"],
  6: ["ink", "scuff", "stain", "fray"],
  7: ["burn", "ghost", "water", "fold"],
  8: ["rust", "stain", "crease", "hole"],
  9: ["scuff", "ink", "fold", "ghost"],
  10: ["water", "burn", "fold", "rust"],
};
const wearWords: Record<string, string> = {
  water: "水渍", crease: "折痕", fray: "磨损", burn: "烧灼", rust: "锈斑",
  fold: "折角", stain: "污渍", ghost: "残影", ink: "墨迹", scuff: "刮擦", hole: "破洞",
};
/** 按本关实际磨损组合生成板脚描述，与逐关差异化设定同步。 */
function wearWordsFor(levelId: number): string {
  const set = wearSets[levelId] ?? wearSets[1];
  return set.slice(0, 3).map((w) => wearWords[w] ?? w).join("、");
}
function wearFor(levelId: number, index: number) {
  const set = wearSets[levelId] ?? wearSets[1];
  const first = set[index % set.length];
  const second = set[(index + 2) % set.length];
  const extra = (index + levelId) % 3 === 0;
  return `<span class="card-wear ${first}" data-wear="${first}" aria-hidden="true"></span>${
    extra ? `<span class="card-wear ${second}" data-wear="${second}" aria-hidden="true"></span>` : ""
  }`;
}
type ThreadLink = [number, number, number];
/** 每关的红线拓扑：起点下标、终点下标、弯曲量。仅作调查氛围。 */
const threadGraphs: Record<number, ThreadLink[]> = {
  1: [
    [0, 1, 22],
    [1, 2, -24],
    [2, 3, 28],
    [3, 0, -34],
  ],
  2: [
    [0, 1, 26],
    [1, 3, -32],
    [3, 2, 20],
    [2, 4, -26],
    [4, 0, 42],
  ],
  3: [
    [0, 2, 30],
    [2, 4, -34],
    [4, 1, 22],
    [1, 3, -26],
    [3, 0, 40],
  ],
  4: [
    [0, 3, 32],
    [3, 1, -28],
    [1, 4, 20],
    [4, 2, -36],
    [2, 0, 42],
  ],
  5: [
    [0, 1, 24],
    [1, 4, -28],
    [4, 2, 34],
    [2, 5, -30],
    [5, 3, 20],
    [3, 0, 38],
  ],
  6: [
    [0, 5, -24],
    [5, 1, 28],
    [1, 3, -34],
    [3, 2, 30],
    [2, 4, -20],
    [4, 0, 40],
  ],
  7: [
    [0, 2, 30],
    [2, 4, -28],
    [4, 1, 34],
    [1, 5, -30],
    [5, 3, 24],
    [3, 0, 38],
    [0, 4, -22],
  ],
  8: [
    [0, 2, 28],
    [2, 4, -34],
    [4, 6, 24],
    [6, 5, -28],
    [5, 3, 34],
    [3, 1, -26],
    [1, 0, 40],
    [1, 4, 30],
    [2, 5, -28],
  ],
  9: [
    [0, 6, 34],
    [6, 2, -32],
    [2, 4, 24],
    [4, 1, -36],
    [1, 5, 28],
    [5, 3, -24],
    [3, 0, 38],
  ],
  10: [
    [0, 1, 26],
    [1, 4, -32],
    [4, 2, 34],
    [2, 5, -28],
    [5, 6, 22],
    [6, 3, -34],
    [3, 0, 38],
    [0, 4, 18],
  ],
};
type CollageThreadLink = [string, string, number];
/** 拼贴区的红线也逐关换连接，不总是 map→photo→memo→clip。 */
const collageThreadGraphs: Record<number, CollageThreadLink[]> = {
  1: [["map", "photo", 18], ["photo", "memo", -24], ["memo", "clip", 28], ["clip", "map", -32], ["map", "memo", -20]],
  2: [["map", "memo", 26], ["memo", "photo", -30], ["photo", "clip", 22], ["clip", "map", -26], ["map", "clip", 34]],
  3: [["map", "photo", 22], ["map", "clip", -30], ["photo", "memo", 26], ["memo", "map", -24], ["photo", "clip", 18], ["memo", "clip", -20]],
  4: [["map", "memo", 30], ["memo", "photo", -26], ["photo", "clip", 22]],
  5: [["map", "photo", 20], ["photo", "memo", 28], ["memo", "clip", -24]],
  6: [["map", "clip", 26], ["clip", "photo", -30], ["photo", "memo", 24]],
  7: [["map", "photo", 22], ["photo", "clip", -28], ["clip", "memo", 26], ["memo", "map", -32]],
  8: [["map", "memo", 28], ["map", "clip", -26], ["memo", "photo", 22], ["photo", "clip", -30], ["map", "photo", 22], ["memo", "clip", -20]],
  9: [["map", "photo", 24], ["photo", "memo", -28], ["memo", "clip", 30], ["clip", "map", -26], ["map", "clip", 36]],
  10: [["map", "clip", 28], ["clip", "memo", -26], ["memo", "photo", 30], ["photo", "map", -34]],
};
function threadGraphFor(id: number, ids: string[]) {
  const base = (threadGraphs[id] ?? threadGraphs[1]).filter(
    ([a, b]) => a < ids.length && b < ids.length && ids[a] !== ids[b],
  );
  const links = [...base];
  // 卡数比红线图多时，把没连到的节点补进来，保证每张卡都挂在一根线上
  const covered = new Set(base.flatMap(([a, b]) => [a, b]));
  for (let i = 0; i < ids.length; i += 1) {
    if (!covered.has(i)) links.push([Math.max(0, i - 1), i, i % 2 ? 26 : -26]);
  }
  let cursor = 0;
  while (links.length < ids.length) {
    links.push([cursor % ids.length, (cursor + 1) % ids.length, cursor % 2 ? 20 : -20]);
    cursor += 2;
  }
  return links.map(([a, b, bend]) => ({ from: ids[a], to: ids[b], bend }));
}

function isTapFeed(): boolean {
  return IS_TAP && tapHost.inFeed;
}
function platformNote(): string {
  return isTapFeed() ? "TapTap Play · 进度保存在平台" : "浏览器预览 · 非平台存档";
}
function saveStatus() {
  document.querySelectorAll("[data-save-status]").forEach((el) => {
    el.textContent = temporary ? "临时会话 · 未保存" : saveLabel;
  });
  const banner = document.querySelector<HTMLElement>("#save-banner");
  if (banner) {
    banner.hidden = !saveError;
    banner.innerHTML = saveError
      ? `${escape(saveError)} ${!temporary ? button("重试保存", "retry-save", "text-button") : ""}`
      : "";
  }
}
function persist(immediate = false) {
  if (saveTimer) clearTimeout(saveTimer);
  // 演示局绝不写入玩家存档。
  if (IS_TAP && tapHost.inFeed && demo) return;
  state.runs = state.runs || {};
  state.runs[String(state.levelId)] = state.run;
  if (temporary || !storage) return;
  saveLabel = "等待保存…";
  saveStatus();
  const write = () => {
    if (state.notice) delete state.notice;
    state.runs = state.runs || {};
    state.runs[String(state.levelId)] = state.run;
    // 低版 WebView 没有 structuredClone；Save 全是可序列化字段，退回 JSON 拷贝。
    const snapshot: Save =
      typeof structuredClone === "function"
        ? structuredClone(state)
        : (JSON.parse(JSON.stringify(state)) as Save);
    saveLabel = "正在保存…";
    saveStatus();
    writeQueue = writeQueue.then(async () => {
      try {
        await storage!.save(snapshot);
        saveError = "";
        saveLabel = isTapFeed() ? "✓ 进度已保存" : "✓ 进度已保存到本机";
      } catch {
        saveError = "本次进度尚未保存，退出可能丢失。";
        saveLabel = "保存失败";
      }
      saveStatus();
    });
  };
  if (immediate) write();
  else saveTimer = setTimeout(write, 500);
}
function navigate(screen: Screen, recordHistory = true) {
  if (recordHistory && !isTapFeed()) {
    if (state.screen === "home" && screen === "playing") {
      history.pushState({ screen: "directory" }, "", "#directory");
    }
    history.pushState({ screen }, "", `#${screen}`);
  }
  state.screen = screen;
  answerExpanded = false;
  message = "";
  persist(true);
  render();
  window.scrollTo(0, 0);
  document.querySelector<HTMLElement>("h1")?.focus({ preventScroll: true });
}
function aimTorch(rx = 0.42, ry = 0.34) {
  const board = document.querySelector<HTMLElement>("#board");
  const layer = board?.querySelector<HTMLElement>(".torch-layer");
  if (!board || !layer) return;
  const r = board.getBoundingClientRect();
  layer.style.setProperty("--tx", `${Math.round(r.width * rx)}px`);
  layer.style.setProperty("--ty", `${Math.round(r.height * ry)}px`);
}
type ThreadPoint = { x: number; y: number };
type ThreadCurve = { ends: string; a: ThreadPoint; c: ThreadPoint; b: ThreadPoint };
function segmentHit(a: ThreadPoint, b: ThreadPoint, c: ThreadPoint, d: ThreadPoint) {
  const rx = b.x - a.x;
  const ry = b.y - a.y;
  const sx = d.x - c.x;
  const sy = d.y - c.y;
  const den = rx * sy - ry * sx;
  if (Math.abs(den) < 1e-6) return null;
  const t = ((c.x - a.x) * sy - (c.y - a.y) * sx) / den;
  const u = ((c.x - a.x) * ry - (c.y - a.y) * rx) / den;
  if (t < 0 || t > 1 || u < 0 || u > 1) return null;
  return { x: a.x + t * rx, y: a.y + t * ry };
}
function findKnots(curves: ThreadCurve[], pins: ThreadPoint[]): ThreadPoint[] {
  const knots: ThreadPoint[] = [];
  const steps = 22;
  const pointsOf = (curve: ThreadCurve) => {
    const out: ThreadPoint[] = [];
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      const u = 1 - t;
      out.push({
        x: u * u * curve.a.x + 2 * u * t * curve.c.x + t * t * curve.b.x,
        y: u * u * curve.a.y + 2 * u * t * curve.c.y + t * t * curve.b.y,
      });
    }
    return out;
  };
  const nearPin = (point: ThreadPoint) =>
    pins.some((pin) => Math.hypot(pin.x - point.x, pin.y - point.y) < 16);
  for (let i = 0; i < curves.length; i += 1) {
    for (let j = i + 1; j < curves.length; j += 1) {
      const first = pointsOf(curves[i]);
      const second = pointsOf(curves[j]);
      for (let a = 0; a < steps; a += 1) {
        for (let b = 0; b < steps; b += 1) {
          const hit = segmentHit(first[a], first[a + 1], second[b], second[b + 1]);
          if (!hit || nearPin(hit)) continue;
          if (knots.some((knot) => Math.hypot(knot.x - hit.x, knot.y - hit.y) < 12)) continue;
          knots.push(hit);
        }
      }
    }
  }
  return knots.slice(0, 6);
}
function knotMarkup(points: ThreadPoint[]) {
  return points
    .map(
      (point) =>
        `<g class="knot" transform="translate(${point.x.toFixed(1)} ${point.y.toFixed(1)})"><circle r="3.6"/><circle r="1.3"/></g>`,
    )
    .join("");
}
function drawThreads() {
  const board = document.querySelector<HTMLElement>("#board");
  const svg = document.querySelector<SVGSVGElement>("#threads");
  if (!board || !svg) return;
  const bb = svg.getBoundingClientRect();
  if (!bb.width) return;
  const ids = levelFor(state.levelId).clues.map((c) => c.id);
  const pinOf = (id: string) => {
    const pin = board.querySelector<HTMLElement>(`[data-clue="${id}"] .pin`);
    if (!pin) return null;
    const r = pin.getBoundingClientRect();
    return { x: r.left - bb.left + r.width / 2, y: r.top - bb.top + r.height / 2 };
  };
  const pins = ids
    .map((id) => ({ id, point: pinOf(id) }))
    .filter((item): item is { id: string; point: ThreadPoint } => !!item.point);
  if (pins.length < 2) return;
  const graph = threadGraphFor(state.levelId, ids);
  const curves: ThreadCurve[] = [];
  const paths = graph
    .map(({ from, to, bend }) => {
      const a = pinOf(from);
      const b = pinOf(to);
      if (!a || !b) return "";
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2 + bend;
      const ends = `${from}-${to}`;
      curves.push({ ends, a, c: { x: mx, y: my }, b });
      return `<path data-ends="${ends}" data-bend="${bend}" d="M${a.x} ${a.y} Q${mx} ${my} ${b.x} ${b.y}"/>`;
    })
    .join("");
  const knots = findKnots(curves, pins.map((pin) => pin.point));
  svg.setAttribute("viewBox", `0 0 ${Math.round(bb.width)} ${Math.round(bb.height)}`);
  svg.innerHTML =
    paths +
    pins
      .map(
        ({ id, point }) =>
          `<circle data-ends="${id}" cx="${point.x}" cy="${point.y}" r="2.8"/>`,
      )
      .join("") +
    knotMarkup(knots);
  const suspects = levelFor(state.levelId).clues
    .filter((c) => state.run.marks[c.id] === "存疑")
    .map((c) => c.id);
  svg.querySelectorAll("[data-ends]").forEach((node) => {
    const ends = (node.getAttribute("data-ends") || "").split("-");
    node.classList.toggle("hot", suspects.some((id) => ends.includes(id)));
  });
}
function drawCollageThreads() {
  const collage = document.querySelector<HTMLElement>(".collage");
  const svg = document.querySelector<SVGSVGElement>("#collage-threads");
  if (!collage || !svg) return;
  const bb = svg.getBoundingClientRect();
  if (!bb.width || window.matchMedia("(max-width: 720px)").matches) {
    svg.innerHTML = "";
    return;
  }
  const pinOf = (name: string) => {
    const pin = collage.querySelector<HTMLElement>(`[data-thread="${name}"] .pin`);
    if (!pin) return null;
    const r = pin.getBoundingClientRect();
    return { x: r.left - bb.left + r.width / 2, y: r.top - bb.top + r.height / 2 };
  };
  const names = ["map", "photo", "memo", "clip"];
  const points = names
    .map((name) => ({ name, point: pinOf(name) }))
    .filter((item): item is { name: string; point: ThreadPoint } => !!item.point);
  if (points.length < 2) return;
  const graph = collageThreadGraphs[state.levelId] ?? collageThreadGraphs[1];
  const curves: ThreadCurve[] = [];
  const paths = graph
    .map(([from, to, bend]) => {
      const a = pinOf(from);
      const b = pinOf(to);
      if (!a || !b) return "";
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2 + bend;
      const ends = `${from}-${to}`;
      curves.push({ ends, a, c: { x: mx, y: my }, b });
      return `<path data-ends="${ends}" data-bend="${bend}" d="M${a.x} ${a.y} Q${mx} ${my} ${b.x} ${b.y}"/>`;
    })
    .join("");
  const knots = findKnots(curves, points.map((item) => item.point));
  svg.setAttribute("viewBox", `0 0 ${Math.round(bb.width)} ${Math.round(bb.height)}`);
  svg.innerHTML =
    paths +
    points
      .map(
        ({ point }) =>
          `<circle cx="${point.x}" cy="${point.y}" r="2.6"/>`,
      )
      .join("") +
    knotMarkup(knots);
}
function sound(success = false) {
  if (!state.settings.sound) return;
  playUiCue(success ? "open" : "fail");
}
function header() {
  return `<header class="masthead"><a href="#home" data-action="home" class="brand" aria-label="第七码首页"><span class="brand-symbol" aria-hidden="true">Ⅶ</span><span>栖灯研究站<small>QIDENG · ARCHIVE DIVISION</small></span></a><div class="header-actions">${button("台灯", "lamp", "text-button", `aria-pressed="${!lampOff}" aria-label="开合台灯照明"`)}${button("手电", "torch", "text-button", `aria-pressed="${torchOn}" aria-label="打开手电筒，只照亮板上一小块"`)}<span class="prototype-tag">第 ${state.levelId} 关 · 试玩版</span>${button("设置", "settings", "text-button")}</div></header>`;
}
function home() {
  const started = !!(
    Object.keys(state.completions || {}).length ||
    state.run.code ||
    state.run.falseId ||
    state.run.notes ||
    state.run.attempts ||
    state.run.hintLevel ||
    state.firstCompletion
  );
  return `<section class="hero"><div class="hero-copy"><p class="eyebrow">ANOMALY DOSSIER / X-07</p><p class="kicker">一份被改写的记录，等你核验。</p><h1 tabindex="-1">第七码<span>异常档案室</span></h1><p class="hero-description">密码藏在记录之间。<br>但其中，恰好有一条是假的。</p><div class="hero-buttons">${button(started ? "继续核验 " + chevron : "领取第一份档案 " + chevron, "begin", "primary")}${button("查看档案目录", "directory", "secondary")}${button("怎么玩 · 30 秒", "tutorial", "text-button")}${Object.keys(state.completions || {}).length === titles.length ? button("查看结局 " + chevron, "ending", "secondary") : ""}</div><p class="hero-meta">单人推理 <i>·</i> 无倒计时 <i>·</i> 随时可用提示</p></div><div class="dossier-art" aria-hidden="true"><div class="paper-back"><span>交接清单 / 01</span><div class="ruled-lines"></div></div><div class="folder-tab">X—07</div><div class="folder"><div class="folder-topline">栖灯研究站<span>内部核验</span></div><div class="folder-title">异常档案<div>入职测试</div></div><div class="folder-stamp">待核验</div><div class="folder-bottom">档案编号 001 <span>恰好一条假记录</span></div></div><div class="paper-clip"></div></div></section><section class="intro-grid"><div><span class="section-number">01 / 观察</span><h2>读懂每一条记录</h2><p>线索全部在眼前，无需寻找隐藏热点。</p></div><div><span class="section-number">02 / 推断</span><h2>找出那条伪证</h2><p>尝试一种假设，让其他记录彼此印证。</p></div><div><span class="section-number">03 / 核验</span><h2>打开封存的原件</h2><p>同时提交密码和假记录，还原被改写的事实。</p></div></section>`;
}
function directory() {
  const reach = unlockedThrough(state);
  const done = state.completions || {};
  const notice = state.notice
    ? `<div class="migration-notice" role="status">${escape(state.notice)} ${button("知道了", "dismiss-notice", "text-button")}</div>`
    : "";
  const allDone = titles.every((_, i) => done[String(i + 1)]);
  return `${notice}<section class="page-heading"><p class="eyebrow">ARCHIVE INDEX</p><h1 tabindex="-1">封存档案</h1><p>十份档案，一条逐渐清晰的时间线。通关一份，才能拆封下一份。</p></section>${allDone ? `<section class="ending-entry"><div><span>FINAL REPORT</span><strong>十份档案已全部归档</strong><p>核验报告可以提交了。结局与无剧透分享卡都在这之后。</p></div>${button("提交核验报告 " + chevron, "ending", "primary")}</section>` : ""}<div class="directory-list">${titles.map((title, i) => {
    const id = i + 1;
    const finished = !!done[String(id)];
    const open = id <= reach;
    const current = id === state.levelId;
    const body = `<span class="file-number">${String(id).padStart(2, "0")}</span><span><strong>${title}</strong><small>${finished ? "✓ 已归档 · 可回看或重玩" : open ? "已拆封 · 尚未核验" : "锁定 · 先完成上一份档案"}</small></span><span class="file-status">${finished ? "查看原件 ↗" : open ? "开始核验 ↗" : "锁定"}</span>`;
    const cls = current && open ? "available" : finished ? "completed" : open ? "next" : "locked";
    return open
      ? `<button type="button" class="directory-item ${cls}" data-action="open-level" data-id="${id}">${body}</button>`
      : `<div class="directory-item locked">${body}</div>`;
  }).join("")}</div>`;
}
function playing() {
  const lv = levelFor(state.levelId);
  const content = contentFor(state.levelId);
  const pack = packFor(state.levelId);
  const layout = layoutFor(state.levelId);
  const threadLinks = threadGraphFor(state.levelId, lv.clues.map((c) => c.id)).length;
  const marks = state.run.marks;
  const suspectCount = lv.clues.filter((c) => marks[c.id] === "存疑").length;
  const papers = pack?.papers ?? ["typed", "grid", "card", "photo", "clip", "ledger", "typed"];
  const sources = pack?.clueSources ?? [];
  const scrawl = [
    ["pencil", "先假设它成立，看看会推出什么。"],
    ["blue", "这张和其他几张放在一起，会打架吗？"],
    ["pen", "先算最确定的那一位。"],
    ["pencil", "读数和条件要一起看。"],
    ["blue", "两条来源对得上吗？"],
    ["pen", "数量、时间、权限，哪个在说谎？"],
    ["pencil", "最后一张，别急着下结论。"],
  ];
  const sourceLabel: Record<string, string> = {
    typed: "打印条件卡",
    grid: "方格便签",
    card: "打孔账页",
    photo: "设备读数照",
    clip: "剪报抄件",
    ledger: "账页抄件",
  };
  const cards = lv.clues
    .map((c, i) => {
      const mark = marks[c.id];
      const cls = mark === "存疑" ? "suspect" : mark === "暂信" ? "trusted" : "";
      const icon = mark === "暂信" ? "✓" : mark === "存疑" ? "?" : "○";
      const kind = papers[i % papers.length];
      const wear = wearFor(state.levelId, i);
      const photo =
        kind === "photo"
          ? `<div class="shot" aria-hidden="true"><svg viewBox="0 0 220 96"><rect width="220" height="96" fill="#0a0e15"/><rect x="14" y="14" width="192" height="68" rx="3" fill="#141b26" stroke="#2a3547"/><rect x="24" y="24" width="70" height="20" fill="#0d1420" stroke="#2a3547"/><text x="30" y="39" font-family="ui-monospace,monospace" font-size="13" fill="#7d8ba0">— — —</text><g fill="#1b2431"><rect x="112" y="24" width="20" height="16"/><rect x="138" y="24" width="20" height="16"/><rect x="164" y="24" width="20" height="16"/><rect x="112" y="46" width="20" height="16"/><rect x="138" y="46" width="20" height="16"/><rect x="164" y="46" width="20" height="16"/></g><text x="118" y="37" font-family="ui-monospace,monospace" font-size="11" fill="#93a0b4">1</text><text x="144" y="37" font-family="ui-monospace,monospace" font-size="11" fill="#93a0b4">2</text><text x="170" y="37" font-family="ui-monospace,monospace" font-size="11" fill="#93a0b4">3</text><text x="118" y="59" font-family="ui-monospace,monospace" font-size="11" fill="#93a0b4">4</text><text x="144" y="59" font-family="ui-monospace,monospace" font-size="11" fill="#93a0b4">5</text><text x="170" y="59" font-family="ui-monospace,monospace" font-size="11" fill="#93a0b4">6</text><circle cx="176" cy="32" r="15" fill="none" stroke="#93a0b3" stroke-width="1.5" stroke-dasharray="4 3"/><path d="M24 66h70" stroke="#22303f"/><text x="24" y="76" font-family="ui-monospace,monospace" font-size="7" fill="#5d6a7d">LOCK / X-07</text></svg></div>`
          : "";
      return `<article class="evidence-card paper-kind-${kind} ${cls}${state.run.falseId === c.id ? " chosen" : ""}" data-clue="${c.id}">
        <span class="pin" aria-hidden="true"></span><span class="card-tape" aria-hidden="true"></span>${wear}
        <div class="card-heading"><span class="record-id">${c.id}</span><span>${escape(sources[i] || sourceLabel[kind])} ／ 0${i + 1}</span><span class="card-stamp" aria-hidden="true">${layout.tag}</span></div>
        ${(c as { ref?: number }).ref ? `<span class="ref-chip">引自第 ${(c as { ref?: number }).ref} 关复原原文</span>` : ""}
        ${photo}
        <p class="clue-text">${escape(c.text)}</p>
        <p class="scrawl-line ${scrawl[i % scrawl.length][0]}" aria-hidden="true">${scrawl[i % scrawl.length][1]}</p>
        <details><summary>查看来源</summary><p>来源：${escSource(i)}。下列内容即完整条件，来源不参与真假判定。</p><p>${escape(c.text)}</p></details>
        <div class="card-bottom"><span>入库 03:0${Math.min(9, 2 + i)}</span><span class="selection-badge" ${state.run.falseId === c.id ? "" : "hidden"}>本次提交</span>${button(`${icon} ${mark}`, "mark", "mark-button", `data-id="${c.id}" aria-label="记录 ${c.id} 标记：${mark}"`)}</div>
      </article>`;
    })
    .join("");

  return `<section class="play-heading">${button("← 档案目录", "directory", "text-button")}<div class="case-label">FILE ${String(lv.id).padStart(3, "0")} <span>／ 010</span></div></section><section class="case-title"><div><p class="eyebrow">${/^[a-z]/i.test(lv.title) ? "" : "CASE FILE"} ／ ${lv.id < 10 ? "CHAPTER 0" + lv.id : "CHAPTER 10"}</p><h1 tabindex="-1">${lv.title}</h1></div><span class="outline-stamp">${state.completions?.[String(lv.id)] ? "已归档" : "待核验"}</span></section><div class="story-lead" data-tone="${escape(content.narrationTone || "neutral")}"><span class="narration-label">${escape(content.narrationLabel || "现场旁白")}</span><p>${escape(content.lead)}</p></div>${state.levelId === 1 && !state.tutorialSeen ? `<button type="button" class="tutorial-hint" data-action="tutorial">第一次来？花 30 秒看怎么玩 ${chevron}</button>` : ""}<div class="rule-strip"><strong>核验规则</strong><span>${lv.length} 位密码</span><span>仅用 ${lv.digits.join("、")}</span><span>数字不重复</span><span class="rule-important">恰好 1 条假记录</span></div><div class="game-layout"><section class="board" id="board" data-layout="${state.levelId}" aria-labelledby="evidence-title">
    <div class="board-head">
      <span class="board-title" id="evidence-title">案情分析板 ／ ${escape(pack?.boardTitle ?? lv.title)} ／ ${String(lv.clues.length).padStart(2, "0")} 件物证<em>每条物证卡才是解题记录；便签与时间线只是现场记录。标记“存疑”，相连红线会亮起。</em>${suspectCount ? `<b class="mark-count">已标 <b data-mark-count>${suspectCount}</b> 条存疑</b>` : `<b class="mark-count" data-mark-count-wrap hidden>已标 <b data-mark-count>0</b> 条存疑</b>`}<b class="layout-chip">${layout.tag} · ${layout.name}</b><b class="thread-chip">RED THREAD / ${threadLinks} LINKS</b></span>
      ${button("打开推理笔记", "notes", "text-button")}
    </div>
    ${collageMarkup()}
    ${mappingMarkup()}
    <svg class="threads" id="threads" aria-hidden="true"></svg>
    <div class="torch-layer" aria-hidden="true"></div>
    <div class="evidence-grid">${cards}</div>
    ${timelineMarkup()}
    <p class="board-note"><span class="sign" aria-hidden="true">↳</span><span>纸面有${wearWordsFor(state.levelId)}痕迹，但<strong>所有条件文字都完整可读</strong>；便签与时间线只呈现现场情况。卡片判断只是推测，提交以核验台为准。</span></p>
  </section>
  <div class="mobile-playbar"><span>${lv.clues.length} 条物证已钉好 · 恰好 1 条是假的</span>${button("前往核验台 ↓", "focus-code", "text-button")}</div>
  <button type="button" class="verify-fab" data-action="focus-code" aria-label="跳到核验台"><span>核验台</span><b>${state.run.code || "—"}${state.run.falseId ? " · " + state.run.falseId : ""}</b></button>
  <aside class="verification-panel" aria-labelledby="verify-title">
    <div class="panel-heading"><span class="eyebrow">VERIFICATION TERMINAL</span><h2 id="verify-title">档案核验台<small>输入密码 ／ 指认假记录 ／ 提交</small></h2></div>
    <label for="code"><span>01</span><span>输入${lv.length === 2 ? "两" : lv.length === 3 ? "三" : "四"}位密码</span></label>
    <input id="code" class="code-input" type="text" inputmode="numeric" autocomplete="off" aria-describedby="code-help feedback" aria-label="${lv.length === 2 ? "两位密码" : lv.length === 3 ? "三位密码" : "四位密码"}" value="${escape(state.run.code)}" placeholder="— —" ${submitting ? "disabled" : ""}>
    <p id="code-help" class="input-help">从左到右输入；数字不能重复，只用 ${lv.digits.join("、")}。</p>
    <div class="keypad">${lv.digits.map((n) => button(String(n), "digit", "key", `data-digit="${n}" aria-label="输入 ${n}" ${submitting ? "disabled" : ""}`)).join("")}${button("⌫ 退格", "backspace", "key backspace", submitting ? "disabled" : "")}</div>
    <fieldset class="false-picker"><legend><span>02</span><span>哪一条是假记录？</span></legend><div>${lv.clues.map((c) => `<label class="false-choice" title="${escape(c.text)}"><input type="radio" name="false-record" value="${c.id}" ${state.run.falseId === c.id ? "checked" : ""} ${submitting ? "disabled" : ""} aria-label="选择假记录 ${c.id}"><span><b>${c.id}</b><small>${clueSummary(c as unknown as { op: string; args: unknown[] })}</small></span></label>`).join("")}</div></fieldset>
    ${finaleBlock()}
    <p id="feedback" role="status" class="feedback">${escape(message)}</p>
    <button type="button" class="back-to-board" data-action="to-board">↑ 回到证据</button>
    ${button(submitting ? "正在解档…" : "提交核验 " + chevron, "submit", "primary submit", submitting ? "disabled" : "")}${submitting ? button("跳过动画", "skip-animation", "text-button") : ""}
    <div class="panel-foot">${button("需要一点提示？", "hints", "text-button")}<span>尝试 <b data-attempts>${state.run.attempts}</b> 次</span></div>
  </aside></div>`;
}
const DEFAULT_MAP = {
  title: "入职台 / 局部",
  labels: ["工位", "证据台", "核验台", "档案柜"],
};
const MAP_POSITIONS = [
  [43, 84],
  [92, 48],
  [146, 104],
  [188, 64],
] as const;
const DEFAULT_MEMO = {
  title: "交接便签",
  text: "先找矛盾，再找答案。所有条件文字都必须完整可读。",
};
const DEFAULT_CLIP = {
  title: "站内通讯 · 节选",
  text: "封存器只标记“恰好一张条件卡被改动”，不能定位是哪一张。",
};
function mapMarkup() {
  const pack = packFor(state.levelId);
  const map = pack?.map ?? DEFAULT_MAP;
  const labels = [...map.labels];
  while (labels.length < 4) labels.push("");
  const pins = MAP_POSITIONS.map(([x, y], i) => {
    const end = i === MAP_POSITIONS.length - 1;
    return `<circle class="map-pin" cx="${x}" cy="${y}" r="3.4"/><text x="${end ? x - 7 : x + 7}" y="${y + 3}" text-anchor="${end ? "end" : "start"}" class="map-label">${escape(labels[i])}</text>`;
  }).join("");
  return `<figure class="scrap-map" data-thread="map">
    <span class="pin steel" aria-hidden="true"></span><span class="tape" aria-hidden="true"></span>
    <p class="map-kicker">CASE MAP / ${String(state.levelId).padStart(2, "0")}</p>
    <p class="map-title">${escape(map.title)}</p>
    <svg viewBox="0 0 220 132" role="img" aria-label="${escape(map.title)}，仅作方位示意">
      <rect x="6" y="8" width="208" height="116" class="map-sheet"/>
      <path d="M8 48h204M8 84h204M74 10v112M150 10v112" class="map-rule"/>
      <path d="M22 62h44v22H22zM96 62h38v22H96zM166 26h38v26h-38zM166 96h38v20h-38z" class="map-room"/>
      <path d="M66 73h30M134 73h32M185 52v44" class="map-corridor"/>
      <path d="M44 84C66 76 82 94 92 48S150 70 146 100" class="map-route"/>
      ${pins}
      <text x="12" y="120" class="map-note">NO SCALE · 不参与判定</text>
    </svg>
    <figcaption><b>材料方位</b><small>图钉与红线仅作氛围，不是线索。</small></figcaption>
  </figure>`;
}
function collageMarkup() {
  const pack = packFor(state.levelId);
  const layout = layoutFor(state.levelId);
  const scraps = pack?.scraps?.length
    ? pack.scraps
    : [{ kind: "clip" as const, title: "研究站通讯 · 节选", text: "……离线封存器在入库时已校验原记录与密码一致；后续扫描只标记“恰好一张条件卡被改动”，不能定位是哪张……" }];
  const memo = scraps.find((s) => s.kind === "memo") ?? DEFAULT_MEMO;
  const clip = scraps.find((s) => s.kind === "clip") ?? DEFAULT_CLIP;
  const photoScrap = scraps.find((s) => s.kind === "photo");
  const src = sceneFor(state.levelId);
  const photo = `<svg viewBox="0 0 120 60"><rect width="120" height="60" fill="#0c1017"/><rect x="10" y="34" width="100" height="18" fill="#161d28"/><rect x="16" y="37" width="11" height="9" fill="#e8556633"/><rect x="31" y="37" width="11" height="9" fill="#e8556655"/><rect x="46" y="37" width="11" height="9" fill="#e8556633"/><rect x="70" y="18" width="32" height="34" fill="#1d2634"/><rect x="74" y="22" width="24" height="14" fill="#29364a"/><circle cx="86" cy="12" r="5" fill="#e8556655"/><path d="M86 17v10" stroke="#e8556644"/><path d="M10 52h100" stroke="#2b3546"/></svg>`;
  const visual = src
    ? `<button type="button" class="photo-open" data-action="scene" aria-label="放大现场示意"><img src="${src}" alt="${escape(levelFor(state.levelId).title)}现场示意" loading="lazy"><span class="image-expand" aria-hidden="true">↗</span></button>`
    : photo;
  const photoTitle = photoScrap?.title ?? "入职台留影";
  const photoText = photoScrap?.text ?? "边缘过曝，只留下桌面、门缝和一段被踩乱的脚印。";
  return `<div class="collage" aria-label="案情拼贴区：${escape(layout.name)}的地图、照片、便签、剪报与红线">
    ${mapMarkup()}
    <figure class="scrap-photo" data-thread="photo">
      <span class="pin" aria-hidden="true"></span><span class="tape" aria-hidden="true"></span>
      ${visual}
      <figcaption><b>${escape(photoTitle)}</b><small>${escape(photoText)}</small></figcaption>
    </figure>
    <article class="scrap-memo" data-thread="memo">
      <span class="pin brass" aria-hidden="true"></span><span class="tape" aria-hidden="true"></span>
      <b>${escape(memo.title)}</b><p>${escape(memo.text)}</p>
    </article>
    <article class="scrap-clip" data-thread="clip">
      <span class="pin" aria-hidden="true"></span><span class="tape" aria-hidden="true"></span>
      <b>${escape(clip.title)}</b><p>${escape(clip.text)}</p>
      <small>剪报抄件 · 不参与真假判定</small>
    </article>
    <svg class="collage-threads" id="collage-threads" aria-hidden="true"></svg>
  </div>`;
}
function mappingMarkup() {
  const pack = packFor(state.levelId);
  if (!pack?.mapping) return "";
  return `<div class="mapping-card"><span class="pin steel" aria-hidden="true"></span><b>${escape(pack.mapping.title)}</b><small>${escape(pack.mapping.note || "仅用于换算，不参与真假判定")}</small><div class="mapping-rows">${pack.mapping.rows.map(([from, to]) => `<span><i>${escape(from)}</i>${escape(to)}</span>`).join("")}</div></div>`;
}
function timelineMarkup() {
  const pack = packFor(state.levelId);
  const title = pack?.timeline?.title ?? "入库与复核记录 ／ 三枚时间戳";
  const events = pack?.timeline?.events ?? [
    { time: "03:02", label: "物证入库" },
    { time: "03:12", label: "本次核验" },
    { time: "03:40", label: "复核待办" },
  ];
  const note =
    pack?.timeline?.note ??
    "所有物证卡都登记为同一批入库，先后顺序无法只靠时间戳分辨。";
  const nodes = events
    .map(
      (e, i) =>
        `<div class="tl-node${i === 1 ? " now" : ""}"><span class="dot"></span><b>${escape(e.time)}</b><span>${escape(e.label)}</span></div>`,
    )
    .join('<div class="tl-line"></div>');
  return `<div class="wall-timeline"><p class="tl-title">${escape(title)}</p><div class="tl-track">${nodes}</div><p class="tl-note">${escape(note)}</p></div>`;
}
function priorRestorations(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const id of [8, 9]) {
    const saved = state.restorations?.[String(id)];
    const f = finaleFor(id);
    out[String(id)] =
      saved ||
      (state.completions?.[String(id)] && f ? f.answerText : "");
  }
  return out;
}
function pairValue(restored: string, group: string): string {
  return restored
    .split("|")
    .map((x) => x.split(":"))
    .find(([k]) => k === group)?.[1] ?? "";
}
function orderValue(restored: string): string[] {
  return restored.split("|").filter(Boolean);
}
function finaleBlock() {
  const f = finaleFor(state.levelId);
  if (!f) return "";
  if (f.type === "pair") {
    return `<fieldset class="restore-picker"><legend><span>03</span><span>${escape(f.prompt)}</span></legend>${f.groups
      .map(
        (g) => `<div class="restore-group"><b>${escape(g.label)}</b><div class="restore-grid">${g.options
          .map(
            (o) =>
              `<label class="restore-choice"><input type="radio" name="restore-${g.id}" value="${o.id}" ${pairValue(state.run.restored, g.id) === o.id ? "checked" : ""} ${submitting ? "disabled" : ""} aria-label="${escape(g.label)}：${escape(o.text)}"><span>${escape(o.text)}</span></label>`,
          )
          .join("")}</div></div>`,
      )
      .join("")}<p class="restore-preview">${escape(finaleAnswer(f, state.run.restored) || "两段都选好，才会拼出原文。")}</p></fieldset>`;
  }
  if (f.type === "number") {
    return `<fieldset class="restore-picker"><legend><span>03</span><span>${escape(f.prompt)}</span></legend><label class="restore-number"><span>${escape(f.fieldLabel)}</span><input id="restore-number" type="text" inputmode="numeric" autocomplete="off" maxlength="2" value="${escape(state.run.restored)}" ${submitting ? "disabled" : ""} aria-label="被改写的数字"><em>${escape(f.template.replace("{n}", "___"))}</em></label></fieldset>`;
  }
  if (f.type === "chain") {
    const prior = priorRestorations();
    const picked = orderValue(state.run.restored).reduce(
      (acc, part) => {
        const [k, v] = part.split(":");
        acc[k] = v;
        return acc;
      },
      {} as Record<string, string>,
    );
    const known = f.slots.every((slot) => !!prior[slot.id]);
    return `<fieldset class="restore-picker"><legend><span>03</span><span>${escape(f.prompt)}</span></legend>
      <div class="chain-candidates">${f.candidates
        .map((c) => `<span>${escape(c.text)}</span>`)
        .join("")}</div>
      ${known ? "" : '<p class="chain-warning">本机缺少 08／09 的复原记录：请先完成那两份档案，或从目录回看。</p>'}
      <div class="restore-slots">${f.slots
        .map(
          (slot) =>
            `<label class="restore-slot"><span>${escape(slot.label)}</span><select name="restore-prior-${slot.id}" aria-label="${escape(slot.label)}"><option value="">— 选择原文 —</option>${f.candidates
              .map(
                (c) =>
                  `<option value="${c.id}" ${picked[slot.id] === c.id ? "selected" : ""}>${escape(c.text)}</option>`,
              )
              .join("")}</select></label>`,
        )
        .join("")}</div><p class="restore-preview">${escape(finaleAnswer(f, state.run.restored, prior) || "两份原件都归位后，终局才会归档。")}</p></fieldset>`;
  }
  const picked = orderValue(state.run.restored);
  return `<fieldset class="restore-picker"><legend><span>03</span><span>${escape(f.prompt)}</span></legend><div class="restore-slots">${f.slots
    .map(
      (slot, i) =>
        `<label class="restore-slot"><span>${escape(slot)}</span><select name="restore-slot${i}" ${submitting ? "disabled" : ""} aria-label="${escape(slot)}"><option value="">— 选择片段 —</option>${f.fragments
          .map(
            (fr) =>
              `<option value="${fr.id}" ${picked[i] === fr.id ? "selected" : ""}>${escape(fr.text)}</option>`,
          )
          .join("")}</select></label>`,
    )
    .join("")}</div><p class="restore-preview">${escape(finaleAnswer(f, state.run.restored) || "三段都归位后，原文才会显现。")}</p></fieldset>`;
}
function composeFinale() {
  const f = finaleFor(state.levelId);
  if (!f) return;
  if (f.type === "number") {
    const input = document.querySelector<HTMLInputElement>("#restore-number");
    state.run.restored = input ? input.value.replace(/\D/g, "").slice(0, 2) : "";
    if (input) input.value = state.run.restored;
  } else if (f.type === "pair") {
    state.run.restored = f.groups
      .map((g) => {
        const el = document.querySelector<HTMLInputElement>(
          `input[name="restore-${g.id}"]:checked`,
        );
        return el ? `${g.id}:${el.value}` : "";
      })
      .filter(Boolean)
      .join("|");
  } else if (f.type === "chain") {
    state.run.restored = f.slots
      .map((slot) => {
        const el = document.querySelector<HTMLSelectElement>(
          `select[name="restore-prior-${slot.id}"]`,
        );
        return el && el.value ? `${slot.id}:${el.value}` : "";
      })
      .filter(Boolean)
      .join("|");
  } else {
    state.run.restored = f.slots
      .map((_, i) => {
        const el = document.querySelector<HTMLSelectElement>(
          `select[name="restore-slot${i}"]`,
        );
        return el ? el.value : "";
      })
      .filter(Boolean)
      .join("|");
  }
  persist();
  render();
  document
    .querySelector<HTMLElement>(".restore-picker")
    ?.scrollIntoView({ block: "nearest" });
}
function finaleArt(id: number) {
  const f = finaleFor(id);
  if (!f) return "";
  const text = finaleAnswer(f, state.run.restored, priorRestorations());
  return `<p class="restored-line"><span>复原原文</span><strong>${escape(text || f.answerText)}</strong></p>`;
}
function originalArt(id: number) {
  const src = originalFor(id);
  if (!src) return "";
  return `<figure class="original-image"><button type="button" data-action="original" aria-label="放大${escape(levelFor(id).title)}原件"><img src="${src}" width="1200" height="760" alt="${escape(levelFor(id).title)}：工作副本与封存原件对照"><span class="image-expand" aria-hidden="true">↗</span></button><figcaption>已解锁原件对照图 · 下方附完整文字转录</figcaption></figure>`;
}
function clueSummary(clue: { op: string; args: unknown[] }) {
  const at = (n: unknown) => `${Number(n) + 1}位`;
  const [a, b, c] = clue.args as [unknown, unknown, unknown];
  switch (clue.op) {
    case "eq": return `${at(a)}=${b}`;
    case "sum": return `${(a as number[]).map(at).join("+")}=${b}`;
    case "lt": return `${at(a)}<${at(b)}`;
    case "diff": return `${at(a)}−${at(b)}=${c}`;
    case "absdiff": return `${at(a)}/${at(b)}差${c}`;
    case "parity": return `${at(a)}为${b === 1 ? "奇" : "偶"}`;
    case "contains": return `含${a}`;
    default: return "条件";
  }
}
function escSource(i: number) {
  return ["测试包工作副本", "门禁副本", "账本抄件", "标签卡", "值班表", "证词转录", "对照表副本", "设备日志"][i % 8];
}
function result() {
  const lv = levelFor(state.levelId);
  const content = contentFor(lv.id);
  const done =
    state.completions?.[String(lv.id)] ?? state.firstCompletion ?? {
      attempts: state.run.attempts,
      hintLevel: state.run.hintLevel,
    };
  const cn = ["一", "二", "三", "四", "五", "六", "七", "八", "九", "十"][lv.id - 1];
  const originalBlock = `<div class="correction"><span>${content.originalClue} 卡工作副本</span><del>${escape(lv.clues.find((c) => c.id === content.originalClue)?.text || "")}</del><span>${content.originalClue} 卡原件转录</span><strong>${escape(content.originalText || "")}</strong></div><p>${escape((content.originalDoc || content.unlock).split("解锁：")[0])}</p>`;
  const truth = lv.clues
    .map((c) =>
      c.id === lv.false_clue
        ? `<span>${c.id} × 与原件不符</span>`
        : `<span>${c.id} ✓ 成立</span>`,
    )
    .join("");
  const heading = `<section class="result-heading"><p class="eyebrow">VERIFICATION COMPLETE / ${String(lv.id).padStart(3, "0")}</p><span class="result-seal">已归档</span><h1 tabindex="-1">第${cn}份档案，核验完成。</h1><p class="result-verdict"><span>${escape(content.verdictLabel || "结案批注")}</span> ${escape(content.verdict || "所有记录终于指向了同一个答案。")}</p></section>`;
  const footer = `<div class="result-footer"><p>首次归档：有效提交 ${done.attempts} 次 · ${done.hintLevel === 3 ? "已查看解析" : done.hintLevel ? `提示 H${done.hintLevel}` : "独立完成"}<br><small>${lv.id < 10 ? "下一份档案已拆封。" : "十份档案全部归档。核验报告可以提交了。"}</small></p><div>${button("返回档案目录 " + chevron, "directory", "primary")}${lv.id < 10 ? button("拆封下一份档案 " + chevron, "next-level", "primary") : button("提交核验报告 " + chevron, "ending", "primary")}${button("重新核验本关", "replay", "secondary")}</div></div>`;
  if (!answerExpanded) {
    return `${heading}<section class="sealed-answer" aria-labelledby="sealed-title"><div class="envelope" aria-hidden="true"><span>X—07</span><i>SEALED</i></div><div><p class="eyebrow">VERIFIED / SEALED</p><h2 id="sealed-title">核验结论已封存</h2><p>密码、假记录与原件对照已收起。<br>准备好复盘时，再亲手解封。</p>${button("解封核验详情 " + chevron, "toggle-answer-details", "primary", 'aria-expanded="false"')}<small>展开后将显示本关答案与完整解析</small></div></section>${footer}`;
  }
  const collapse = `<div class="answer-disclosure">${button("收起核验详情 ↑", "toggle-answer-details", "text-button", 'aria-expanded="true"')}</div>`;
  return `${heading}${collapse}<div class="result-grid"><section class="result-proof"><h2>你的核验结果</h2><div class="answer-pair"><div><span>密码</span><strong>${escape(lv.answer)}</strong></div><div><span>假记录</span><strong>${escape(lv.false_clue)}</strong></div></div><h3>为什么是这组答案？</h3><p>${escape(content.hints[2])}</p>${finaleArt(lv.id)}<div class="truth-list">${truth}</div></section><section class="original-document">${originalArt(lv.id)}<p class="eyebrow">ORIGINAL DOCUMENT</p><h2>${escape(content.title)} · 原件</h2><p class="document-code">X-07 / ${String(lv.id).padStart(3, "0")} / CORRECTION COPY</p>${originalBlock}<p>${escape(content.unlock)}</p><div class="document-stamp">原件已核对</div></section></div>${footer}`;
}

function shareCard(): string {
  const w = 1080;
  const h = 1440;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
    <rect width="${w}" height="${h}" fill="#090b10"/>
    <rect x="48" y="48" width="${w - 96}" height="${h - 96}" fill="none" stroke="#7a2b35" stroke-width="3"/>
    <rect x="96" y="120" width="${w - 192}" height="18" fill="#5b1e26"/>
    <text x="${w / 2}" y="250" text-anchor="middle" font-family="Songti SC, SimSun, serif" font-size="42" fill="#c9b79a" letter-spacing="8">X—07 / ANOMALY DOSSIER</text>
    <text x="${w / 2}" y="430" text-anchor="middle" font-family="Songti SC, SimSun, serif" font-size="92" fill="#f0e6d2">第七码</text>
    <text x="${w / 2}" y="520" text-anchor="middle" font-family="Songti SC, SimSun, serif" font-size="56" fill="#b8444f">异常档案室</text>
    <line x1="220" y1="600" x2="860" y2="600" stroke="#4d5462" stroke-width="2"/>
    <text x="${w / 2}" y="720" text-anchor="middle" font-family="Songti SC, SimSun, serif" font-size="58" fill="#e7dcc6">${ending.share.title}</text>
    <text x="${w / 2}" y="800" text-anchor="middle" font-family="Songti SC, SimSun, serif" font-size="40" fill="#9aa4b2">${ending.share.subtitle}</text>
    <g fill="none" stroke="#8a3a44" stroke-width="3">
      <circle cx="540" cy="960" r="132"/>
      <circle cx="540" cy="960" r="112" stroke-dasharray="6 8"/>
    </g>
    <text x="540" y="950" text-anchor="middle" font-family="ui-monospace, Consolas, monospace" font-size="96" fill="#e9c79b">10</text>
    <text x="540" y="1000" text-anchor="middle" font-family="ui-monospace, Consolas, monospace" font-size="28" fill="#c9b79a">ARCHIVED</text>
    <text x="${w / 2}" y="1180" text-anchor="middle" font-family="Songti SC, SimSun, serif" font-size="34" fill="#8f97a4">每关恰好一条假记录 · 十关全部归档</text>
    <text x="${w / 2}" y="1300" text-anchor="middle" font-family="Songti SC, SimSun, serif" font-size="26" fill="#6e7683">${ending.share.note}</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function endingView() {
  const done = state.completions || {};
  const stamps = titles
    .map((title, i) => {
      const id = i + 1;
      const c = done[String(id)];
      const mark = c
        ? c.hintLevel === 3
          ? "已看解析"
          : c.hintLevel
            ? `H${c.hintLevel}`
            : "独立完成"
        : "未归档";
      return `<li${c ? "" : ' class="pending"'}><span>${String(id).padStart(2, "0")}</span><b>${escape(title)}</b><small>${mark} · ${c ? `${c.attempts} 次提交` : "待补"}</small></li>`;
    })
    .join("");
  const restored = [8, 9, 10]
    .map((id) => {
      const f = finaleFor(id);
      if (!f) return "";
      const text = state.restorations?.[String(id)] ?? f.answerText;
      return `<p><span>${String(id).padStart(2, "0")} 复原原文</span><strong>${escape(text)}</strong></p>`;
    })
    .join("");
  const receipt = `X-07-${String(Math.max(...Object.keys(done).map(Number), 0)).padStart(3, "0")}`;
  return `<section class="ending-hero">
    <p class="eyebrow">${escape(ending.eyebrow)}</p>
    <h1 tabindex="-1">${escape(ending.title)}</h1>
    <p class="ending-receipt">核验报告回执 · ${receipt} · 十份档案已全部归位</p>
    <p class="ending-lead">${escape(ending.lead)}</p>
  </section>
  <div class="ending-grid">
    <section class="ending-report"><p class="eyebrow">FINAL REPORT</p><h2>真相摘要</h2><ul>${ending.truth.map((t) => `<li>${escape(t)}</li>`).join("")}</ul><h3>复原原文</h3>${restored || "<p>尚未留下复原记录。</p>"}</section>
    <section class="ending-index"><p class="eyebrow">ARCHIVE INDEX</p><h2>十份档案</h2><ul class="ending-list">${stamps}</ul></section>
  </div>
  <section class="ending-actions"><p>${escape(ending.closing)}</p><div>${button("回看证据 " + chevron, "directory", "primary")}${button("重玩关卡 " + chevron, "replay-ending", "secondary")}${button("生成无剧透分享图 " + chevron, "share", "secondary")}</div></section>`;
}

function render() {
  const focusAction = (document.activeElement as HTMLElement | null)?.dataset
    .action;
  document.documentElement.dataset.level = String(state.levelId);
  document.documentElement.classList.toggle(
    "large-text",
    state.settings.largeText,
  );
  document.documentElement.classList.toggle(
    "reduce-motion",
    state.settings.reduceMotion,
  );
  const view =
    state.screen === "home"
      ? home()
      : state.screen === "directory"
        ? directory()
        : state.screen === "playing"
          ? playing()
          : state.screen === "ending"
            ? endingView()
            : result();
  document.documentElement.classList.toggle("torch-on", torchOn);
  document.documentElement.classList.toggle("lamp-off", lampOff);
  app.innerHTML = `<div class="wall-grain" aria-hidden="true"></div><div class="wall-vignette" aria-hidden="true"></div><div class="wall-lamp" aria-hidden="true"></div><div class="app-layout">${archiveRail(titles, Object.keys(state.completions || {}).length > 0, state.levelId, unlockedThrough(state))}<div class="app-body">${header()}<main><div id="save-banner" class="save-banner" role="alert" hidden></div>${visualView(state.screen, view, answerExpanded, state.levelId)}</main><footer class="site-footer"><span>第七码 <i>／</i> 异常档案室</span><span data-save-status></span><small>${platformNote()}</small></footer></div></div><dialog id="overlay" aria-labelledby="dialog-title"></dialog>`;
  saveStatus();
  if (state.screen === "playing") {
    drawThreads();
    drawCollageThreads();
    panelObserver?.disconnect();
    const panel = document.querySelector<HTMLElement>(".verification-panel");
    if (panel && window.matchMedia("(max-width: 980px)").matches) {
      panelObserver = new IntersectionObserver(
        ([entry]) =>
          document.body.classList.toggle(
            "at-terminal",
            entry.isIntersecting && entry.intersectionRatio > 0.3,
          ),
        { threshold: [0, 0.3, 0.6] },
      );
      panelObserver.observe(panel);
    } else {
      document.body.classList.remove("at-terminal");
    }
  } else {
    document.body.classList.remove("at-terminal");
  }
  if (focusAction)
    app
      .querySelector<HTMLElement>(`[data-action="${focusAction}"]`)
      ?.focus({ preventScroll: true });
  if (isTapFeed()) tapHost.pushState(true);
}
function openDialog(name: NonNullable<typeof dialogName>) {
  if (!dialogName) dialogReturn = document.activeElement as HTMLElement;
  document.documentElement.classList.add("dialog-open");
  dialogName = name;
  const d = document.querySelector<HTMLDialogElement>("#overlay")!;
  let title = "";
  let content = "";
  d.classList.toggle("image-dialog", name === "scene" || name === "original" || name === "wall");
  if (name === "scene" || name === "original" || name === "wall") {
    const image = imageDialog(name, state.levelId);
    title = image.title;
    content = image.html;
  } else if (name === "tutorial") {
    title = escape(tutorial.title);
    content = `<p>${escape(tutorial.lead)}</p>
      <ol class="tutorial-rules">${tutorial.rules.map((r) => `<li>${escape(r)}</li>`).join("")}</ol>
      <div class="tutorial-steps">${tutorial.steps
        .map((step) => `<section><h3>${escape(step.title)}</h3><p>${escape(step.body)}</p></section>`)
        .join("")}</div>
      <section class="tutorial-demo"><p class="eyebrow">DEMO</p><h3>${escape(tutorial.demo.title)}</h3>
        <p class="small">${escape(tutorial.demo.rule)}</p>
        <div class="demo-cards">${tutorial.demo.cards.map((card) => `<span>${escape(card)}</span>`).join("")}</div>
        <ol class="demo-walkthrough">${tutorial.demo.walkthrough.map((line) => `<li>${escape(line)}</li>`).join("")}</ol>
        <p class="demo-result">演示答案：<b>${escape(tutorial.demo.answer)}</b> · 假记录 <b>${escape(tutorial.demo.false)}</b></p>
        <p class="small">${escape(tutorial.demo.note)}</p>
      </section>
      <p class="small">${escape(tutorial.closing)}</p>`;
  } else if (name === "share") {
    title = "无剧透分享卡";
    let preview = "";
    try {
      preview = `<div class="share-preview"><img src="${shareCard()}" width="1080" height="1440" alt="第七码结局分享卡：十份档案全部归档，不含密码、假卡与答案"></div>`;
    } catch {
      preview = "";
    }
    // 不改写系统相册：只展示可复制的本地图片，保存交给用户长按/截图或浏览器下载。
    content = `<p>这张卡只证明“十份档案已归档”，不包含任何密码、假记录或原件原文。</p>${preview}<p class="small">${escape(ending.share.note)}。浏览器预览可下载图片；小工具内可长按图片保存或用系统截图分享。</p>${preview ? button("下载图片", "download-share", "primary") : "<p>分享图生成失败，仍可继续游戏。</p>"}`;
  } else if (name === "notes") {
    title = "推理笔记";
    content = `<p>只记录你的假设，不会替你填写或排除密码。</p><div class="candidate-rows">${Array.from({ length: levelFor(state.levelId).length }, (_, i) => `<div><strong>第 ${i + 1} 位候选</strong><div>${levelFor(state.levelId).digits.map((n) => button(String(n), "candidate", "candidate", `data-position="${i}" data-digit="${n}" aria-label="第 ${i + 1} 位候选 ${n}" aria-pressed="${(state.run.candidates[i] || []).includes(n)}"`)).join("")}</div></div>`).join("")}</div><label for="notes">自由笔记 <small>最多 500 字</small></label><textarea id="notes" maxlength="500" rows="5" placeholder="例如：如果 B 为真，会发生什么？">${escape(state.run.notes)}</textarea>${button("清空全部笔记", "clear-notes", "text-button danger")}`;
  } else if (name === "hints") {
    title = "给推理一点方向";
    const nextHint = state.run.hintLevel + 1;
    const need = hintGateFor(state.levelId, nextHint);
    const short = Math.max(0, need - state.run.attempts);
    const locked = state.run.hintLevel < 3 && short > 0;
    const hintLabel = locked
      ? `再核验 ${short} 次可查看 H${nextHint}`
      : ["查看 H1 · 观察方向", "查看 H2 · 关键步骤", "查看 H3 · 将揭示答案"][state.run.hintLevel];
    content = `<p>按需查看。使用提示不影响故事，也没有分数惩罚。</p>${contentFor(state.levelId).hints
      .slice(0, state.run.hintLevel)
      .map(
        (h, i) =>
          `<section class="hint"><span>H${i + 1} / ${["方向", "关键步骤", "完整解析"][i]}</span><p>${escape(h)}</p></section>`,
      )
      .join(
        "",
      )}${
        state.run.hintLevel < 3
          ? button(hintLabel, "next-hint", "primary", locked ? "disabled" : "")
          : button("填入答案", "fill-answer", "primary")
      }${locked ? `<p class="small">本关提示要先自己试过：H${nextHint} 需要先提交失败 ${need} 次，当前失败 ${state.run.attempts} 次。</p>` : `<p class="small">提示不会自动提交或解锁档案。</p>`}`;
  } else if (name === "settings") {
    title = "阅读与声音";
    content = `<div class="settings-list">${(
      [
        ["largeText", "大字号", "正文放大至 125%"],
        ["reduceMotion", "减弱动态", "跳过解档与位移动画"],
        ["sound", "操作声音", "默认关闭；使用本地合成短音"],
      ] as const
    )
      .map(
        ([key, label, desc]) =>
          `<label><span><strong>${label}</strong><small>${desc}</small></span><input type="checkbox" data-setting="${key}" ${state.settings[key] ? "checked" : ""}></label>`,
      )
      .join(
        "",
      )}</div><p class="small">浏览器预览的存档只保存在当前浏览器，不承诺跨设备恢复。</p>${button("重置本机试玩进度", "reset", "text-button danger")}`;
  } else {
    const config = {
      "clear-notes": [
        "清空笔记？",
        `将清除候选数字、卡片判断和文字笔记${finaleFor(state.levelId) ? "，以及本关的原文复原选择" : ""}。密码、提交的假记录和关卡进度保留。`,
        "确认清空",
        "confirm-clear",
      ],
      reset: [
        "重置全部进度？",
        "会清除本机试玩进度、首次完成记录和设置。此操作无法撤销。",
        "确认重置",
        "confirm-reset",
      ],
      replay: [
        `重新核验第 ${[ "一","二","三","四","五","六","七","八","九","十" ][state.levelId - 1]} 关？`,
        "清空本轮作答、笔记与提示；首次完成记录会保留。",
        "开始重玩",
        "confirm-replay",
      ],
      answer: [
        "要查看完整答案吗？",
        "下一条提示会揭示密码和假记录。查看后仍可继续剧情。",
        "查看完整答案",
        "confirm-answer",
      ],
    }[name];
    [title] = config;
    content = `<p>${config[1]}</p><div class="dialog-buttons">${button(config[2], config[3], "primary")}${button("取消", "cancel-confirm", "secondary")}</div>`;
  }
  d.innerHTML = `<div class="dialog-heading"><h2 id="dialog-title">${title}</h2>${button("关闭", "close-dialog", "text-button")}</div>${content}`;
  if (!d.open) d.showModal();
}
function closeDialog() {
  const d = document.querySelector<HTMLDialogElement>("#overlay")!;
  const wasTutorial = dialogName === "tutorial";
  // 记下触发按钮，重绘后重新定位，避免把焦点还给已经脱离文档的旧节点。
  const returnAction = dialogReturn?.dataset.action;
  const returnId = dialogReturn?.dataset.id;
  d.close();
  document.documentElement.classList.remove("dialog-open");
  dialogName = null;
  if (wasTutorial) {
    // 真的读完再算看过：关闭教学的这一次才把入口收起来。
    state.tutorialSeen = true;
    persist(true);
    render();
  } else {
    persist(true);
  }
  const fresh = returnAction
    ? document.querySelector<HTMLElement>(
        `[data-action="${returnAction}"]${returnId ? `[data-id="${returnId}"]` : ""}`,
      )
    : null;
  (fresh ?? document.querySelector<HTMLElement>("h1"))?.focus({ preventScroll: true });
  dialogReturn = null;
}
function syncVerifyFab() {
  const fab = document.querySelector<HTMLElement>(".verify-fab b");
  if (!fab) return;
  fab.textContent = `${state.run.code || "—"}${state.run.falseId ? " · " + state.run.falseId : ""}`;
}
function setCode(raw: string) {
  if (submitting || state.run.completed) return;
  const lv = levelFor(state.levelId);
  const allowed = new RegExp(`^[${lv.digits.join("")}]*$`);
  if (!allowed.test(raw)) {
    message = `密码只能使用 ${lv.digits.join("、")}，其他字符未写入。`;
  } else {
    state.run.code = raw.slice(0, lv.length);
    message =
      raw.length > lv.length ? `密码只有 ${lv.length} 位，多余数字未写入。` : "";
    persist();
  }
  const input = document.querySelector<HTMLInputElement>("#code");
  if (input) input.value = state.run.code;
  const feedback = document.querySelector<HTMLElement>("#feedback");
  if (feedback) feedback.textContent = message;
  syncVerifyFab();
}
function finish() {
  if (submitTimer) clearTimeout(submitTimer);
  submitTimer = undefined;
  submitting = false;
  navigate("result");
}
function submit() {
  if (submitting || state.run.completed) return;
  const lv = levelFor(state.levelId);
  const error = validateSubmission(
    state.run.code,
    state.run.falseId,
    lv.id,
    state.run.restored,
    priorRestorations(),
  );
  if (error) {
    message = error;
    render();
    document
      .querySelector<HTMLInputElement>(
        state.run.code.length < lv.length
          ? "#code"
          : !lv.clues.some((c) => c.id === state.run.falseId)
            ? 'input[name="false-record"]'
            : '#restore-number, input[name^="restore"], select[name^="restore"]',
      )
      ?.focus({ preventScroll: true });
    return;
  }
  state.run.attempts++;
  const finale = finaleFor(lv.id);
  if (
    state.run.code !== lv.answer ||
    state.run.falseId !== lv.false_clue ||
    (finale ? !finaleSolved(finale, state.run.restored, priorRestorations(), true) : false)
  ) {
    // 保持统一文案：既不能泄露「密码已对」这半个答案，也避免玩家靠反馈穷举假卡。
    message = incorrectMessage;
    persist(true);
    render();
    document.querySelector<HTMLElement>("#board")?.classList.add("flicker");
    window.setTimeout(
      () => document.querySelector<HTMLElement>("#board")?.classList.remove("flicker"),
      1300,
    );
    sound();
    // Block rapid double submissions while keeping the message and current input.
    submitting = true;
    const b = document.querySelector<HTMLButtonElement>(
      '[data-action="submit"]',
    )!;
    b.disabled = true;
    submitTimer = setTimeout(() => {
      submitting = false;
      b.disabled = false;
    }, 450);
    return;
  }
  state.run.completed = true;
  const completion = {
    attempts: state.run.attempts,
    hintLevel: state.run.hintLevel,
  };
  const finaleNow = finaleFor(lv.id);
  if (finaleNow) {
    const text = finaleAnswer(finaleNow, state.run.restored, priorRestorations());
    if (text) {
      state.restorations = state.restorations || {};
      state.restorations[String(lv.id)] = text;
    }
  }
  state.completions = state.completions || {};
  state.completions[String(lv.id)] ??= completion;
  state.firstCompletion =
    lv.id === 1 ? state.completions[String(lv.id)] : (state.firstCompletion ?? state.completions[String(lv.id)]);
  submitting = true;
  message = "核验通过。正在打开封存原件…";
  persist(true);
  render();
  if (state.settings.sound) playLevelCue(lv.id, "close");
  submitTimer = setTimeout(
    finish,
    state.settings.reduceMotion ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
      ? 0
      : 600,
  );
}

app.addEventListener("click", async (event) => {
  const target = (event.target as HTMLElement).closest<HTMLElement>(
    "[data-action]",
  );
  if (!target || target.hasAttribute("disabled")) return;
  event.preventDefault();
  const action = target.dataset.action;
  if (submitting && state.run.completed && action !== "skip-animation") return;
  switch (action) {
    case "home":
      if (submitting) break;
      navigate("home");
      break;
    case "begin": {
      const screen = state.run.completed ? "result" : "playing";
      if (screen === "playing" && state.settings.sound) playLevelCue(state.levelId, "enter");
      navigate(screen);
      break;
    }
    case "directory":
      if (submitting) break;
      navigate("directory");
      break;
    case "ending": {
      const allDone = titles.every((_, i) => state.completions?.[String(i + 1)]);
      if (!allDone) break;
      state.endingCompleted = true;
      if (state.settings.sound) playLevelCue(10, "close");
      navigate("ending");
      break;
    }
    case "share":
      openDialog("share");
      break;
    case "open-level": {
      const id = Number(target.dataset.id) || 1;
      if (id > unlockedThrough(state)) break;
      if (id !== state.levelId) persist(true);
      state.levelId = id;
      state.run = state.runs?.[String(id)] || freshRun(id);
      if (!state.run.completed && state.settings.sound) playLevelCue(id, "enter");
      navigate(state.run.completed ? "result" : "playing", true);
      break;
    }
    case "settings":
      if (!submitting) openDialog("settings");
      break;
    case "tutorial":
      openDialog("tutorial");
      break;
    case "notes":
      openDialog("notes");
      break;
    case "scene":
      openDialog("scene");
      break;
    case "wall":
      openDialog("wall");
      break;
    case "toggle-image-size": {
      const viewer = document.querySelector<HTMLElement>(".image-viewer");
      if (viewer) {
        const expanded = viewer.classList.toggle("detail-size");
        target.setAttribute("aria-pressed", String(expanded));
        target.textContent = expanded ? "适应窗口" : "原尺寸查看";
      }
      break;
    }
    case "original":
      if (state.run.completed && answerExpanded) openDialog("original");
      break;
    case "toggle-answer-details":
      if (state.settings.sound) playUiCue(answerExpanded ? "tap" : "open");
      if (state.screen === "result" && state.run.completed) {
        answerExpanded = !answerExpanded;
        render();
      }
      break;
    case "hints":
      openDialog("hints");
      break;
    case "close-dialog":
      closeDialog();
      break;
    case "digit":
      if (state.settings.sound) playUiCue("tap");
      setCode(state.run.code + target.dataset.digit);
      break;
    case "backspace":
      setCode(state.run.code.slice(0, -1));
      break;
    case "lamp":
      lampOff = !lampOff;
      if (!lampOff && torchOn) {
        torchOn = false;
        document.documentElement.classList.remove("torch-on");
        document.querySelector('[data-action="torch"]')?.setAttribute("aria-pressed", "false");
      }
      document.documentElement.classList.toggle("lamp-off", lampOff);
      target.setAttribute("aria-pressed", String(!lampOff));
      break;
    case "torch":
      torchOn = !torchOn;
      if (torchOn && lampOff) {
        lampOff = false;
        document.documentElement.classList.remove("lamp-off");
        document.querySelector('[data-action="lamp"]')?.setAttribute("aria-pressed", "true");
      }
      document.documentElement.classList.toggle("torch-on", torchOn);
      target.setAttribute("aria-pressed", String(torchOn));
      if (torchOn) aimTorch(0.42, 0.34);
      break;
    case "focus-code": {
      const panel = document.querySelector<HTMLElement>(".verification-panel");
      panel?.scrollIntoView({ behavior: "smooth", block: "start" });
      document.querySelector<HTMLInputElement>("#code")?.focus({ preventScroll: true });
      break;
    }
    case "to-board":
      document.querySelector<HTMLElement>("#board")?.scrollIntoView({ behavior: "smooth", block: "start" });
      break;
    case "mark": {
      const id = target.dataset.id!;
      const marks: Mark[] = ["未判断", "暂信", "存疑"];
      state.run.marks[id] = marks[(marks.indexOf(state.run.marks[id]) + 1) % 3];
      persist();
      render();
      document
        .querySelector<HTMLElement>(`[data-action="mark"][data-id="${id}"]`)
        ?.focus({ preventScroll: true });
      break;
    }
    case "candidate": {
      const list = state.run.candidates[Number(target.dataset.position)];
      if (!list) break;
      const n = Number(target.dataset.digit);
      const i = list.indexOf(n);
      if (i === -1) list.push(n);
      else list.splice(i, 1);
      target.setAttribute("aria-pressed", String(i === -1));
      persist();
      break;
    }
    case "dismiss-notice":
      delete state.notice;
      persist(true);
      render();
      break;
    case "next-hint":
      if (state.run.attempts < hintGateFor(state.levelId, state.run.hintLevel + 1)) {
        openDialog("hints");
        break;
      }
      if (state.run.hintLevel === 2) openDialog("answer");
      else {
        state.run.hintLevel++;
        persist(true);
        openDialog("hints");
      }
      break;
    case "confirm-answer":
      state.run.hintLevel = 3;
      persist(true);
      openDialog("hints");
      break;
    case "fill-answer": {
      const lv = levelFor(state.levelId);
      state.run.code = lv.answer;
      state.run.falseId = lv.false_clue;
      closeDialog();
      message = finaleFor(state.levelId)
        ? "答案已填入密码与假记录。复原原文请按提示 H3 的内容在「03」区选择后，再提交核验。"
        : "答案已填入。请自行提交核验。";
      render();
      break;
    }
    case "clear-notes":
      openDialog("clear-notes");
      break;
    case "confirm-clear":
      state.run.notes = "";
      const lv = levelFor(state.levelId);
      state.run.candidates = lv.digits.slice(0, lv.length).map(() => []);
      state.run.restored = "";
      lv.clues.forEach((c) => { state.run.marks[c.id] = "未判断"; });
      document
        .querySelectorAll<HTMLElement>(".evidence-card")
        .forEach((card) => {
          card.classList.remove("suspect", "trusted");
          const mark = card.querySelector<HTMLButtonElement>(".mark-button")!;
          mark.textContent = "○ 未判断";
          mark.setAttribute(
            "aria-label",
            `记录 ${card.dataset.clue} 标记：未判断`,
          );
        });
      persist(true);
      openDialog("notes");
      break;
    case "reset":
      openDialog("reset");
      break;
    case "confirm-reset":
      closeDialog();
      state = freshSave();
      persist(true);
      render();
      break;
    case "next-level": {
      const nextId = Math.min(10, state.levelId + 1);
      if (nextId !== state.levelId) persist(true);
      state.levelId = nextId;
      state.run = state.runs?.[String(nextId)] || freshRun(nextId);
      if (!state.run.completed && state.settings.sound) playLevelCue(nextId, "enter");
      navigate(state.run.completed ? "result" : "playing", true);
      break;
    }
    case "replay":
      openDialog("replay");
      break;
    case "replay-ending": {
      // 结局页的「重玩关卡」直接进第 10 关重玩，不再只回目录。
      state.levelId = 10;
      state.run = freshRun(10);
      if (state.settings.sound) playLevelCue(10, "enter");
      navigate("playing");
      break;
    }
    case "confirm-replay":
      closeDialog();
      state.run = freshRun(state.levelId);
      if (state.settings.sound) playLevelCue(state.levelId, "enter");
      navigate("playing");
      break;
    case "cancel-confirm":
      openDialog(
        dialogName === "answer"
          ? "hints"
          : dialogName === "clear-notes"
            ? "notes"
            : dialogName === "reset"
              ? "settings"
              : "replay",
      );
      if (dialogName === "replay") closeDialog();
      break;
    case "submit":
      submit();
      break;
    case "skip-animation":
      if (state.run.completed) finish();
      break;
    case "retry-save":
      persist(true);
      break;
    case "download-share": {
      const image = document.querySelector<HTMLImageElement>(".share-preview img");
      if (!image) break;
      const link = document.createElement("a");
      link.href = image.src;
      link.download = "seventh-code-share.svg";
      link.click();
      break;
    }
  }
});
app.addEventListener("input", (event) => {
  const target = event.target as HTMLInputElement;
  if (target.id === "code") setCode(target.value);
  if (target.id === "restore-number" && !submitting) {
    message = "";
    composeFinale();
    document.querySelector<HTMLInputElement>("#restore-number")?.focus({ preventScroll: true });
  }
  if (target.id === "notes") {
    state.run.notes = target.value.slice(0, 500);
    persist();
  }
});
app.addEventListener("change", (event) => {
  const target = event.target as HTMLInputElement;
  if (target.name === "false-record" && !submitting) {
    state.run.falseId = target.value;
    message = "";
    persist();
    document.querySelectorAll<HTMLElement>(".evidence-card").forEach((card) => {
      const badge = card.querySelector<HTMLElement>(".selection-badge");
      if (badge) badge.hidden = card.dataset.clue !== target.value;
      card.classList.toggle("chosen", card.dataset.clue === target.value);
    });
    syncVerifyFab();
    const feedback = document.querySelector<HTMLElement>("#feedback");
    if (feedback) feedback.textContent = "";
  }
  if (target.name.startsWith("restore") && !submitting) {
    message = "";
    composeFinale();
    const feedback = document.querySelector<HTMLElement>("#feedback");
    if (feedback) feedback.textContent = "";
  }
  if (target.dataset.setting) {
    state.settings[target.dataset.setting as keyof Save["settings"]] =
      target.checked;
    document.documentElement.classList.toggle(
      "large-text",
      state.settings.largeText,
    );
    document.documentElement.classList.toggle(
      "reduce-motion",
      state.settings.reduceMotion,
    );
    persist(true);
    if (target.dataset.setting === "sound" && target.checked) playLevelCue(state.levelId, "enter");
  }
});
app.addEventListener(
  "cancel",
  (event) => {
    if ((event.target as HTMLElement).id === "overlay") {
      event.preventDefault();
      closeDialog();
    }
  },
  true,
);
document.addEventListener("keydown", (event) => {
  if (
    state.screen !== "playing" ||
    dialogName ||
    submitting ||
    event.ctrlKey ||
    event.metaKey ||
    event.altKey
  )
    return;
  const editing = (event.target as HTMLElement).matches(
    "input,textarea,select",
  );
  if (event.key === "Enter" && (event.target as HTMLElement).id === "code") {
    event.preventDefault();
    submit();
    return;
  }
  if (editing || (event.target as HTMLElement).tagName === "BUTTON") return;
  if (/^[0-9]$/.test(event.key)) {
    if (state.settings.sound) playUiCue("tap");
    event.preventDefault();
    setCode(state.run.code + event.key);
  } else if (event.key === "Backspace") {
    event.preventDefault();
    setCode(state.run.code.slice(0, -1));
  }
});
window.addEventListener("resize", () => {
  if (state.screen === "playing") {
    drawThreads();
    drawCollageThreads();
  }
});
window.addEventListener("pagehide", () => persist(true));
document.addEventListener("visibilitychange", () => {
  if (document.hidden) persist(true);
});
window.addEventListener("popstate", (event) => {
  if (dialogName) {
    closeDialog();
    history.pushState({ screen: state.screen }, "", `#${state.screen}`);
  } else if (!submitting) {
    const destination = event.state?.screen;
    const screen: Screen = ["home", "directory", "playing", "result", "ending"].includes(
      destination,
    )
      ? destination
      : "directory";
    navigate(
      screen === "result" && !state.run.completed ? "directory" : screen,
      false,
    );
  } else {
    history.pushState({ screen: state.screen }, "", `#${state.screen}`);
  }
});

function friendlyError(error: unknown): string {
  const raw = error instanceof Error ? error.message : "";
  // 浏览器原生存储异常多为英文；面向玩家统一成中文，细节留在控制台。
  if (raw && /[\u4e00-\u9fa5]/.test(raw)) return raw;
  if (raw) console.warn("存档读取失败：", raw);
  return "这台设备暂时无法读写本地存档，本次仅使用临时进度，不会覆盖原有数据。";
}

async function boot() {
  if (IS_TAP) {
    document.documentElement.dataset.platform = "tap";
    tapHost.init({
      snapshot: () => {
        const done = Object.keys(state.completions || {}).length;
        return {
          score: done,
          best: done,
          personalScore: demo ? 0 : done,
          round: state.levelId,
          over: false,
          label: demo ? "演示 · 正在核验第 1 份档案" : tapLabel(),
          audio: audioState(),
        };
      },
      onInit: (info) => {
        if (info.mode === "human") {
          if (currentMode !== "human") enterHuman(info.resume);
        } else if (currentMode !== "ai") {
          enterDemo();
        } else if (tapHost.running) {
          void runDemoScript();
        }
      },
      onRun: (running) => {
        if (!running) stopDemoScript();
        else if (currentMode === "ai") enterDemo();
        else tapHost.pushState(true);
      },
      onMode: (mode) => {
        if (mode === "human") {
          if (currentMode !== "human") enterHuman(false);
        } else {
          if (currentMode === "human") persist(true);
          enterDemo();
        }
      },
      onRestart: () => {
        if (currentMode === "ai") enterDemo();
      },
      onSafe: () => {
        if (state.screen === "playing") {
          drawThreads();
          drawCollageThreads();
        }
      },
      onMute: () => {},
      onUnlock: () => {},
    });
  }
  try {
    storage = createStorage();
    const saved = await storage.load();
    if (saved) state = saved;
    saveLabel = saved
      ? isTapFeed()
        ? "✓ 已恢复进度"
        : "✓ 已恢复本机进度"
      : isTapFeed()
        ? "进度将自动保存"
        : "进度将自动保存在本机";
  } catch (error) {
    temporary = true;
    saveError = friendlyError(error);
  }
  if (IS_TAP && tapHost.inFeed) {
    // 宿主 init 尚未到达时先进入演示；收到 init 后按其模式切换。
    if (currentMode === null) enterDemo();
    tapHost.markReady();
    return;
  }
  history.replaceState({ screen: state.screen }, "", `#${state.screen}`);
  render();
}

function resetTapTransient() {
  if (submitTimer) {
    clearTimeout(submitTimer);
    submitTimer = undefined;
  }
  submitting = false;
  message = "";
  answerExpanded = false;
  dialogName = null;
  document.documentElement.classList.remove("dialog-open");
}

function tapLabel(): string {
  const done = Object.keys(state.completions || {}).length;
  if (state.screen === "playing") return `第 ${state.levelId} 关 · 待核验`;
  if (state.screen === "result") return `第 ${state.levelId} 关 · 已归档`;
  if (state.screen === "ending") return "核验报告";
  if (state.screen === "directory") return `档案目录 · 已归档 ${done}/10`;
  return `第七码 · 已归档 ${done}/10`;
}

function stopDemoScript() {
  demoGen++;
  if (tapDot) tapDot.classList.remove("on", "press");
}

function demoWait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

function ensureTapDot(): HTMLElement {
  if (!tapDot) {
    tapDot = document.createElement("div");
    tapDot.className = "tap-dot";
    tapDot.setAttribute("aria-hidden", "true");
    document.body.appendChild(tapDot);
  }
  return tapDot;
}

async function demoTap(gen: number, selector: string, scroll = false): Promise<void> {
  if (gen !== demoGen || currentMode !== "ai") return;
  let el = document.querySelector<HTMLElement>(selector);
  if (!el) return;
  if (scroll) {
    el.scrollIntoView({ block: "center", behavior: "instant" as ScrollBehavior });
  }
  await demoWait(70);
  if (gen !== demoGen || currentMode !== "ai") return;
  el = document.querySelector<HTMLElement>(selector);
  if (!el) return;
  const rect = el.getBoundingClientRect();
  const visual =
    rect.width > 0 && rect.height > 0
      ? el
      : ((el.closest("label") as HTMLElement | null) ?? el);
  if (visual !== el) {
    visual.scrollIntoView({ block: "center", behavior: "instant" as ScrollBehavior });
  }
  await demoWait(40);
  if (gen !== demoGen || currentMode !== "ai") return;
  const vr = visual.getBoundingClientRect();
  const dot = ensureTapDot();
  const x = Math.max(10, Math.min(window.innerWidth - 10, vr.left + vr.width / 2));
  const y = Math.max(10, Math.min(window.innerHeight - 10, vr.top + vr.height / 2));
  dot.style.left = `${x}px`;
  dot.style.top = `${y}px`;
  dot.classList.add("on");
  await demoWait(230);
  if (gen !== demoGen || currentMode !== "ai") return;
  dot.classList.add("press");
  await demoWait(110);
  if (gen !== demoGen || currentMode !== "ai") return;
  dot.classList.remove("press");
  visual.click();
  await demoWait(200);
}

async function runDemoScript(): Promise<void> {
  const gen = ++demoGen;
  if (tapDot) tapDot.classList.remove("on", "press");
  await demoWait(450);
  if (gen !== demoGen || currentMode !== "ai" || !tapHost.running) return;
  // 第 1 关：把 A、B 两张记录标记为存疑，红线亮起
  await demoTap(gen, '[data-action="mark"][data-id="A"]', true);
  await demoTap(gen, '[data-action="mark"][data-id="A"]');
  await demoWait(450);
  await demoTap(gen, '[data-action="mark"][data-id="B"]', true);
  await demoTap(gen, '[data-action="mark"][data-id="B"]');
  await demoWait(350);
  // 在核验台敲入一组假设密码 21，并选一张假记录
  await demoTap(gen, '[data-action="digit"][data-digit="2"]', true);
  await demoTap(gen, '[data-action="digit"][data-digit="1"]');
  await demoWait(250);
  await demoTap(gen, '.false-choice input[value="B"]', true);
  await demoWait(250);
  // 提交 → 不成立 → 自然失败后从头再演
  await demoTap(gen, '[data-action="submit"]', true);
  await demoWait(2600);
  if (gen === demoGen && currentMode === "ai" && tapHost.running) enterDemo();
}

function enterDemo() {
  stopDemoScript();
  demo = true;
  currentMode = "ai";
  resetTapTransient();
  state = freshSave();
  state.screen = "playing";
  state.tutorialSeen = true;
  document.documentElement.classList.add("demo-mode");
  render();
  window.scrollTo(0, 0);
  tapHost.pushState(true);
  if (tapHost.running) void runDemoScript();
}

function enterHuman(_resume: boolean) {
  stopDemoScript();
  demo = false;
  currentMode = "human";
  document.documentElement.classList.remove("demo-mode");
  resetTapTransient();
  try {
    const raw = tapHost.getItem(SAVE_KEY);
    state = raw ? parseSave(raw) : freshSave();
  } catch {
    state = freshSave();
  }
  if (state.screen === "home") state.screen = "playing";
  render();
  window.scrollTo(0, 0);
  tapHost.pushState(true);
}

void boot();
