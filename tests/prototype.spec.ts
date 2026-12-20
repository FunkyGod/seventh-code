import { test, expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { SAVE_KEY, contentFor, freshRun, incorrectMessage, level, levels } from "../src/game";

/** 第 1 关的正确答案与一个「不是假卡」的卡号，避免测试写死某版题面。 */
const ANSWER = level.answer;
const FALSE_ID = level.false_clue;
const OTHER_ID = level.clues.map((c) => c.id).find((id) => id !== FALSE_ID)!;
const H3_PREFIX = `密码是 ${ANSWER}，假记录是 ${FALSE_ID}。`;
/** 本关原件的正确转录，随题面数据变化，不写死在测试里。 */
const ORIGINAL = contentFor(1).originalText;

async function start(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "领取第一份档案" }).click();
  await expect(
    page.getByRole("heading", { name: "入职测试", exact: true }),
  ).toBeVisible();
}
test("浏览器返回先关闭笔记，再回到目录，草稿保留", async ({ page }) => {
  await start(page);
  await choose(page, "12", "D");
  await page.getByRole("button", { name: "打开推理笔记" }).click();
  await expect(page.locator("html")).toHaveClass(/dialog-open/);
  expect(
    await page.evaluate(() => getComputedStyle(document.body).overflow),
  ).toBe("hidden");
  await page.goBack();
  await expect(page.locator("html")).not.toHaveClass(/dialog-open/);
  expect(
    await page.evaluate(() => getComputedStyle(document.body).overflow),
  ).not.toBe("hidden");
  await expect(page.getByRole("dialog")).not.toBeVisible();
  await expect(
    page.getByRole("heading", { name: "入职测试", exact: true }),
  ).toBeVisible();
  await page.goBack();
  await expect(
    page.getByRole("heading", { name: "封存档案", exact: true }),
  ).toBeVisible();
  await page.locator(".directory-item.available").click();
  await expect(page.getByRole("textbox", { name: "两位密码" })).toHaveValue(
    "12",
  );
  await expect(page.getByRole("radio", { name: "选择假记录 D" })).toBeChecked();
});

async function choose(page: Page, code: string, id: string) {
  await page.getByRole("textbox", { name: "两位密码" }).fill(code);
  await page
    .getByRole("radio", { name: `选择假记录 ${id}`, exact: true })
    .check();
}

test("目录仅开放第1关，正确双提交后解档、恢复、回看和重玩", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await page.getByRole("button", { name: "查看档案目录" }).click();
  await expect(page.locator(".directory-item")).toHaveCount(10);
  await expect(page.locator(".directory-item.locked")).toHaveCount(9);
  await page.getByRole("button", { name: /01.*入职测试/ }).click();
  await choose(page, ANSWER, FALSE_ID);
  await page.getByRole("button", { name: "提交核验" }).dblclick();
  await expect(
    page.getByRole("heading", { name: "第一份档案，核验完成。" }),
  ).toBeVisible();
  await expect(
    page.getByText(ORIGINAL, { exact: true }),
  ).not.toBeVisible();
  await page.getByRole("button", { name: "解封核验详情" }).click();
  await expect(page.getByText(ORIGINAL, { exact: true })).toBeVisible();
  await expect(page.getByText(/首次归档：有效提交 1 次/)).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "第一份档案，核验完成。" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "返回档案目录" }).click();
  await expect(page.locator(".directory-item.available")).toContainText(
    "已归档",
  );
  await page.locator(".directory-item.available").click();
  await page.getByRole("button", { name: "重新核验本关" }).click();
  await page.getByRole("button", { name: "开始重玩", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "两位密码" })).toHaveValue("");
  const saved = await page.evaluate(
    (k) => JSON.parse(localStorage.getItem(k)!),
    SAVE_KEY,
  );
  expect(saved.firstCompletion).toEqual({ attempts: 1, hintLevel: 0 });
  expect(saved.run.attempts).toBe(0);
  expect(errors).toEqual([]);
});

