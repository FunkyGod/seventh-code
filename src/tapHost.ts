/**
 * TapTap Play 开放沙盒宿主桥。
 *
 * 仅在 TapTap Play 小游戏运行时（被宿主以 iframe 嵌入）启用：
 * - 用 postMessage 与宿主通信（ready / state 心跳 / store / level / haptic）
 * - 存档走宿主 window.name + store 消息，不碰被沙盒禁用的 localStorage
 * - 接收 init / run / mode / restart / safe / mute / unlock 指令
 * 直接在浏览器打开（非 iframe）时完全旁路，游戏照常独立运行。
 */

export type TapMode = "ai" | "human";

export interface TapSafe {
  top?: number;
  bottom?: number;
  right?: number;
  left?: number;
}

export interface TapSnapshot {
  score: number;
  best: number;
  personalScore: number;
  round: number;
  over: boolean;
  label: string;
  audio: string;
}

export interface TapInitInfo {
  mode: TapMode;
  resume: boolean;
  muted: boolean;
  safe: TapSafe;
}

export interface TapHandlers {
  onInit(info: TapInitInfo): void;
  onRun(running: boolean, visit: unknown): void;
  onMode(mode: TapMode): void;
  onRestart(): void;
  onSafe(safe: TapSafe): void;
  onMute(muted: boolean): void;
  onUnlock(): void;
  snapshot(): TapSnapshot;
}

const SAFE_KEYS: Array<[keyof TapSafe, string]> = [
  ["top", "--safe-t"],
  ["bottom", "--safe-b"],
  ["right", "--safe-r"],
  ["left", "--safe-l"],
];

function readFeedStore(): Record<string, string> {
  try {
    const parsed = JSON.parse(window.name || "{}") as {
      feedStore?: Record<string, string>;
    };
    const store = parsed && typeof parsed === "object" ? parsed.feedStore : null;
    if (store && typeof store === "object") {
      const out: Record<string, string> = {};
      for (const [key, value] of Object.entries(store)) {
        if (typeof value === "string") out[key] = value;
      }
      return out;
    }
  } catch {
    /* window.name 不是宿主写入的存档时忽略 */
  }
  return {};
}

export const tapHost = {
  /** 页面被 TapTap 宿主嵌入 */
  inFeed: false,
  /** 已收到宿主 init 消息 */
  active: false,
  mode: "ai" as TapMode,
  running: false,
  muted: false,
  unlocked: false,
  skill: 0.8,
  visit: null as unknown,
  ready: false,
  store: {} as Record<string, string>,
  handlers: null as TapHandlers | null,
  lastSent: "",
  lastPush: 0,
  heartbeat: 0,

  send(type: string, payload?: Record<string, unknown>) {
    if (!tapHost.inFeed) return;
    try {
      window.parent.postMessage(
        Object.assign({ __g: 1, type }, payload || {}),
        "*",
      );
    } catch {
      /* 宿主不可达时保持静默 */
    }
  },

  getItem(key: string): string | null {
    return key in tapHost.store ? tapHost.store[key] : null;
  },
  setItem(key: string, value: string) {
    tapHost.store[key] = String(value);
    tapHost.send("store", { data: tapHost.store });
  },
  removeItem(key: string) {
    delete tapHost.store[key];
    tapHost.send("store", { data: tapHost.store });
  },

  snapshot(): TapSnapshot {
    const handler = tapHost.handlers;
    if (handler) return handler.snapshot();
    return {
      score: 0,
      best: 0,
      personalScore: 0,
      round: 1,
      over: false,
      label: "第七码：异常档案室",
      audio: "none",
    };
  },

  pushState(force = false) {
    if (!tapHost.inFeed || !tapHost.ready) return;
    const snap = tapHost.snapshot();
    const key = JSON.stringify(snap);
    const now =
      typeof performance !== "undefined" ? performance.now() : Date.now();
    if (force || key !== tapHost.lastSent || now - tapHost.lastPush > 900) {
      tapHost.lastSent = key;
      tapHost.lastPush = now;
      tapHost.send("state", snap as unknown as Record<string, unknown>);
    }
  },

  markReady() {
    if (!tapHost.inFeed) return;
    if (tapHost.ready) {
      tapHost.pushState(true);
      return;
    }
    tapHost.ready = true;
    const snap = tapHost.snapshot();
    tapHost.lastSent = JSON.stringify(snap);
    tapHost.lastPush =
      typeof performance !== "undefined" ? performance.now() : Date.now();
    tapHost.send("ready", snap as unknown as Record<string, unknown>);
    if (!tapHost.heartbeat) {
      tapHost.heartbeat = window.setInterval(() => {
        if (!tapHost.running || document.hidden) return;
        tapHost.pushState(false);
      }, 800);
    }
  },

  applySafe(safe: TapSafe) {
    const style = document.documentElement.style;
    for (const [key, cssVar] of SAFE_KEYS) {
      const value = Number(safe[key]) || 0;
      style.setProperty(cssVar, `${Math.max(0, value)}px`);
    }
    window.dispatchEvent(new Event("resize"));
  },

  init(handlers: TapHandlers) {
    tapHost.handlers = handlers;
    tapHost.inFeed =
      typeof window !== "undefined" && window.parent !== window;
    if (!tapHost.inFeed) return;
    tapHost.store = readFeedStore();
    tapHost.mode = "ai";
    tapHost.running = false;

    window.addEventListener("message", (event) => {
      const message = event.data as Record<string, unknown> | null;
      if (!message || !message.__h || event.source !== window.parent) return;
      const type = String(message.type || "");
      switch (type) {
        case "init": {
          tapHost.active = true;
          const safe = (message.safe as TapSafe) || {};
          tapHost.applySafe(safe);
          tapHost.muted = !!message.muted;
          if (typeof message.aiSkill === "number") {
            tapHost.skill = message.aiSkill;
          }
          tapHost.mode = message.mode === "human" ? "human" : "ai";
          // 宿主 init 里也带一份上次存档（沙盒跨源时 window.name 可能被浏览器清空）
          if (message.save && typeof message.save === "object") {
            for (const [key, value] of Object.entries(
              message.save as Record<string, unknown>,
            )) {
              if (typeof value === "string") tapHost.store[key] = value;
            }
          }
          handlers.onInit({
            mode: tapHost.mode,
            resume: !!message.resume,
            muted: tapHost.muted,
            safe,
          });
          if (tapHost.ready) tapHost.pushState(true);
          break;
        }
        case "run": {
          tapHost.running = !!message.on;
          if (message.visit) tapHost.visit = message.visit;
          handlers.onRun(tapHost.running, tapHost.visit);
          break;
        }
        case "mode": {
          tapHost.mode = message.mode === "human" ? "human" : "ai";
          handlers.onMode(tapHost.mode);
          break;
        }
        case "restart":
          handlers.onRestart();
          break;
        case "safe":
          tapHost.applySafe((message.safe as TapSafe) || {});
          handlers.onSafe((message.safe as TapSafe) || {});
          break;
        case "mute":
          tapHost.muted = !!message.muted;
          handlers.onMute(tapHost.muted);
          break;
        case "unlock":
          tapHost.unlocked = true;
          handlers.onUnlock();
          break;
        default:
          break;
      }
    });

    // 触摸屏：禁止长按菜单与图片拖拽；输入框仍可正常编辑。
    for (const name of ["contextmenu", "dragstart"]) {
      document.addEventListener(name, (event) => event.preventDefault());
    }
    document.addEventListener("gesturestart", (event) =>
      event.preventDefault(),
    );
  },
};
