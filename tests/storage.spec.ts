import { expect, test } from "@playwright/test";
import { CONTENT_VERSION, freshRun, freshSave, levels, parseSave } from "../src/game";
import { createStorage, type MiniToolBridge } from "../src/storage";

function bridge(buildVersion = "9462004"): MiniToolBridge {
  const map = new Map<string, string>();
  return {
    getLaunchOptions: async () => ({ miniToolEnv: { buildVersion } }),
    getStorage: async ({ key }) => ({ data: map.get(key) ?? null }),
    setStorage: async ({ key, data }) => {
      map.set(key, data);
      return { errMsg: "setStorage:ok" };
    },
    removeStorage: async ({ key }) => void map.delete(key),
  };
}

test("xhs 容器存储只写前端容器，缺 SDK 或低版本不回退", async () => {
  globalThis.xhs = { miniTool: bridge() };
  const storage = createStorage("xhs");
  await storage.save(freshSave());
  expect(await storage.load()).not.toBeNull();
  await storage.clear();
  expect(await storage.load()).toBeNull();
  delete globalThis.xhs;
});

test("xhs 模式缺容器或版本过低会直接报错", async () => {
  expect(() => createStorage("xhs")).toThrow(/容器存储/);
  globalThis.xhs = { miniTool: bridge("9402001") };
  await expect(createStorage("xhs").load()).rejects.toThrow(/9.46.0/);
  globalThis.xhs = { miniTool: { ...bridge(), getLaunchOptions: async () => ({}) } };
  await expect(createStorage("xhs").load()).rejects.toThrow(/无法确认/);
  delete globalThis.xhs;
});

test("缺少 restored 字段的存档被拒绝，不会让页面崩溃", () => {
  const run = freshRun(1);
  const broken = { ...run } as Record<string, unknown>;
  delete broken.restored;
  const value = {
    version: 1,
    contentVersion: CONTENT_VERSION,
    screen: "playing",
    levelId: 1,
    run: broken,
    runs: {},
    firstCompletion: null,
    completions: {},
    restorations: {},
    settings: { largeText: false, reduceMotion: false, sound: false },
  };
  expect(() => parseSave(JSON.stringify(value))).toThrow(/存档内容无法读取/);
});

test("不同位数的关卡草稿都能保留，不因当前关长度被丢弃", () => {
  const run2 = freshRun(2);
  run2.code = "1";
  const run1 = freshRun(1);
  run1.code = "1";
  const value = {
    version: 1,
    contentVersion: CONTENT_VERSION,
    screen: "playing",
    levelId: 2,
    run: run2,
    runs: { "1": run1, "2": run2 },
    firstCompletion: null,
    completions: {},
    restorations: {},
    settings: { largeText: false, reduceMotion: false, sound: false },
  };
  const parsed = parseSave(JSON.stringify(value));
  expect(parsed.runs?.["1"]).toBeDefined();
  expect(parsed.runs?.["1"].candidates).toHaveLength(levels[0].length);
  expect(parsed.runs?.["2"].candidates).toHaveLength(levels[1].length);
});
