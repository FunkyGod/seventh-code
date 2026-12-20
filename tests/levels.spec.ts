import { test, expect, type Page } from "@playwright/test";
import {
  CONTENT_VERSION,
  contentFor,
  contents,
  ladderFor,
  finaleAnswer,
  finaleFor,
  finaleSolved,
  freshRun,
  levels,
} from "../src/game";
import { cueSignature, playUiCue, uiCueMs } from "../src/audio";
import { packFor } from "../src/packs";
import { existsSync, readFileSync } from "node:fs";

type Clue = { id: string; op: string; args: unknown[] };

function truth(clue: Clue, code: number[]): boolean {
  const [a, b, c] = clue.args as [number, number, number] &
    [number[], number, number];
  switch (clue.op) {
    case "eq":
      return code[a as unknown as number] === b;
    case "sum":
      return (a as unknown as number[]).reduce((s, i) => s + code[i], 0) === b;
    case "lt":
      return code[a as unknown as number] < code[b];
    case "diff":
      return code[a as unknown as number] === code[b] + c;
    case "absdiff":
      return Math.abs(code[a as unknown as number] - code[b]) === c;
    case "parity":
      return code[a as unknown as number] % 2 === b;
    case "contains":
      return code.includes(a as unknown as number);
    default:
      throw new Error(`unknown op ${clue.op}`);
  }
}

function permutations(digits: number[], length: number): number[][] {
  if (length === 0) return [[]];
  const out: number[][] = [];
  for (const d of digits) {
    for (const rest of permutations(
      digits.filter((x) => x !== d),
      length - 1,
    )) {
      out.push([d, ...rest]);
    }
  }
  return out;
}

test("十关题面各有且仅有一个「密码 + 假记录」解", () => {
  expect(levels).toHaveLength(10);
  for (const level of levels) {
    const candidates = permutations(level.digits, level.length);
    expect(candidates.length).toBeGreaterThan(0);
    const solutions: string[] = [];
    for (const candidate of candidates) {
      for (const clue of level.clues as unknown as Clue[]) {
        const others = (level.clues as unknown as Clue[]).filter(
          (c) => c.id !== clue.id,
        );
        const forged = !truth(clue, candidate);
        if (forged && others.every((c) => truth(c, candidate))) {
          solutions.push(`${candidate.join("")}/${clue.id}`);
        }
      }
    }
    expect(solutions, `level ${level.id}`).toEqual([
      `${level.answer}/${level.false_clue}`,
    ]);
  }
});

/** 三关三种形态：08 双源拼接、09 数值补录、10 三段归档。选项全部来自 finale.json。 */
async function restoreFinale(page: Page, levelId: number) {
  const finale = finaleFor(levelId)!;
  if (finale.type === "pair") {
    for (const group of finale.groups) {
      const pick = group.options.find((o) => o.id === finale.correct[group.id])!;
      await page
        .getByRole("radio", { name: `${group.label}：${pick.text}`, exact: true })
        .check();
    }
    return;
  }
  if (finale.type === "number") {
    await page.getByRole("textbox", { name: finale.fieldLabel }).fill(finale.correct);
    return;
  }
  for (const slot of finale.slots) {
    await page.getByRole("combobox", { name: slot.label }).selectOption(finale.correct[slot.id]);
  }
}

/** 由 finale.json 推出三种形态的正确编码，测试不写死任何一版答案。 */
function finaleEncodings() {
  const f8 = finaleFor(8)!;
  const f9 = finaleFor(9)!;
  const f10 = finaleFor(10)!;
  if (f8.type !== "pair" || f9.type !== "number" || f10.type !== "chain") throw new Error("finale types changed");
  return {
    "8": `paper:${f8.correct.paper}|device:${f8.correct.device}`,
    "9": f9.correct,
    "10": `8:${f10.correct["8"]}|9:${f10.correct["9"]}`,
  } as Record<string, string>;
}

async function submitLevel(page: Page, code: string, falseId: string, levelId = 1) {
  if (finaleFor(levelId)) await restoreFinale(page, levelId);
  const label =
    code.length === 2
      ? "两位密码"
      : code.length === 3
        ? "三位密码"
        : "四位密码";
  await page.getByRole("textbox", { name: label }).fill(code);
  await page
    .getByRole("radio", { name: `选择假记录 ${falseId}`, exact: true })
    .check();
  await page.getByRole("button", { name: "提交核验" }).click();
}

test("十关可以连续通关，逐份解锁并显示各自原件", async ({ page }) => {
  test.setTimeout(60000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await page.getByRole("button", { name: "领取第一份档案" }).click();

  const cn = ["一", "二", "三", "四", "五", "六", "七", "八", "九", "十"];
  for (const [i, level] of levels.entries()) {
    await expect(
      page.getByRole("heading", { name: level.title, exact: true }),
    ).toBeVisible();
    await submitLevel(page, level.answer, level.false_clue, level.id);
    await expect(
      page.getByRole("heading", {
        name: `第${cn[i]}份档案，核验完成。`,
      }),
    ).toBeVisible({ timeout: 5000 });
    await expect(page.locator(".answer-pair")).toHaveCount(0);
    await page.getByRole("button", { name: "解封核验详情" }).click();
    await expect(page.locator(".answer-pair")).toBeVisible();
    await expect(page.locator(".answer-pair")).toContainText(level.answer);
    await expect
      .poll(() =>
        page
          .locator(".original-image img")
          .first()
          .evaluate((el) => (el as HTMLImageElement).naturalWidth),
      )
      .toBeGreaterThan(0);
    if (i < levels.length - 1) {
      await page.getByRole("button", { name: /拆封下一份档案/ }).click();
    }
  }
  await expect(page.locator(".result-seal").first()).toBeVisible();
  expect(errors).toEqual([]);
});

test("目录按进度解锁：未完成的下一关可进入，再往后仍锁定", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "查看档案目录" }).click();
  await expect(page.locator(".directory-item.locked")).toHaveCount(9);
  await page.locator(".directory-item.available").click();
  await submitLevel(page, levels[0].answer, levels[0].false_clue, 1);
  await page.getByRole("button", { name: /拆封下一份档案/ }).click();
  await expect(page.getByRole("heading", { name: "失效门禁" })).toBeVisible();
  await page.getByRole("button", { name: "← 档案目录" }).click();
  await expect(page.locator(".directory-item.locked")).toHaveCount(8);
  await expect(page.locator(".directory-item.completed")).toHaveCount(1);
});


