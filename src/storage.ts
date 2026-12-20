import { SAVE_KEY, parseSave, type Save } from "./game";
import { tapHost } from "./tapHost";

export type StorageMode = "browser" | "xhs" | "tap";

/**
 * 小红书小工具容器注入的端能力，见小工具开发规范 js-api.md：
 * 容器自动注入 window.xhs，存储走 window.xhs.miniTool.getStorage/setStorage，
 * 客户端版本从 getLaunchOptions().miniToolEnv.buildVersion 读取（末三位为编译序号）。
 */
export interface MiniToolBridge {
  getLaunchOptions(): Promise<{ miniToolEnv?: { buildVersion?: string | number } }>;
  getStorage(options: { key: string }): Promise<{ data?: string | null }>;
  setStorage(options: { key: string; data: string }): Promise<{ errMsg?: string }>;
  removeStorage(options: { key: string }): Promise<unknown>;
}

declare global {
  // 由小工具容器在页面启动前注入；浏览器里不存在。
  var xhs: { miniTool?: MiniToolBridge } | undefined;
}

export interface StorageAdapter {
  load(): Promise<Save | null>;
  save(value: Save): Promise<void>;
  clear(): Promise<void>;
}

/** Storage API 要求客户端 9.46+；buildVersion 9462004 对应 9.46.2。 */
const MIN_CLIENT_VERSION = 9460;

function clientVersionOf(buildVersion: unknown): number {
  return Math.floor((Number(buildVersion) || 0) / 1000);
}

async function readClientVersion(miniTool: MiniToolBridge): Promise<number> {
  try {
    const options = await miniTool.getLaunchOptions();
    return clientVersionOf(options?.miniToolEnv?.buildVersion);
  } catch {
    return 0;
  }
}

function wrap(
  getItem: (k: string) => string | null | Promise<string | null>,
  setItem: (k: string, v: string) => void | Promise<void>,
  removeItem: (k: string) => void | Promise<void>,
): StorageAdapter {
  return {
    async load() {
      const raw = await getItem(SAVE_KEY);
      return raw === null || raw === undefined ? null : parseSave(raw);
    },
    async save(value) {
      await setItem(SAVE_KEY, JSON.stringify(value));
    },
    async clear() {
      await removeItem(SAVE_KEY);
    },
  };
}

/**
 * 纯前端存档：浏览器用 localStorage，小工具用容器 Storage（window.xhs.miniTool）。
 * xhs 模式缺 SDK/低版本时直接报错，绝不回退到 localStorage，也不写后端。
 */
export function createStorage(
  mode: StorageMode = (import.meta.env.VITE_STORAGE_MODE as StorageMode) || "browser",
): StorageAdapter {
  if (mode === "tap" && tapHost.inFeed) {
    // TapTap Play 沙盒禁用 localStorage：存档只走宿主 store。
    return wrap(
      (k) => tapHost.getItem(k),
      (k, v) => tapHost.setItem(k, v),
      (k) => tapHost.removeItem(k),
    );
  }
  if (mode === "xhs") {
    const miniTool = globalThis.xhs?.miniTool;
    if (
      !miniTool ||
      typeof miniTool.getStorage !== "function" ||
      typeof miniTool.setStorage !== "function"
    ) {
      throw new Error(
        "当前客户端没有提供小工具容器存储。请升级到 9.46.0 或更新的版本；本次进度不会写入，也不会改用其他存储。",
      );
    }
    // 版本检查放在首次读写时：createStorage 同步返回，版本不足时 load/save 抛错。
    let versionPromise: Promise<number> | null = null;
    const ensureVersion = async () => {
      versionPromise = versionPromise ?? readClientVersion(miniTool);
      const version = await versionPromise;
      if (version <= 0) {
        throw new Error(
          "无法确认小工具容器版本，请升级到 9.46.0 或更新版本后继续；本次进度不会写入。",
        );
      }
      if (version < MIN_CLIENT_VERSION) {
        const pretty = `${Math.floor(version / 1000)}.${Math.floor((version % 1000) / 100)}.${version % 100}`;
        throw new Error(
          `当前客户端版本 ${pretty} 低于小工具存储要求的 9.46.0，请升级后继续；本次进度不会写入。`,
        );
      }
    };
    return wrap(
      async (k) => {
        await ensureVersion();
        const result = await miniTool.getStorage({ key: k });
        const data = result?.data;
        return typeof data === "string" && data.length > 0 ? data : null;
      },
      async (k, v) => {
        await ensureVersion();
        const result = await miniTool.setStorage({ key: k, data: v });
        if (result && typeof result.errMsg === "string" && result.errMsg !== "setStorage:ok") {
          throw new Error(`容器存储写入失败：${result.errMsg}`);
        }
      },
      async (k) => {
        await ensureVersion();
        if (typeof miniTool.removeStorage === "function") {
          await miniTool.removeStorage({ key: k });
        }
      },
    );
  }
  const local = globalThis.localStorage;
  if (!local) {
    throw new Error("当前环境没有本地存储，无法保存进度。");
    }
  return wrap(
    (k) => local.getItem(k),
    (k, v) => local.setItem(k, v),
    (k) => local.removeItem(k),
  );
}