test("格式错误不计数，密码与假记录必须同时正确且不泄露半答案", async ({
  page,
}) => {
  await start(page);
  await page.getByRole("button", { name: "提交核验" }).click();
  await expect(page.getByRole("status")).toContainText("请输入完整的两位密码");
  await choose(page, "11", "B");
  await page.getByRole("button", { name: "提交核验" }).click();
  await expect(page.getByRole("status")).toContainText("两位数字不能重复");
  await expect(page.locator("[data-attempts]")).toHaveText("0");
  await choose(page, ANSWER, OTHER_ID);
  await page.getByRole("button", { name: "提交核验" }).click();
  await expect(page.getByRole("status")).toHaveText(incorrectMessage);
  await expect(page.locator("[data-attempts]")).toHaveText("1");
  await expect(page.getByRole("textbox", { name: "两位密码" })).toHaveValue(ANSWER);
  await expect(page.getByRole("button", { name: "提交核验" })).toBeEnabled();
  await choose(page, "12", "B");
  await page.getByRole("button", { name: "提交核验" }).click();
  await expect(page.getByRole("status")).toHaveText(incorrectMessage);
  await expect(page.locator("[data-attempts]")).toHaveText("2");
});

test("未选假卡、越界、非法粘贴、超长、自定义键盘和物理键盘", async ({
  page,
}) => {
  await start(page);
  const input = page.getByRole("textbox", { name: "两位密码" });
  await input.fill("14");
  await expect(input).toHaveValue("");
  await expect(page.getByRole("status")).toContainText("其他字符未写入");
  await input.fill("abc");
  await expect(input).toHaveValue("");
  await input.fill("123");
  await expect(input).toHaveValue("12");
  await expect(page.getByRole("status")).toContainText("多余数字未写入");
  await input.press("Enter");
  await expect(page.getByRole("status")).toContainText("请选择一张假记录");
  await page.getByRole("button", { name: "⌫ 退格" }).click();
  await page.getByRole("button", { name: `输入 ${ANSWER.slice(-1)}`, exact: true }).click();
  await expect(input).toHaveValue(ANSWER);
  await page.getByRole("radio", { name: `选择假记录 ${FALSE_ID}` }).check();
  await input.press("Enter");
  await expect(
    page.getByRole("heading", { name: "第一份档案，核验完成。" }),
  ).toBeVisible();
});