test("终局三种形态各不相同，且复原结果与密码一致", () => {
  const types = [8, 9, 10].map((id) => finaleFor(id)!.type);
  expect(types).toEqual(["pair", "number", "chain"]);

  const encodings = finaleEncodings();
  for (const id of [8, 9, 10]) {
    const finale = finaleFor(id)!;
    if (finale.type !== "chain") {
      expect(finale.answerText).toBe(contentFor(id).originalText);
    } else {
      // 终局归档必须引用前两关复原出的原文
      const texts = finale.candidates.map((c) => c.text);
      expect(texts).toContain(finaleFor(8)!.answerText);
      expect(texts).toContain(finaleFor(9)!.answerText);
      expect(finale.answerText).toContain(finaleFor(8)!.answerText);
      expect(finale.answerText).toContain(finaleFor(9)!.answerText);
    }
    expect(finaleAnswer(finale, encodings[String(id)])).toBe(finale.answerText);
    expect(finaleSolved(finale, encodings[String(id)])).toBe(true);
    // 未填完整时不能算复原
    expect(finaleAnswer(finale, "")).toBeNull();
    expect(finaleSolved(finale, "")).toBe(false);
  }

  const f8 = finaleFor(8)!;
  const f9 = finaleFor(9)!;
  const f10 = finaleFor(10)!;
  if (f8.type !== "pair" || f9.type !== "number" || f10.type !== "chain") throw new Error("finale types changed");
  const otherOption = (list: { id: string }[], skip: string) => list.find((o) => o.id !== skip)!.id;
  // 08：换掉任意一段都不成立
  expect(
    finaleSolved(f8, `paper:${f8.correct.paper}|device:${otherOption(f8.groups[1].options, f8.correct.device)}`),
  ).toBe(false);
  expect(
    finaleSolved(f8, `paper:${otherOption(f8.groups[0].options, f8.correct.paper)}|device:${f8.correct.device}`),
  ).toBe(false);
  // 09：差一位数字就不成立
  expect(finaleSolved(f9, String(Number(f9.correct) - 1))).toBe(false);
  expect(finaleSolved(f9, String(Number(f9.correct) + 1))).toBe(false);
  // 10：归错档就不成立
  const slot8 = f10.slots[0].id;
  const slot9 = f10.slots[1].id;
  const enc9 = `8:${f10.correct[slot8]}|9:${otherOption(f10.candidates, f10.correct[slot9])}`;
  const enc10 = `8:${otherOption(f10.candidates, f10.correct[slot8])}|9:${f10.correct[slot9]}`;
  expect(finaleSolved(f10, enc9)).toBe(false);
  expect(finaleSolved(f10, enc10)).toBe(false);
  // 10：必须与前两关实际复原出的原文一致
  expect(
    finaleSolved(f10, `8:${f10.correct[slot8]}|9:${f10.correct[slot9]}`, {
      "8": f8.answerText,
      "9": f9.answerText,
    }),
  ).toBe(true);
  expect(
    finaleSolved(f10, `8:${f10.correct[slot8]}|9:${f10.correct[slot9]}`, {
      "8": contentFor(8).originalText + "（伪造）",
      "9": f9.answerText,
    }),
  ).toBe(false);
});

test("终局缺第三步不能提交，补上后通过", async ({ page }) => {
  const level8 = levels[7];
  const seed = {
    version: 1,
    contentVersion: CONTENT_VERSION,
    screen: "playing",
    levelId: 8,
    run: freshRun(8),
    runs: {},
    firstCompletion: null,
    completions: Object.fromEntries(
      Array.from({ length: 7 }, (_, i) => [String(i + 1), { attempts: 1, hintLevel: 0 }]),
    ),
    restorations: {},
    settings: { largeText: false, reduceMotion: false, sound: false },
  };
  await page.addInitScript((save) => {
    localStorage.setItem("seventh-code:prototype:v1", JSON.stringify(save));
  }, seed);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "双重记录" })).toBeVisible();
  await page.getByRole("textbox", { name: "四位密码" }).fill(level8.answer);
  await page.getByRole("radio", { name: `选择假记录 ${level8.false_clue}`, exact: true }).check();
  await page.getByRole("button", { name: "提交核验" }).click();
  await expect(page.getByRole("status")).toContainText("复原被改写的原文");
  // 只补一半：页面不再提示缺第一步，但仍不能通关
  const finale = finaleFor(8)!;
  if (finale.type !== "pair") throw new Error("08 should be pair");
  const first = finale.groups[0];
  const pick = first.options.find((o) => o.id === finale.correct[first.id])!;
  await page.getByRole("radio", { name: `${first.label}：${pick.text}`, exact: true }).check();
  await expect(page.getByRole("status")).not.toContainText("复原被改写的原文");
  await restoreFinale(page, 8);
  await page.getByRole("button", { name: "提交核验" }).click();
  await expect(
    page.getByRole("heading", { name: "第八份档案，核验完成。" }),
  ).toBeVisible({ timeout: 5000 });
});


test("旧题面存档：保留已归档标记，草稿作废并提示一次", async ({ page }) => {
  const legacy = {
    version: 1,
    contentVersion: "chapter-01-v2",
    screen: "playing",
    levelId: 3,
    run: { code: "315", falseId: "E", restored: "", notes: "", candidates: [[], [], []], marks: { A: "未判断", B: "未判断", C: "未判断", D: "未判断", E: "未判断" }, attempts: 2, hintLevel: 1, completed: false },
    firstCompletion: null,
    completions: {
      "1": { attempts: 1, hintLevel: 0 },
      "2": { attempts: 1, hintLevel: 0 },
    },
    restorations: {},
    settings: { largeText: false, reduceMotion: false, sound: false },
  };
  await page.addInitScript((save) => {
    localStorage.setItem("seventh-code:prototype:v1", JSON.stringify(save));
  }, legacy);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "封存档案" })).toBeVisible();
  await expect(page.locator(".migration-notice")).toBeVisible();
  await expect(page.locator(".directory-item.completed")).toHaveCount(2);
  await page.getByRole("button", { name: "知道了", exact: true }).click();
  await expect(page.locator(".migration-notice")).toHaveCount(0);

  // 新开的标签页不再注入旧档：迁移结果已经落盘，提示不会重复出现
  const page2 = await page.context().newPage();
  await page2.goto("/");
  await expect(page2.getByRole("heading", { name: "封存档案" })).toBeVisible();
  await expect(page2.locator(".migration-notice")).toHaveCount(0);
  await expect(page2.locator(".directory-item.completed")).toHaveCount(2);
  await page2.close();
});

