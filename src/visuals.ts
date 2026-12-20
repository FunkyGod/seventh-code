import stationImage from "./assets/station-exterior.svg";
import archiveImage from "./assets/archive-seal.svg";
import originalImage from "./assets/original-comparison-01.svg";
import evidenceImage from "./assets/intake-evidence-01.svg";
import { contentFor, level, levelFor, type Screen } from "./game";
import { originalFor, sceneFor, wallFor } from "./levelArt";

const sceneCaption = "研究站外观示意 · 无隐藏线索";

export function archiveRail(
  titles: string[],
  completed: boolean,
  levelId = 1,
  doneCount = completed ? 1 : 0,
) {
  const reach = Math.max(1, doneCount);
  return `<aside class="archive-rail" aria-label="封存档案索引">
    <a class="rail-brand" href="#home" data-action="home"><span class="rail-monogram" aria-hidden="true">Ⅶ</span><span>第七码<small>异常档案室</small></span></a>
    <div class="rail-caption"><span>封存档案</span><span>${String(levelId).padStart(2, "0")} / 10</span></div>
    <nav aria-label="调查进度">${titles
      .map((title, i) => {
        const id = i + 1;
        const current = id === levelId;
        const open = id <= reach;
        const num = String(id).padStart(2, "0");
        if (id === 1 || current)
          return `<button type="button" class="rail-item${current ? " current" : ""}" data-action="open-level" data-id="${id}" aria-label="${title}（第 ${id} 份档案）"><span>${num}</span><span>${title}</span>${current ? '<i aria-hidden="true"></i>' : '<span class="rail-lock">─</span>'}</button>`;
        if (open)
          return `<button type="button" class="rail-item unlocked" data-action="open-level" data-id="${id}" aria-label="${title}（第 ${id} 份档案）"><span>${num}</span><span>${title}</span><span class="rail-open" aria-label="已拆封">·</span></button>`;
        return `<div class="rail-item"><span>${num}</span><span>${title}</span><span class="rail-lock" aria-label="未开放">─</span></div>`;
      })
      .join("")}
    </nav><div class="rail-protocol"><span>一致性审计协议</span><strong>X—07</strong><p>记录可以被改写。<br>事实，仍能互相证明。</p></div>
  </aside>`;
}

/** Add scene assets to the existing gameplay views without changing puzzle data. */
export function visualView(
  screen: Screen,
  html: string,
  answerExpanded = false,
  levelId = 1,
) {
  if (screen === "home") {
    const start = html.indexOf('<div class="dossier-art"');
    const end = html.indexOf('</section><section class="intro-grid">', start);
    if (start !== -1 && end !== -1) {
      const visual = `<div class="hero-visual"><figure class="station-photo"><img src="${stationImage}" width="1200" height="760" alt="冷调雨夜中的栖灯研究站建筑示意图"><figcaption>${sceneCaption}</figcaption></figure><img class="archive-illustration" src="${archiveImage}" width="640" height="360" alt="写有 X-07 与封存标记的深色档案袋示意图"><span class="visual-reference">QIDENG / ARCHIVE DIVISION</span></div>`;
      return html.slice(0, start) + visual + html.slice(end);
    }
  }
  if (screen === "playing") {
    const start = html.indexOf('<section class="case-title">');
    const end = html.indexOf('<div class="rule-strip">', start);
    if (start !== -1 && end !== -1) {
      const wall = wallFor(levelId);
      const scene =
        levelId === 1
          ? `<figure class="scene-thumbnail"><button type="button" data-action="scene" aria-label="放大入职测试证据图"><img src="${evidenceImage}" width="1200" height="760" alt="四张条件卡与空白两位密码核验台的证据摆放图"><span class="image-expand" aria-hidden="true">↗</span></button><figcaption>入职测试证据图 · 点击放大查看</figcaption></figure>`
          : wall
            ? `<figure class="scene-thumbnail wall-thumbnail"><button type="button" data-action="wall" aria-label="放大${levelFor(levelId).title}案情拼贴"><img src="${wall}" width="1200" height="760" alt="${levelFor(levelId).title}案情拼贴：软木板、地图、拍立得、剪报、便签与红线"><span class="image-expand" aria-hidden="true">↗</span></button><figcaption>案情拼贴 · 图钉、照片与红线不参与推理</figcaption></figure>`
            : "";
      if (scene) {
        return (
          html.slice(0, start) +
          `<div class="case-context"><div>${html.slice(start, end)}</div>${scene}</div>` +
          html.slice(end)
        );
      }
    }
  }
  if (screen === "result" && levelId === 1 && answerExpanded) {
    return html
      .replace(
        '<div class="correction">',
        `<figure class="original-image"><button type="button" data-action="original" aria-label="放大入库清单原件"><img src="${originalImage}" width="1200" height="760" alt="B 卡原件与副本对照：原件第二位是 3，副本曾改为 2"><span class="image-expand" aria-hidden="true">↗</span></button><figcaption>已解锁原件对照图 · 下方附完整文字转录</figcaption></figure><div class="correction">`,
      );
  }
  return html;
}

export function imageDialog(
  kind: "scene" | "original" | "wall",
  levelId = 1,
) {
  const original = kind === "original";
  const wall = kind === "wall";
  const src = wall
    ? wallFor(levelId) || evidenceImage
    : levelId === 1
      ? original
        ? originalImage
        : evidenceImage
      : (original ? originalFor(levelId) : sceneFor(levelId)) || evidenceImage;
  const lv = levelFor(levelId);
  const content = contentFor(levelId);
  const title = wall
    ? `${lv.title} · 案情拼贴板`
    : levelId === 1
      ? original
        ? "入库清单 · 原件与副本对照"
        : "入职测试 · 证据摆放图"
      : `${lv.title} · ${original ? "原件与副本对照" : "现场示意"}`;
  const transcript = wall
    ? `拼贴板转录：软木板上的地图、拍立得、剪报、便签与红色棉线只呈现材料摆放和调查氛围。本关为 ${lv.length} 位密码，可用 ${lv.digits.join("、")}，数字不重复，恰好一条假记录。图钉位置、照片色差和红线走向不构成额外条件，全部条件以下方文字卡片为准。`
    : levelId === 1
      ? original
        ? "原件文字：B 卡第二位是 3。工作副本曾被修改为第二位是 2。更正时间晚于入库时间，工作副本与原件不一致。"
        : `标准转录：${lv.clues.map((c) => `${c.id}：${c.text}`).join(" ")} 密码为两位，仅用 1、2、3，数字不重复，恰好一条假记录。图片不包含额外隐藏条件，物件位置与色差不参与推理。`
      : original
        ? `原件文字：${content.originalClue} 卡真实记载「${content.originalText}」；工作副本曾被改写。${content.originalDoc.split("解锁：")[0]}`
        : `示意图不包含额外隐藏条件：本关为 ${lv.length} 位密码，可用 ${lv.digits.join("、")}，不重复，恰好一条假记录。四条条件以文字卡片为准。`;
  return {
    title,
    html: `<div class="image-tools"><span>图中文字可在下方阅读</span><button type="button" class="text-button" data-action="toggle-image-size" aria-pressed="false">原尺寸查看</button></div><div class="image-viewer" tabindex="0" aria-label="可滚动查看的证据图片"><img src="${src}" width="1200" height="760" alt="${escapeAlt(title)}"></div><p class="image-transcript">${escapeAlt(transcript)}</p>`,
  };
}

function escapeAlt(text: string) {
  return text.replace(/[<>&"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" })[c]!);
}