test("笔记、候选、多卡存疑与正式假卡选择独立，刷新恢复且文字安全转义", async ({
  page,
}) => {
  await start(page);
  for (const id of ["A", "C"]) {
    await page.getByRole("button", { name: `记录 ${id} 标记：未判断` }).click();
    await page.getByRole("button", { name: `记录 ${id} 标记：暂信` }).click();
  }
  await choose(page, "12", "D");
  await page.getByRole("button", { name: "打开推理笔记" }).click();
  await page
    .getByRole("button", { name: "第 1 位候选 1", exact: true })
    .click();
  await page
    .getByRole("button", { name: "第 1 位候选 3", exact: true })
    .click();
  await page
    .getByRole("textbox", { name: "自由笔记" })
    .fill("<img src=x onerror=alert(1)> 如果 B 真？");
  await page.getByRole("button", { name: "关闭", exact: true }).click();
  await expect(
    page.getByText("✓ 进度已保存到本机", { exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(page.getByRole("textbox", { name: "两位密码" })).toHaveValue(
    "12",
  );
  await expect(page.getByRole("radio", { name: "选择假记录 D" })).toBeChecked();
  await expect(page.locator(".suspect")).toHaveCount(2);
  await page.getByRole("button", { name: "打开推理笔记" }).click();
  await expect(
    page.getByRole("button", { name: "第 1 位候选 1", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.getByRole("button", { name: "第 1 位候选 3", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("textbox", { name: "自由笔记" })).toHaveValue(
    "<img src=x onerror=alert(1)> 如果 B 真？",
  );
  await page.getByRole("button", { name: "清空全部笔记" }).click();
  await page.getByRole("button", { name: "取消", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "自由笔记" })).not.toHaveValue(
    "",
  );
  await page.getByRole("button", { name: "清空全部笔记" }).click();
  await page.getByRole("button", { name: "确认清空", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "自由笔记" })).toHaveValue("");
  await page.keyboard.press("Escape");
  await expect(page.locator(".suspect")).toHaveCount(0);
  await expect(page.getByRole("textbox", { name: "两位密码" })).toHaveValue(
    "12",
  );
  await expect(page.getByRole("radio", { name: "选择假记录 D" })).toBeChecked();
});

test("三级提示顺序、答案确认、手动填入、提示不自动解锁", async ({ page }) => {
  await start(page);
  await page.getByRole("button", { name: "需要一点提示？" }).click();
  await expect(
    page.getByText(H3_PREFIX, { exact: false }),
  ).not.toBeVisible();
  await page
    .getByRole("button", { name: "查看 H1 · 观察方向", exact: true })
    .click();
  await page
    .getByRole("button", { name: "查看 H2 · 关键步骤", exact: true })
    .click();
  await page
    .getByRole("button", { name: "查看 H3 · 将揭示答案", exact: true })
    .click();
  await page.getByRole("button", { name: "取消", exact: true }).click();
  await expect(page.locator(".hint")).toHaveCount(2);
  await page
    .getByRole("button", { name: "查看 H3 · 将揭示答案", exact: true })
    .click();
  await page.getByRole("button", { name: "查看完整答案", exact: true }).click();
  await expect(page.locator(".hint")).toHaveCount(3);
  await page.getByRole("button", { name: "填入答案", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "两位密码" })).toHaveValue(ANSWER);
  await expect(
    page.getByRole("heading", { name: "入职测试", exact: true }),
  ).toBeVisible();
  await expect(page.locator("[data-attempts]")).toHaveText("0");
  await page.getByRole("button", { name: "提交核验" }).click();
  await expect(
    page.getByText(/首次归档：有效提交 1 次 · 已查看解析/),
  ).toBeVisible();
});

test("大字号、减弱动态、静音设置恢复，重置需要确认", async ({ page }) => {
  await start(page);
  await page.getByRole("button", { name: "设置", exact: true }).click();
  await page.getByRole("checkbox", { name: "大字号" }).check();
  await page.getByRole("checkbox", { name: "减弱动态" }).check();
  await expect(
    page.getByRole("checkbox", { name: "操作声音" }),
  ).not.toBeChecked();
  await page.getByRole("button", { name: "关闭", exact: true }).click();
  await page.reload();
  await expect(page.locator("html")).toHaveClass(/large-text/);
  await expect(page.locator("html")).toHaveClass(/reduce-motion/);
  await page.getByRole("button", { name: "设置", exact: true }).click();
  await page.getByRole("button", { name: "重置本机试玩进度" }).click();
  await page.getByRole("button", { name: "取消", exact: true }).click();
  await expect(page.getByRole("checkbox", { name: "大字号" })).toBeChecked();
  await page.getByRole("button", { name: "重置本机试玩进度" }).click();
  await page.getByRole("button", { name: "确认重置", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "领取第一份档案" }),
  ).toBeVisible();
  await expect(page.locator("html")).not.toHaveClass(/large-text/);
});

for (const problem of ["corrupt", "future", "denied"] as const) {
  test(`存档异常 ${problem} 保留原始数据，不虚报保存成功`, async ({ page }) => {
    await page.addInitScript(
      ({ key, problem }) => {
        if (problem === "denied")
          Storage.prototype.setItem = () => {
            throw new DOMException("Blocked", "SecurityError");
          };
        else
          localStorage.setItem(
            key,
            problem === "corrupt"
              ? "{invalid"
              : JSON.stringify({ version: 99 }),
          );
      },
      { key: SAVE_KEY, problem },
    );
    await start(page);
    await page.getByRole("button", { name: "输入 1", exact: true }).click();
    if (problem === "denied") {
      await expect(page.getByRole("alert")).toContainText("本次进度尚未保存");
      await expect(
        page.getByRole("button", { name: "重试保存" }),
      ).toBeVisible();
    } else {
      await expect(page.getByRole("alert")).toContainText("不会覆盖原有数据");
      expect(
        await page.evaluate((k) => localStorage.getItem(k), SAVE_KEY),
      ).toBe(
        problem === "corrupt" ? "{invalid" : JSON.stringify({ version: 99 }),
      );
    }
    await expect(
      page.getByText("✓ 进度已保存到本机", { exact: true }),
    ).not.toBeVisible();
  });
}

test("存储故障解除后可以重试并恢复实际草稿", async ({ page }) => {
  await page.addInitScript(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (!(window as unknown as { allowSave: boolean }).allowSave)
        throw new DOMException("Full", "QuotaExceededError");
      original.call(this, key, value);
    };
  });
  await start(page);
  await page.getByRole("button", { name: "输入 1", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("尚未保存");
  await page.evaluate(() => {
    (window as unknown as { allowSave: boolean }).allowSave = true;
  });
  await page.getByRole("button", { name: "重试保存" }).click();
  await expect(page.getByRole("alert")).not.toBeVisible();
  expect(
    JSON.parse((await page.evaluate((k) => localStorage.getItem(k), SAVE_KEY))!)
      .run.code,
  ).toBe("1");
});

test("小屏及125%字号无横向溢出，控件和所有记录可达", async ({ page }) => {
  await start(page);
  for (const width of [320, 390, 430, 768]) {
    await page.setViewportSize({ width, height: 860 });
    await page.getByRole("button", { name: "设置", exact: true }).click();
    await page.getByRole("checkbox", { name: "大字号" }).check();
    await page.getByRole("button", { name: "关闭", exact: true }).click();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBeTruthy();
    await expect(
      page.getByText(level.clues[2].text, { exact: true }).first(),
    ).toBeVisible();
    await page.getByRole("button", { name: "打开推理笔记" }).click();
    expect(
      await page
        .locator("dialog")
        .evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBeTruthy();
    await page.keyboard.press("Escape");
  }
  await page.setViewportSize({ width: 320, height: 860 });
  await choose(page, ANSWER, FALSE_ID);
  await page.getByRole("button", { name: "提交核验" }).click();
  await expect(
    page.getByRole("heading", { name: "第一份档案，核验完成。" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
});

test("黑红主题及本地图像可用，证据图与题面一致，原件仅在通关后展示", async ({
  page,
}) => {
  await page.goto("/");
  const homeImages = page.locator(".hero-visual img");
  await expect(homeImages).toHaveCount(2);
  await expect
    .poll(() =>
      homeImages.evaluateAll((images) =>
        images.every(
          (image) =>
            (image as HTMLImageElement).complete &&
            (image as HTMLImageElement).naturalWidth > 0,
        ),
      ),
    )
    .toBeTruthy();
  await expect(page.locator(".original-image")).toHaveCount(0);
  expect(
    await page
      .locator("html")
      .evaluate((el) => getComputedStyle(el).backgroundColor),
  ).toBe("rgb(9, 11, 16)");
  await page.getByRole("button", { name: "领取第一份档案" }).click();
  await page.getByRole("button", { name: "放大入职测试证据图" }).click();
  await expect(page.getByRole("dialog")).toContainText(
    "图片不包含额外隐藏条件",
  );
  await expect
    .poll(() =>
      page
        .locator(".image-viewer img")
        .evaluate((el) => (el as HTMLImageElement).naturalWidth),
    )
    .toBeGreaterThan(0);
  const imageSource = readFileSync("src/assets/intake-evidence-01.svg", "utf8");
  for (const clue of level.clues) {
    await expect(page.getByRole("dialog")).toContainText(
      `${clue.id}：${clue.text}`,
    );
    expect(imageSource).toContain(`>${clue.text}</text>`);
  }
  await page.getByRole("button", { name: "原尺寸查看", exact: true }).click();
  await expect(page.locator(".image-viewer")).toHaveClass(/detail-size/);
  await expect(page.locator(".image-viewer img")).toHaveCSS("width", "1200px");
  await page.getByRole("button", { name: "适应窗口", exact: true }).click();
  await expect(page.locator(".image-viewer")).not.toHaveClass(/detail-size/);
  await page
    .locator(".image-viewer")
    .screenshot({ path: "artifacts/05-evidence-detail.png" });
  await page.keyboard.press("Escape");
  const ratios = await page.evaluate(() => {
    function luminance(color: string) {
      const values = color
        .match(/[\d.]+/g)!
        .slice(0, 3)
        .map(Number)
        .map((v) => {
          const s = v / 255;
          return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
        });
      return values[0] * 0.2126 + values[1] * 0.7152 + values[2] * 0.0722;
    }
    function ratio(foreground: string, background: string) {
      const a = luminance(foreground),
        b = luminance(background);
      return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    }
    const clue = document.querySelector(".clue-text")!,
      card = document.querySelector(".evidence-card")!,
      action = document.querySelector(".submit")!,
      helper = document.querySelector(".input-help")!,
      desk = document.querySelector(".verification-panel")!;
    return [
      ratio(
        getComputedStyle(clue).color,
        getComputedStyle(card).backgroundColor,
      ),
      ratio(
        getComputedStyle(action).color,
        getComputedStyle(action).backgroundColor,
      ),
      ratio(
        getComputedStyle(helper).color,
        getComputedStyle(desk).backgroundColor,
      ),
    ];
  });
  ratios.forEach((ratio) => expect(ratio).toBeGreaterThanOrEqual(4.5));
  await choose(page, ANSWER, FALSE_ID);
  await page.getByRole("button", { name: "提交核验" }).click();
  await expect(
    page.getByRole("heading", { name: "第一份档案，核验完成。" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "解封核验详情" }).click();
  await page.getByRole("button", { name: "放大入库清单原件" }).click();
  await expect(page.getByRole("dialog")).toContainText(
    "原件文字：B 卡第二位是 3",
  );
  await expect
    .poll(() =>
      page
        .locator(".image-viewer img")
        .evaluate((el) => (el as HTMLImageElement).naturalWidth),
    )
    .toBeGreaterThan(0);
  await page
    .locator(".image-viewer")
    .screenshot({ path: "artifacts/06-original-comparison.png" });
});

test("图片加载失败时，文字线索仍可独立完成核验", async ({ page }) => {
  await page.route("**/*", (route) =>
    route.request().resourceType() === "image"
      ? route.abort()
      : route.continue(),
  );
  await start(page);
  await expect(page.locator(".evidence-card")).toHaveCount(4);
  await choose(page, ANSWER, FALSE_ID);
  await page.getByRole("button", { name: "提交核验" }).click();
  await expect(
    page.getByRole("heading", { name: "第一份档案，核验完成。" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "解封核验详情" }).click();
  await expect(page.getByText(ORIGINAL, { exact: true })).toBeVisible();
});

test("核验结论默认封存，主动解封后才挂载答案，收起和刷新会再次隐藏", async ({
  page,
}) => {
  await start(page);
  await choose(page, ANSWER, FALSE_ID);
  await page.getByRole("button", { name: "提交核验" }).click();
  await expect(
    page.getByRole("heading", { name: "核验结论已封存" }),
  ).toBeVisible();
  for (const selector of [
    ".answer-pair",
    ".result-proof",
    ".original-image",
    ".correction",
  ])
    await expect(page.locator(selector)).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "放大入库清单原件" }),
  ).toHaveCount(0);
  const reveal = page.getByRole("button", { name: "解封核验详情" });
  await reveal.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator(".answer-pair")).toBeVisible();
  await expect(page.locator(".original-image")).toBeVisible();
  await page.getByRole("button", { name: "收起核验详情" }).click();
  await expect(page.locator(".answer-pair")).toHaveCount(0);
  await page.getByRole("button", { name: "解封核验详情" }).click();
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "核验结论已封存" }),
  ).toBeVisible();
  await expect(page.locator(".answer-pair")).toHaveCount(0);
  await page.setViewportSize({ width: 320, height: 860 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
  await page.getByRole("button", { name: "返回档案目录" }).click();
  await page.locator(".directory-item.available").click();
  await expect(
    page.getByRole("heading", { name: "核验结论已封存" }),
  ).toBeVisible();
});

test("输出实际桌面、手机与结果截图，无外部资源请求和页面错误", async ({
  page,
}) => {
  const errors: string[] = [];
  await page.emulateMedia({ reducedMotion: "reduce" });
  const external: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => {
    if (
      !r.url().startsWith("http://127.0.0.1:4173") &&
      !r.url().startsWith("data:")
    )
      external.push(r.url());
  });
  await page.goto("/");
  await page.screenshot({
    path: "artifacts/01-home-desktop.png",
    fullPage: true,
  });
  await page.getByRole("button", { name: "领取第一份档案" }).click();
  await page.screenshot({
    path: "artifacts/02-level-desktop.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: "artifacts/03-level-mobile.png",
    fullPage: true,
  });
  await choose(page, ANSWER, FALSE_ID);
  await page.getByRole("button", { name: "提交核验" }).click();
  await expect(
    page.getByRole("heading", { name: "第一份档案，核验完成。" }),
  ).toBeVisible();
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.screenshot({
    path: "artifacts/04-result-desktop.png",
    fullPage: true,
  });
  expect(errors).toEqual([]);
  expect(external).toEqual([]);
});

test("推理笔记按关卡位数生成候选，点击候选不崩溃", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await start(page);
  await page.getByRole("button", { name: "打开推理笔记" }).click();
  await expect(page.locator(".candidate-rows > div")).toHaveCount(level.length);
  await page.getByRole("button", { name: "第 1 位候选 1", exact: true }).click();
  await expect(page.getByRole("button", { name: "第 1 位候选 1", exact: true })).toHaveAttribute("aria-pressed", "true");
  expect(errors).toEqual([]);
});

test("快速连点提交不重复计数，也不跳关", async ({ page }) => {
  await start(page);
  await choose(page, ANSWER, OTHER_ID);
  await page.locator('[data-action="submit"]').evaluate((el) => {
    (el as HTMLButtonElement).click();
    (el as HTMLButtonElement).click();
    (el as HTMLButtonElement).click();
  });
  await expect(page.locator("[data-attempts]")).toHaveText("1");
  await page.waitForTimeout(600);
  await expect(page.locator("[data-attempts]")).toHaveText("1");
  await expect(page.getByRole("textbox", { name: "两位密码" })).toHaveValue(ANSWER);
  await expect(page.getByRole("heading", { name: "入职测试", exact: true })).toBeVisible();
});

test("查看解析后通关，首次完成记录保留提示级别且回看不会改写", async ({ page }) => {
  await start(page);
  await page.getByRole("button", { name: "需要一点提示？" }).click();
  await page.getByRole("button", { name: /查看 H1/ }).click();
  await page.getByRole("button", { name: /查看 H2/ }).click();
  await page.getByRole("button", { name: /查看 H3/ }).click();
  await page.getByRole("button", { name: "查看完整答案" }).click();
  await page.getByRole("button", { name: "关闭" }).click();
  await choose(page, ANSWER, FALSE_ID);
  await page.getByRole("button", { name: "提交核验" }).click();
  await expect(page.getByRole("heading", { name: "第一份档案，核验完成。" })).toBeVisible({ timeout: 5000 });
  await expect(page.locator(".result-footer")).toContainText("已查看解析");
  const before = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("seventh-code:prototype:v1")!).completions["1"],
  );
  expect(before.hintLevel).toBe(3);
  await page.reload();
  await expect(page.locator(".result-footer")).toContainText("已查看解析");
  const after = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("seventh-code:prototype:v1")!).completions["1"],
  );
  expect(after).toEqual(before);
});