test("后段关卡的提示要先自己试过才解锁", async ({ page }) => {
  const target = levels[4];
  const seeded = {
    version: 1,
    contentVersion: CONTENT_VERSION,
    screen: "playing",
    levelId: 5,
    run: freshRun(5),
    runs: {},
    firstCompletion: null,
    completions: Object.fromEntries(
      Array.from({ length: 4 }, (_, i) => [String(i + 1), { attempts: 1, hintLevel: 0 }]),
    ),
    restorations: {},
    settings: { largeText: false, reduceMotion: false, sound: false },
  };
  await page.addInitScript((save) => {
    localStorage.setItem("seventh-code:prototype:v1", JSON.stringify(save));
  }, seeded);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: target.title, exact: true })).toBeVisible();

  await page.getByRole("button", { name: "需要一点提示？" }).click();
  await expect(page.getByRole("button", { name: "查看 H1 · 观察方向", exact: true })).toBeEnabled();
  await page.getByRole("button", { name: "查看 H1 · 观察方向", exact: true }).click();
  await expect(page.locator(".hint")).toHaveCount(1);
  const gate = ladderFor(5).hintGate;
  await expect(
    page.getByRole("button", { name: `再核验 ${gate.h2} 次可查看 H2`, exact: true }),
  ).toBeDisabled();
  await expect(page.getByText(/本关提示要先自己试过/)).toBeVisible();
  await page.getByRole("button", { name: "关闭", exact: true }).click();

  // 提交一次错误答案后，H2 解锁
  const wrong = target.answer.split("").reverse().join("");
  await page.getByRole("textbox", { name: "三位密码" }).fill(wrong);
  await page
    .getByRole("radio", { name: `选择假记录 ${target.clues[0].id}`, exact: true })
    .check();
  await page.getByRole("button", { name: "提交核验" }).click();
  await expect(page.getByRole("status")).toContainText("尚不能解释所有记录");
  await page.getByRole("button", { name: "需要一点提示？" }).click();
  await expect(page.getByRole("button", { name: "查看 H2 · 关键步骤", exact: true })).toBeEnabled();
});

test("手机端：一键跳到核验台，且能回到证据", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("button", { name: "领取第一份档案" }).click();
  await expect(page.locator(".collage")).toBeVisible();
  await expect(page.locator(".scrap-map")).toBeVisible();
  await expect(page.locator(".verify-fab")).toBeVisible();
  await page.locator(".verify-fab").click();
  await expect(page.locator("#code")).toBeFocused();
  await expect
    .poll(
      () =>
        page
          .locator(".verification-panel")
          .evaluate((el) => Math.round(el.getBoundingClientRect().top)),
      { timeout: 4000 },
    )
    .toBeLessThan(240);
  await page.getByRole("button", { name: "↑ 回到证据" }).click();
  await expect
    .poll(
      () =>
        page
          .locator("#board")
          .evaluate((el) => Math.round(el.getBoundingClientRect().top)),
      { timeout: 4000 },
    )
    .toBeLessThan(200);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBeTruthy();
});


test("终局归档以第 8、9 关实际复原的原文为准", async ({ page }) => {
  const level10 = levels[9];
  const f8 = finaleFor(8)!;
  const f9 = finaleFor(9)!;
  const f10 = finaleFor(10)!;
  if (f10.type !== "chain") throw new Error("10 should be chain");
  const seed = (restorations: Record<string, string>) => ({
    version: 1,
    contentVersion: CONTENT_VERSION,
    screen: "playing",
    levelId: 10,
    run: freshRun(10),
    runs: {},
    firstCompletion: null,
    completions: Object.fromEntries(
      Array.from({ length: 9 }, (_, i) => [String(i + 1), { attempts: 1, hintLevel: 0 }]),
    ),
    restorations,
    settings: { largeText: false, reduceMotion: false, sound: false },
  });

  const archive = async (target: Page) => {
    await target.getByRole("textbox", { name: "四位密码" }).fill(level10.answer);
    await target
      .getByRole("radio", { name: `选择假记录 ${level10.false_clue}`, exact: true })
      .check();
    for (const slot of f10.slots) {
      await target
        .getByRole("combobox", { name: slot.label })
        .selectOption(f10.correct[slot.id]);
    }
    await target.getByRole("button", { name: "提交核验" }).click();
  };

  await page.addInitScript((save) => {
    localStorage.setItem("seventh-code:prototype:v1", JSON.stringify(save));
  }, seed({ "8": contentFor(8).originalText + "（伪造）" }));
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "最后一份档案" })).toBeVisible();
  await archive(page);
  await expect(page.getByRole("status")).toContainText("尚不能解释所有记录");
  await expect(
    page.getByRole("heading", { name: "第十份档案，核验完成。" }),
  ).toHaveCount(0);

  // 复原记录正确时，同样的选择才能归档
  const page2 = await page.context().newPage();
  await page2.addInitScript((save) => {
    localStorage.setItem("seventh-code:prototype:v1", JSON.stringify(save));
  }, seed({ "8": f8.answerText, "9": f9.answerText }));
  await page2.goto("/");
  await archive(page2);
  await expect(
    page2.getByRole("heading", { name: "第十份档案，核验完成。" }),
  ).toBeVisible({ timeout: 5000 });
  await page2.close();
});


test("十关都具备案情拼贴材料与专属拼贴板插图", async ({ page }) => {
  for (const level of levels) {
    const padded = String(level.id).padStart(2, "0");
    expect(existsSync(`src/assets/level-${padded}-wall.svg`), `level ${level.id} wall art`).toBe(true);
    if (level.id === 1) continue;
    const pack = packFor(level.id);
    expect(pack, `level ${level.id} pack`).toBeTruthy();
    expect(pack!.map?.labels.length, `level ${level.id} map labels`).toBeGreaterThanOrEqual(3);
    expect(pack!.scraps.length, `level ${level.id} scraps`).toBeGreaterThanOrEqual(1);
  }

  // 后段关卡在真实页面里同样有地图、拍立得、便签、剪报与红线
  const seeded = {
    version: 1,
    contentVersion: CONTENT_VERSION,
    screen: "playing",
    levelId: 5,
    run: freshRun(5),
    runs: {},
    firstCompletion: null,
    completions: Object.fromEntries(
      Array.from({ length: 4 }, (_, i) => [String(i + 1), { attempts: 1, hintLevel: 0 }]),
    ),
    restorations: {},
    settings: { largeText: false, reduceMotion: false, sound: false },
  };
  await page.addInitScript((save) => {
    localStorage.setItem("seventh-code:prototype:v1", JSON.stringify(save));
  }, seeded);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "午夜值班" })).toBeVisible();
  await expect(page.locator(".collage")).toBeVisible();
  await expect(page.locator(".scrap-map svg")).toBeVisible();
  await expect(page.locator(".scrap-photo img")).toBeVisible();
  await expect(page.locator(".scrap-memo")).toBeVisible();
  await expect(page.locator(".scrap-clip")).toBeVisible();
  await expect(page.locator(".wall-thumbnail img")).toBeVisible();
  expect(await page.locator("#threads path").count()).toBeGreaterThanOrEqual(6);
  expect(await page.locator("#collage-threads path").count()).toBeGreaterThanOrEqual(3);
  expect(await page.locator("#threads .knot").count()).toBeGreaterThan(0);
  expect(await page.locator("#collage-threads .knot").count()).toBeGreaterThan(0);
  await expect(page.locator(".wall-thumbnail img")).toHaveAttribute(
    "src",
    /level-05-wall/,
  );
});