test("新手教学展示四条规则与标记/假记录的区别，关闭后不再提示", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /怎么玩/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("怎么玩");
  await expect(dialog.locator(".tutorial-rules li")).toHaveCount(4);
  await expect(dialog.locator(".tutorial-rules")).toContainText("刚好有一条是假记录");
  await expect(dialog.locator(".tutorial-steps section")).toHaveCount(4);
  await expect(dialog.locator(".tutorial-demo")).toContainText("演示答案");
  await expect(dialog.locator(".tutorial-demo")).toContainText("2 位密码，只能用 1、2、3");
  await expect(dialog.locator(".tutorial-demo .demo-cards span")).toHaveCount(3);
  await expect(dialog.locator(".tutorial-steps h3")).toHaveCount(4);
  await page.getByRole("button", { name: "关闭" }).click();
  await expect(page.locator(".tutorial-hint")).toHaveCount(0);
  await page.reload();
  await page.getByRole("button", { name: "领取第一份档案" }).click();
  await expect(page.locator(".tutorial-hint")).toHaveCount(0);
});

test("第 1 关首次进入有教学入口，点开后再刷新消失", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "领取第一份档案" }).click();
  await expect(page.locator(".tutorial-hint")).toBeVisible();
  await page.locator(".tutorial-hint").click();
  await expect(page.getByRole("dialog")).toContainText("怎么玩");
  await page.getByRole("button", { name: "关闭" }).click();
  // 关闭后立即收起入口，不需要刷新
  await expect(page.locator(".tutorial-hint")).toHaveCount(0);
  // 关闭后焦点不能掉到 body：入口已被收起，应落到页面标题
  const focused = await page.evaluate(() => document.activeElement?.tagName);
  expect(focused).toBe("H1");
  await page.reload();
  await expect(page.locator(".tutorial-hint")).toHaveCount(0);
  const seen = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("seventh-code:prototype:v1")!).tutorialSeen,
  );
  expect(seen).toBe(true);
});