test("十关的拼贴布局、照片与信息卡都有明显差别", async ({ browser }) => {
  const defaultPapers = ["typed", "grid", "card", "photo", "clip", "ledger", "typed"];
  const paperSignatures = new Set<string>();
  for (const level of levels) {
    const padded = String(level.id).padStart(2, "0");
    const wall = readFileSync(`src/assets/level-${padded}-wall.svg`, "utf8");
    expect(wall, `level ${level.id} own photo crop A`).toContain(`s${level.id}a-`);
    expect(wall, `level ${level.id} own photo crop B`).toContain(`s${level.id}b-`);
    expect(wall, `level ${level.id} yarn crossing`).toContain("threadKnot");
    expect(wall, `level ${level.id} paper wear`).toContain("paperWear");
    expect(wall, `level ${level.id} tape material`).toContain("data-tape");
    expect(wall, `level ${level.id} wall material`).toContain(`wall${level.id}`);
    expect(wall, `level ${level.id} ambient light`).toContain(`ambient${level.id}`);
    const papers = (packFor(level.id)?.papers ?? defaultPapers).slice(0, level.clues.length);
    paperSignatures.add(papers.join(","));
  }
  expect(paperSignatures.size, "每关纸型序列应不同").toBe(levels.length);

  const layoutSignatures = new Set<string>();
  const cardSignatures = new Set<string>();
  const threadSignatures = new Set<string>();
  const collageThreadSignatures = new Set<string>();
  const tapeSignatures = new Set<string>();
  const pinSignatures = new Set<string>();
  const noteSignatures = new Set<string>();
  const wearSignatures = new Set<string>();
  const bodySignatures = new Set<string>();
  const lampSignatures = new Set<string>();
  const vignetteSignatures = new Set<string>();
  const surfaceSignatures = new Set<string>();
  const frameSignatures = new Set<string>();
  for (const level of levels) {
    const context = await browser.newContext();
    const page = await context.newPage();
    const seeded = {
      version: 1,
      contentVersion: CONTENT_VERSION,
      screen: "playing",
      levelId: level.id,
      run: freshRun(level.id),
      runs: {},
      firstCompletion: null,
      completions: Object.fromEntries(
        Array.from({ length: level.id - 1 }, (_, i) => [String(i + 1), { attempts: 1, hintLevel: 0 }]),
      ),
      restorations: {},
      settings: { largeText: false, reduceMotion: false, sound: false },
    };
    await page.addInitScript((save) => {
      localStorage.setItem("seventh-code:prototype:v1", JSON.stringify(save));
    }, seeded);
    await page.goto("/");
    await expect(page.getByRole("heading", { name: level.title, exact: true })).toBeVisible();
    await expect(page.locator(".board")).toHaveAttribute("data-layout", String(level.id));
    const view = await page.evaluate(() => {
      const collage = document.querySelector(".collage")!;
      const items = [...collage.querySelectorAll(".scrap-map, .scrap-photo, .scrap-memo, .scrap-clip")].map((el) => ({
        kind: [...el.classList].find((c) => c.startsWith("scrap-"))!,
        x: Math.round(el.getBoundingClientRect().x),
        y: Math.round(el.getBoundingClientRect().y),
        w: Math.round(el.getBoundingClientRect().width),
      }));
      const grid = document.querySelector(".evidence-grid")!;
      const cards = [...document.querySelectorAll(".evidence-card")].map((el) => ({
        kind: [...el.classList].find((c) => c.startsWith("paper-kind-"))!,
        stamp: el.querySelector(".card-stamp")?.textContent,
        w: Math.round(el.getBoundingClientRect().width),
      }));
      const tape = document.querySelector(".scrap-photo .tape")!;
      const tapeStyle = getComputedStyle(tape);
      const pin = document.querySelector(".scrap-photo .pin")!;
      const pinStyle = getComputedStyle(pin);
      const memo = document.querySelector(".scrap-memo")!;
      const memoStyle = getComputedStyle(memo);
      const memoText = getComputedStyle(memo.querySelector("p")!);
      const wear = [...document.querySelectorAll(".card-wear")].map((el) => (el as HTMLElement).dataset.wear).filter(Boolean);
      const bodyStyle = getComputedStyle(document.body);
      const lampStyle = getComputedStyle(document.querySelector(".wall-lamp")!);
      const vignetteStyle = getComputedStyle(document.querySelector(".wall-vignette")!);
      const boardStyle = getComputedStyle(document.querySelector(".board")!);
      const timeline = document.querySelector(".wall-timeline .tl-track");
      const threads = [...document.querySelectorAll("#threads path")].map((path) => ({
        ends: (path as HTMLElement).dataset.ends,
        bend: (path as HTMLElement).dataset.bend,
      }));
      const collageThreads = [...document.querySelectorAll("#collage-threads path")].map((path) => ({
        ends: (path as HTMLElement).dataset.ends,
        bend: (path as HTMLElement).dataset.bend,
      }));
      return {
        layout: (document.querySelector(".board") as HTMLElement).dataset.layout,
        chip: document.querySelector(".layout-chip")?.textContent,
        threadChip: document.querySelector(".thread-chip")?.textContent,
        items: items.sort((a, b) => a.y - b.y || a.x - b.x),
        cols: getComputedStyle(grid).gridTemplateColumns,
        cards,
        threads,
        collageThreads,
        tape: {
          bg: tapeStyle.backgroundImage,
          w: tapeStyle.width,
          h: tapeStyle.height,
          tr: tapeStyle.transform,
          op: tapeStyle.opacity,
        },
        pin: {
          bg: pinStyle.backgroundImage,
          w: pinStyle.width,
          h: pinStyle.height,
          radius: pinStyle.borderRadius,
        },
        note: {
          bg: memoStyle.backgroundImage,
          ink: memoText.color,
          font: memoText.fontFamily,
          size: memoText.fontSize,
          tr: memoText.transform,
          clip: memoStyle.clipPath,
        },
        wear,
        environment: {
          body: bodyStyle.backgroundImage,
          lamp: lampStyle.backgroundImage,
          vignette: vignetteStyle.backgroundImage,
          surface: boardStyle.backgroundImage,
          frame: boardStyle.borderImageSource,
        },
        knots: document.querySelectorAll("#threads .knot").length,
        collageKnots: document.querySelectorAll("#collage-threads .knot").length,
        verticalTimeline: timeline ? getComputedStyle(timeline).display : "none",
      };
    });
    layoutSignatures.add(JSON.stringify([view.items, view.cols, view.verticalTimeline]));
    cardSignatures.add(JSON.stringify(view.cards));
    threadSignatures.add(JSON.stringify(view.threads));
    collageThreadSignatures.add(JSON.stringify(view.collageThreads));
    tapeSignatures.add(JSON.stringify(view.tape));
    pinSignatures.add(JSON.stringify(view.pin));
    noteSignatures.add(JSON.stringify(view.note));
    wearSignatures.add(view.wear.join(","));
    bodySignatures.add(view.environment.body);
    lampSignatures.add(view.environment.lamp);
    vignetteSignatures.add(view.environment.vignette);
    surfaceSignatures.add(view.environment.surface);
    frameSignatures.add(view.environment.frame);
    expect(view.threads.length, `level ${level.id} thread links`).toBeGreaterThanOrEqual(level.clues.length);
    expect(view.knots, `level ${level.id} evidence thread crossing`).toBeGreaterThan(0);
    expect(view.collageKnots, `level ${level.id} collage thread crossing`).toBeGreaterThan(0);
    const used = new Set(view.threads.flatMap((link) => (link.ends || "").split("-")));
    expect([...used].sort(), `level ${level.id} thread nodes`).toEqual(level.clues.map((c) => c.id).sort());
    expect(view.chip?.length, `level ${level.id} layout chip`).toBeGreaterThan(0);
    await context.close();
  }
  expect(layoutSignatures.size, "十关拼贴与物证网格布局应各不相同").toBe(levels.length);
  expect(cardSignatures.size, "十关信息卡组合应各不相同").toBe(levels.length);
  expect(threadSignatures.size, "十关证据红线连接应各不相同").toBe(levels.length);
  expect(collageThreadSignatures.size, "十关拼贴红线连接应各不相同").toBe(levels.length);
  expect(tapeSignatures.size, "十关胶带材质应各不相同").toBe(levels.length);
  expect(pinSignatures.size, "十关图钉材质应各不相同").toBe(levels.length);
  expect(noteSignatures.size, "十关便签字迹应各不相同").toBe(levels.length);
  expect(wearSignatures.size, "十关纸张磨损应各不相同").toBe(levels.length);
  expect(bodySignatures.size, "十关桌面纹理应各不相同").toBe(levels.length);
  expect(lampSignatures.size, "十关环境光应各不相同").toBe(levels.length);
  expect(vignetteSignatures.size, "十关暗角/环境色应各不相同").toBe(levels.length);
  expect(surfaceSignatures.size, "十关墙面材质应各不相同").toBe(levels.length);
  expect(frameSignatures.size, "十关板框材质应各不相同").toBe(levels.length);
});


test("十关的开场旁白、过场提示音与结案反馈各具个性", () => {
  const labels = new Set<string>();
  const leads = new Set<string>();
  const verdicts = new Set<string>();
  const cues = new Set<string>();
  for (const level of levels) {
    const content = contentFor(level.id);
    expect(content.narrationLabel?.trim(), `L${level.id} narration label`).toBeTruthy();
    expect(content.narrationTone?.trim(), `L${level.id} narration tone`).toBeTruthy();
    expect(content.verdictLabel?.trim(), `L${level.id} verdict label`).toBeTruthy();
    expect(content.verdict?.trim(), `L${level.id} verdict`).toBeTruthy();
    labels.add(content.narrationLabel!);
    leads.add(content.lead);
    verdicts.add(content.verdict!);
    cues.add(`${cueSignature(level.id, "enter")}|${cueSignature(level.id, "close")}`);
  }
  expect(labels.size, "十关旁白标签应各不相同").toBe(levels.length);
  expect(leads.size, "十关开场旁白应各不相同").toBe(levels.length);
  expect(verdicts.size, "十关结案反馈应各不相同").toBe(levels.length);
  expect(cues.size, "十关过场/结案提示音应各不相同").toBe(levels.length);
});