test("假记录徽标只出现在本次提交的那张卡上", async ({ page }) => {
  await start(page);
  await page.getByRole("button", { name: `记录 ${FALSE_ID} 标记：未判断` }).click();
  await expect(page.locator(".selection-badge:visible")).toHaveCount(0);
  await page.getByRole("radio", { name: `选择假记录 ${FALSE_ID}`, exact: true }).check();
  await expect(page.locator(".selection-badge:visible")).toHaveCount(1);
  await expect(page.locator(".selection-badge:visible")).toHaveText("本次提交");
  const card = page.locator(`.evidence-card[data-clue="${FALSE_ID}"]`);
  await expect(card.locator(".selection-badge")).toBeVisible();
});

test("版本不兼容的提示只出现一次且为中文", async ({ page }) => {
  await page.addInitScript(
    ({ key }) => localStorage.setItem(key, JSON.stringify({ version: 2, note: "keep" })),
    { key: SAVE_KEY },
  );
  await page.goto("/");
  const banner = page.getByRole("alert");
  await expect(banner).toContainText("此进度来自其他版本");
  const text = await banner.innerText();
  expect(text.match(/不会覆盖原有数据/g) ?? []).toHaveLength(1);
  expect(/[a-z]{4,}/i.test(text)).toBe(false);
  expect(
    await page.evaluate((k) => JSON.parse(localStorage.getItem(k)!).version, SAVE_KEY),
  ).toBe(2);
});