test("映射表与第 10 关引用卡在页面上可核对", async ({ page }) => {
  const mappingLevel = 4;
  const pack = packFor(mappingLevel)!;
  expect(pack.mapping).not.toBeNull();
  const seed = (levelId: number, done: number) => ({
    version: 1,
    contentVersion: CONTENT_VERSION,
    screen: "playing",
    levelId,
    run: freshRun(levelId),
    runs: {},
    firstCompletion: null,
    completions: Object.fromEntries(
      Array.from({ length: done }, (_, i) => [String(i + 1), { attempts: 1, hintLevel: 0 }]),
    ),
    restorations: {},
    settings: { largeText: false, reduceMotion: false, sound: false },
  });

  await page.addInitScript((save) => {
    localStorage.setItem("seventh-code:prototype:v1", JSON.stringify(save));
  }, seed(mappingLevel, 3));
  await page.goto("/");
  await expect(page.locator(".mapping-rows span")).toHaveCount(pack.mapping!.rows.length);
  for (const [from, to] of pack.mapping!.rows) {
    await expect(page.locator(".mapping-rows")).toContainText(from);
    await expect(page.locator(".mapping-rows")).toContainText(to);
  }

  const level10 = levels[9];
  const refs = level10.clues.filter((c) => (c as { ref?: number }).ref);
  expect(refs).toHaveLength(2);
  const page2 = await page.context().newPage();
  await page2.addInitScript((save) => {
    localStorage.setItem("seventh-code:prototype:v1", JSON.stringify(save));
  }, seed(10, 9));
  await page2.goto("/");
  await expect(page2.locator(".ref-chip")).toHaveCount(2);
  for (const ref of refs) {
    const source = levels[(ref as { ref: number }).ref - 1];
    expect(ref.text).toBe(source.original.text);
    await expect(page2.locator(".ref-chip").filter({ hasText: `第 ${(ref as { ref: number }).ref} 关` })).toHaveCount(1);
    await expect(page2.locator(".evidence-card", { hasText: ref.text })).toHaveCount(1);
  }
  await page2.close();
});

test("十关归档后可以提交核验报告并生成无剧透分享卡", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const level10 = levels[9];
  const f10 = finaleFor(10)!;
  if (f10.type !== "chain") throw new Error("10 should be chain");
  const run = freshRun(10);
  run.code = level10.answer;
  run.falseId = level10.false_clue;
  run.restored = `8:${f10.correct["8"]}|9:${f10.correct["9"]}`;
  run.completed = true;
  const seed = {
    version: 1,
    contentVersion: CONTENT_VERSION,
    screen: "result",
    levelId: 10,
    run,
    runs: { "10": run },
    firstCompletion: { attempts: 1, hintLevel: 0 },
    completions: Object.fromEntries(
      Array.from({ length: 10 }, (_, i) => [String(i + 1), { attempts: 1, hintLevel: 0 }]),
    ),
    restorations: { "8": contentFor(8).originalText, "9": contentFor(9).originalText },
    settings: { largeText: false, reduceMotion: false, sound: false },
  };
  await page.addInitScript((save) => {
    if (!localStorage.getItem("seventh-code:prototype:v1"))
      localStorage.setItem("seventh-code:prototype:v1", JSON.stringify(save));
  }, seed);
  await page.goto("/");
  await page.getByRole("button", { name: /提交核验报告/ }).click();
  await expect(page.getByRole("heading", { name: /十份档案，全部归位/ })).toBeVisible();
  await expect(page.locator(".ending-list li")).toHaveCount(10);
  await expect(page.locator(".ending-report")).toContainText("许闻");
  await expect(page.locator(".ending-report")).toContainText(contentFor(8).originalText);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1),
  ).toBe(true);
  await page.setViewportSize({ width: 320, height: 640 });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
  ).toBe(true);
  await page.getByRole("button", { name: /生成无剧透分享图/ }).click();
  const image = page.locator(".share-preview img");
  await expect(image).toHaveCount(1);
  await expect(image).toHaveAttribute("alt", /不含密码/);
  await expect(page.locator(".share-preview")).not.toContainText(level10.answer);
  await page.getByRole("button", { name: "关闭" }).click();
  await page.reload();
  await expect(page.getByRole("heading", { name: /十份档案，全部归位/ })).toBeVisible();
});

test("分享卡只给图和下载，不调用系统相册写入接口", async ({ page }) => {
  const level10 = levels[9];
  const f10 = finaleFor(10)!;
  if (f10.type !== "chain") throw new Error("10 should be chain");
  const run = freshRun(10);
  run.code = level10.answer;
  run.falseId = level10.false_clue;
  run.restored = `8:${f10.correct["8"]}|9:${f10.correct["9"]}`;
  run.completed = true;
  const seed = {
    version: 1,
    contentVersion: CONTENT_VERSION,
    screen: "result",
    levelId: 10,
    run,
    runs: { "10": run },
    firstCompletion: { attempts: 1, hintLevel: 0 },
    completions: Object.fromEntries(
      Array.from({ length: 10 }, (_, i) => [String(i + 1), { attempts: 1, hintLevel: 0 }]),
    ),
    restorations: { "8": contentFor(8).originalText, "9": contentFor(9).originalText },
    settings: { largeText: false, reduceMotion: false, sound: false },
  };
  await page.addInitScript((save) => {
    localStorage.setItem("seventh-code:prototype:v1", JSON.stringify(save));
  }, seed);
  // 模拟容器注入：只要代码碰了相册接口就会被记录下来。
  await page.addInitScript(() => {
    const w = window as unknown as { __albumCalls: string[]; xhs: unknown };
    w.__albumCalls = [];
    w.xhs = {
      miniTool: {
        writeTempFile: () => Promise.resolve({ filePath: "file:///share/card.png" }),
        saveImageToPhotosAlbum: () => {
          w.__albumCalls.push("saveImageToPhotosAlbum");
          return Promise.resolve({ errMsg: "saveImageToPhotosAlbum:ok" });
        },
      },
    };
  });
  await page.goto("/");
  await page.getByRole("button", { name: /提交核验报告/ }).click();
  await page.getByRole("button", { name: /生成无剧透分享图/ }).click();
  await expect(page.locator(".share-preview img")).toHaveCount(1);
  await expect(page.getByRole("button", { name: /保存到相册/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "下载图片" })).toBeVisible();
  await expect(page.getByRole("dialog")).toContainText("长按图片保存");
  await page.getByRole("button", { name: "关闭" }).click();
  expect(
    await page.evaluate(() => (window as unknown as { __albumCalls: string[] }).__albumCalls),
  ).toEqual([]);
});