test("主要可点击控件在 390px 下不小于 44×44 且完整落在视口内", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await start(page);
  const measure = async (selectors: string[]) => {
    for (const selector of selectors) {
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
      expect(boxes.length, `${selector} 没有匹配到可见元素`).toBeGreaterThan(0);
      for (const box of boxes) {
        expect(Math.min(box.w, box.h), `${selector} ${box.w}x${box.h}`).toBeGreaterThanOrEqual(44);
        expect(box.left, `${selector} 左侧越界`).toBeGreaterThanOrEqual(0);
        expect(box.right, `${selector} 右侧越界 ${box.right}`).toBeLessThanOrEqual(390);
      }
    }
  };
  await measure([
    ".keypad .key",
    '[data-action="submit"]',
    ".mark-button",
    ".false-choice",
    '[data-action="notes"]',
    ".verify-fab",
  ]);
  // 样式若是被别处的 min-height 兜底，值本身也要对，避免改回 36px 仍“看起来合格”
  for (const selector of [".mark-button", ".keypad .backspace"]) {
    const minHeight = await page
      .locator(selector)
      .first()
      .evaluate((node) => getComputedStyle(node).minHeight);
    expect(minHeight, selector).toBe("44px");
  }
});

test("大字号让条件正文实际放大，而不是只加类名", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await start(page);
  const before = await page
    .locator(".clue-text")
    .first()
    .evaluate((node) => parseFloat(getComputedStyle(node).fontSize));
  await page.getByRole("button", { name: "设置", exact: true }).click();
  await page.getByRole("checkbox", { name: /大字号/ }).check();
  await page.getByRole("button", { name: "关闭" }).click();
  await expect(page.locator("html")).toHaveClass(/large-text/);
  const after = await page
    .locator(".clue-text")
    .first()
    .evaluate((node) => parseFloat(getComputedStyle(node).fontSize));
  expect(after / before).toBeGreaterThanOrEqual(1.2);
});