test("灰度与静音下仍可完成核验", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "领取第一份档案" }).click();
  await page.evaluate(() => {
    document.documentElement.style.filter = "grayscale(1)";
  });
  const level = levels[0];
  await page.getByRole("textbox", { name: "两位密码" }).fill(level.answer);
  await page
    .getByRole("radio", { name: `选择假记录 ${level.false_clue}`, exact: true })
    .check();
  await page.getByRole("button", { name: "提交核验" }).click();
  await expect(page.getByRole("heading", { name: "第一份档案，核验完成。" })).toBeVisible({ timeout: 5000 });
});

function completedRun(id: number) {
  const lv = levels[id - 1];
  const run = freshRun(id);
  run.code = lv.answer;
  run.falseId = lv.false_clue;
  run.completed = true;
  const finale = finaleFor(id);
  if (finale) {
    const encodings = finaleEncodings();
    run.restored = encodings[String(id)];
  }
  return run;
}

test("拆封下一份已归档的档案时回到结果页，不卡在输入页", async ({ page }) => {
  const seed = {
    version: 1,
    contentVersion: CONTENT_VERSION,
    screen: "result",
    levelId: 1,
    run: completedRun(1),
    runs: { "1": completedRun(1), "2": completedRun(2) },
    firstCompletion: { attempts: 1, hintLevel: 0 },
    completions: {
      "1": { attempts: 1, hintLevel: 0 },
      "2": { attempts: 1, hintLevel: 0 },
    },
    restorations: {},
    settings: { largeText: false, reduceMotion: false, sound: false },
  };
  await page.addInitScript((save) => {
    localStorage.setItem("seventh-code:prototype:v1", JSON.stringify(save));
  }, seed);
  await page.goto("/");
  await page.getByRole("button", { name: /拆封下一份档案/ }).click();
  await expect(page.getByRole("heading", { name: "第二份档案，核验完成。" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "三位密码" })).toHaveCount(0);
});

test("已归档但有缺口的进度不会让侧栏越级解锁", async ({ page }) => {
  const seed = {
    version: 1,
    contentVersion: CONTENT_VERSION,
    screen: "directory",
    levelId: 1,
    run: freshRun(1),
    runs: {},
    firstCompletion: null,
    completions: {
      "1": { attempts: 1, hintLevel: 0 },
      "3": { attempts: 1, hintLevel: 0 },
    },
    restorations: {},
    settings: { largeText: false, reduceMotion: false, sound: false },
  };
  await page.addInitScript((save) => {
    localStorage.setItem("seventh-code:prototype:v1", JSON.stringify(save));
  }, seed);
  await page.goto("/");
  await expect(page.locator(".archive-rail nav button")).toHaveCount(2);
  await expect(page.locator(".archive-rail nav .rail-item", { hasText: "实验账本" })).toHaveCount(1);
  await expect(page.getByRole("heading", { name: "封存档案" })).toBeVisible();
});

test("缺少第 8、9 关复原记录时，第 10 关不能靠兜底答案归档", async ({ page }) => {
  const level10 = levels[9];
  const f10 = finaleFor(10)!;
  if (f10.type !== "chain") throw new Error("10 should be chain");
  const seed = {
    version: 1,
    contentVersion: CONTENT_VERSION,
    screen: "playing",
    levelId: 10,
    run: freshRun(10),
    runs: {},
    firstCompletion: null,
    completions: Object.fromEntries(
      Array.from({ length: 7 }, (_, i) => [String(i + 1), { attempts: 1, hintLevel: 0 }]),
    ),
    restorations: {},
    settings: { largeText: false, reduceMotion: false, sound: false },
  };
  await page.addInitScript((save) => {
    localStorage.setItem("seventh-code:prototype:v1", JSON.stringify(save));
  }, seed);
  await page.goto("/");
  await expect(page.locator(".chain-warning")).toBeVisible();
  await page.getByRole("textbox", { name: "四位密码" }).fill(level10.answer);
  await page
    .getByRole("radio", { name: `选择假记录 ${level10.false_clue}`, exact: true })
    .check();
  for (const slot of f10.slots) {
    await page.getByRole("combobox", { name: slot.label }).selectOption(f10.correct[slot.id]);
  }
  await page.getByRole("button", { name: "提交核验" }).click();
  await expect(page.getByRole("status")).toContainText("先完成第 8、9 关");
  await expect(page.getByRole("heading", { name: "第十份档案，核验完成。" })).toHaveCount(0);
  await expect(page.locator("[data-attempts]")).toHaveText("0");
});

test("第 10 关开场说明引用前两关原文，页面也标出引用来源", async ({ page }) => {
  const seed = {
    version: 1,
    contentVersion: CONTENT_VERSION,
    screen: "playing",
    levelId: 10,
    run: freshRun(10),
    runs: {},
    firstCompletion: null,
    completions: Object.fromEntries(
      Array.from({ length: 9 }, (_, i) => [String(i + 1), { attempts: 1, hintLevel: 0 }]),
    ),
    restorations: {
      "8": contentFor(8).originalText,
      "9": contentFor(9).originalText,
    },
    settings: { largeText: false, reduceMotion: false, sound: false },
  };
  await page.addInitScript((save) => {
    localStorage.setItem("seventh-code:prototype:v1", JSON.stringify(save));
  }, seed);
  await page.goto("/");
  await expect(page.locator(".story-lead")).toContainText("第 8、9 关");
  await expect(page.locator(".ref-chip")).toHaveCount(2);
});

test("三种界面短音时长符合规范：轻点 ≤80ms、失败 ≤150ms、开档 300—500ms", () => {
  expect(typeof playUiCue).toBe("function");
  // 与 docs/04 一致：60ms / 130ms / 430ms，改用例时必须同步改规范
  expect(uiCueMs("tap")).toBe(60);
  expect(uiCueMs("fail")).toBe(130);
  expect(uiCueMs("open")).toBe(430);
});