test("品牌入口与侧栏条目的可点高度不小于 44", async ({ page }) => {
  const measure = async (width: number, selectors: string[]) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/");
    for (const selector of selectors) {
      const boxes = await page
        .locator(selector)
        .evaluateAll((nodes) =>
          nodes
            .filter((node) => {
              const rect = node.getBoundingClientRect();
              return rect.width > 0 && rect.height > 0;
            })
            .map((node) => ({
              tag: node.tagName,
              h: Math.round(node.getBoundingClientRect().height),
            })),
        );
      expect(boxes.length, `${width}px 下 ${selector} 未匹配`).toBeGreaterThan(0);
      for (const box of boxes) {
        expect(box.h, `${selector} ${box.tag} 高度 ${box.h}`).toBeGreaterThanOrEqual(44);
      }
    }
  };
  await measure(390, [".brand"]);
  await measure(1440, [".brand", ".rail-brand", ".rail-item"]);
});

test("选中假记录后立刻出现虚线选中框，不需要刷新", async ({ page }) => {
  await start(page);
  const card = page.locator(`.evidence-card[data-clue="${FALSE_ID}"]`);
  const other = page.locator(`.evidence-card[data-clue="${OTHER_ID}"]`);
  await page
    .getByRole("radio", { name: `选择假记录 ${FALSE_ID}`, exact: true })
    .check();
  await expect(card).toHaveClass(/chosen/);
  await expect(other).not.toHaveClass(/chosen/);
  const outline = await card.evaluate((node) => {
    const style = getComputedStyle(node);
    return `${style.outlineStyle} ${style.outlineWidth} ${style.outlineOffset}`;
  });
  expect(outline).toBe("dashed 2px 4px");
  await page.reload();
  await expect(page.locator(`.evidence-card[data-clue="${FALSE_ID}"]`)).toHaveClass(/chosen/);
});