test("重置全部进度回到初始状态，重玩只清本轮并保留首次记录", async ({ page }) => {
  const run = completedRun(1);
  const seed = {
    version: 1,
    contentVersion: CONTENT_VERSION,
    screen: "result",
    levelId: 1,
    run,
    runs: { "1": run },
    firstCompletion: { attempts: 2, hintLevel: 1 },
    completions: { "1": { attempts: 2, hintLevel: 1 } },
    restorations: {},
    settings: { largeText: true, reduceMotion: true, sound: false },
  };
  await page.addInitScript((save) => {
    localStorage.setItem("seventh-code:prototype:v1", JSON.stringify(save));
  }, seed);
  await page.goto("/");

  // 先写入各种草稿，确认重玩会把它们都清掉
  await page.evaluate(() => {
    const key = "seventh-code:prototype:v1";
    const save = JSON.parse(localStorage.getItem(key)!);
    save.run.notes = "重玩前的笔记";
    save.run.falseId = "A";
    save.run.marks.B = "存疑";
    save.run.candidates = [[1], [2]];
    localStorage.setItem(key, JSON.stringify(save));
  });
  await page.reload();

  // 重玩：清空本轮草稿与提示，但首次完成记录保留
  await page.getByRole("button", { name: "重新核验本关" }).click();
  await page.getByRole("button", { name: "开始重玩" }).click();
  await expect(page.getByRole("textbox", { name: "两位密码" })).toHaveValue("");
  const afterReplay = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("seventh-code:prototype:v1")!),
  );
  expect(afterReplay.completions["1"]).toEqual({ attempts: 2, hintLevel: 1 });
  expect(afterReplay.firstCompletion).toEqual({ attempts: 2, hintLevel: 1 });
  expect(afterReplay.run.hintLevel).toBe(0);
  expect(afterReplay.run.code).toBe("");
  expect(afterReplay.run.falseId).toBe("");
  expect(afterReplay.run.notes).toBe("");
  expect(afterReplay.run.candidates).toEqual([[], []]);
  expect(afterReplay.run.marks).toEqual(
    Object.fromEntries(levels[0].clues.map((c) => [c.id, "未判断"])),
  );

  // 重置：回到初始存档，目录重新锁定九关
  await page.getByRole("button", { name: "设置" }).click();
  await page.getByRole("button", { name: "重置本机试玩进度" }).click();
  await expect(page.getByRole("dialog")).toContainText("重置全部进度？");
  await page.getByRole("button", { name: "确认重置" }).click();
  await expect(page.getByRole("button", { name: "领取第一份档案" })).toBeVisible();
  const afterReset = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("seventh-code:prototype:v1")!),
  );
  expect(afterReset.completions).toEqual({});
  expect(afterReset.levelId).toBe(1);
  expect(afterReset.settings).toEqual({ largeText: false, reduceMotion: false, sound: false });
  await page.getByRole("button", { name: "查看档案目录" }).click();
  await expect(page.locator(".directory-item.locked")).toHaveCount(9);
});

test("终局控件的可点区域同样不小于 44×44", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const seed = {
    version: 1,
    contentVersion: CONTENT_VERSION,
    screen: "playing",
    levelId: 8,
    run: freshRun(8),
    runs: {},
    firstCompletion: null,
    completions: Object.fromEntries(
      Array.from({ length: 7 }, (_, i) => [String(i + 1), { attempts: 1, hintLevel: 0 }]),
    ),
    restorations: {},
    settings: { largeText: false, reduceMotion: false, sound: false },
  };
  await page.addInitScript((save) => {
    localStorage.setItem("seventh-code:prototype:v1", JSON.stringify(save));
  }, seed);
  await page.goto("/");
  for (const selector of [".restore-choice span", ".evidence-card details summary"]) {
    const boxes = await page.locator(selector).evaluateAll((nodes) =>
      nodes
        .filter((node) => {
          const rect = node.getBoundingClientRect();
          return rect.width > 0 && rect.height > 0;
        })
        .map((node) => {
          const rect = node.getBoundingClientRect();
          return { w: Math.round(rect.width), h: Math.round(rect.height) };
        }),
    );
    expect(boxes.length, `${selector} 未匹配`).toBeGreaterThan(0);
    for (const box of boxes) {
      expect(Math.min(box.w, box.h), `${selector} ${box.w}x${box.h}`).toBeGreaterThanOrEqual(44);
    }
  }
  await expect(page.locator(".restore-slot select")).toHaveCount(0);
  await expect(
    page.locator(".restore-grid").first().evaluate((node) => getComputedStyle(node).display),
  ).resolves.toBeTruthy();
});

test("第 9、10 关的补录输入与归档下拉也不小于 44px", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const base = {
    version: 1,
    contentVersion: CONTENT_VERSION,
    screen: "playing",
    runs: {},
    firstCompletion: null,
    completions: Object.fromEntries(
      Array.from({ length: 9 }, (_, i) => [String(i + 1), { attempts: 1, hintLevel: 0 }]),
    ),
    restorations: {
      "8": contentFor(8).originalText,
      "9": contentFor(9).originalText,
    },
    settings: { largeText: false, reduceMotion: false, sound: false },
  };
  const measure = async (selector: string) => {
    const boxes = await page.locator(selector).evaluateAll((nodes) =>
      nodes
        .filter((node) => {
          const rect = node.getBoundingClientRect();
          return rect.width > 0 && rect.height > 0;
        })
        .map((node) => {
          const rect = node.getBoundingClientRect();
          return {
            w: Math.round(rect.width),
            h: Math.round(rect.height),
            left: Math.round(rect.left),
            right: Math.round(rect.right),
          };
        }),
    );
    expect(boxes.length, `${selector} 未匹配`).toBeGreaterThan(0);
    for (const box of boxes) {
      expect(Math.min(box.w, box.h), `${selector} ${box.w}x${box.h}`).toBeGreaterThanOrEqual(44);
      expect(box.left).toBeGreaterThanOrEqual(0);
      expect(box.right).toBeLessThanOrEqual(390);
    }
  };

  for (const levelId of [9, 10]) {
    await page.addInitScript((save) => {
      localStorage.setItem("seventh-code:prototype:v1", JSON.stringify(save));
    }, { ...base, levelId, run: freshRun(levelId) });
    await page.goto("/");
    if (levelId === 9) await measure("#restore-number");
    else await measure('.restore-slot select');
  }
});