test("条件摘要在 390px 不被截断，且完整留在选项内", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const seed = (levelId: number, clueIds: string[], done: number) => ({
    version: 1,
    contentVersion: "chapter-02-ladder",
    screen: "playing",
    levelId,
    run: (() => {
      const run = freshRun(levelId);
      run.marks = Object.fromEntries(clueIds.map((id) => [id, "未判断"]));
      return run;
    })(),
    runs: {},
    firstCompletion: null,
    completions: Object.fromEntries(
      Array.from({ length: done }, (_, i) => [String(i + 1), { attempts: 1, hintLevel: 0 }]),
    ),
    restorations: {},
    settings: { largeText: false, reduceMotion: false, sound: false },
  });

  for (const levelId of [7, 10]) {
    const lv = levels[levelId - 1];
    await page.addInitScript((save) => {
      localStorage.setItem("seventh-code:prototype:v1", JSON.stringify(save));
    }, seed(levelId, lv.clues.map((c) => c.id), levelId - 1));
    await page.goto("/");
    const chips = page.locator(".false-choice small");
    await expect(chips).toHaveCount(lv.clues.length);
    const overflow = await chips.evaluateAll((nodes) =>
      nodes
        .map((node) => {
          const rect = node.getBoundingClientRect();
          const parent = (node.parentElement as HTMLElement).getBoundingClientRect();
          return {
            text: node.textContent,
            clipped: node.scrollWidth > node.clientWidth + 1,
            outside: rect.left < parent.left - 1 || rect.right > parent.right + 1,
          };
        })
        .filter((item) => item.clipped || item.outside),
    );
    expect(overflow, `第 ${levelId} 关条件摘要被截断`).toEqual([]);
  }
});

test("第 4、7、10 关的奇数卡选中后也保留虚线框", async ({ page }) => {
  for (const levelId of [4, 7, 10]) {
    const lv = levels[levelId - 1];
    const run = freshRun(levelId);
    run.marks = Object.fromEntries(lv.clues.map((c) => [c.id, "未判断"]));
    const seed = {
      version: 1,
      contentVersion: "chapter-02-ladder",
      screen: "playing",
      levelId,
      run,
      runs: {},
      firstCompletion: null,
      completions: Object.fromEntries(
        Array.from({ length: levelId - 1 }, (_, i) => [String(i + 1), { attempts: 1, hintLevel: 0 }]),
      ),
      restorations: {},
      settings: { largeText: false, reduceMotion: false, sound: false },
    };
    const page2 = await page.context().newPage();
    await page2.addInitScript((save) => {
      localStorage.setItem("seventh-code:prototype:v1", JSON.stringify(save));
    }, seed);
    await page2.goto("/");
    // 取一张奇数位的卡（布局规则会给它 1px 描边）
    const targetId = lv.clues[0].id;
    await page2
      .getByRole("radio", { name: `选择假记录 ${targetId}`, exact: true })
      .check();
    const outline = await page2
      .locator(`.evidence-card[data-clue="${targetId}"]`)
      .evaluate((node) => {
        const style = getComputedStyle(node);
        return `${style.outlineStyle} ${style.outlineWidth} ${style.outlineOffset}`;
      });
    expect(outline, `第 ${levelId} 关选中卡虚线框被布局覆盖`).toBe("dashed 2px 4px");
    await page2.close();
  }
});

test("输入密码时核验浮标同步显示，不需要重绘", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await start(page);
  const fab = page.locator(".verify-fab b");
  await expect(fab).toHaveText("—");
  await page.getByRole("button", { name: "输入 1", exact: true }).click();
  await expect(fab).toHaveText("1");
  await page.getByRole("button", { name: "输入 2", exact: true }).click();
  await expect(fab).toHaveText("12");
  await page
    .getByRole("radio", { name: `选择假记录 ${FALSE_ID}`, exact: true })
    .check();
  await expect(fab).toHaveText(`12 · ${FALSE_ID}`);
  await page.getByRole("button", { name: "⌫ 退格" }).click();
  await expect(fab).toHaveText(`1 · ${FALSE_ID}`);
});
