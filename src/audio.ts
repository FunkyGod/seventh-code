import { tapHost } from "./tapHost";

export type CuePhase = "enter" | "close";

let lastAudioState: string = "none";
export function audioState(): string {
  return lastAudioState;
}
function audioBlocked(): boolean {
  return (
    tapHost.inFeed &&
    (tapHost.muted || !tapHost.unlocked || !tapHost.running)
  );
}

export interface LevelCue {
  name: string;
  wave: OscillatorType;
  notes: number[];
  close: number[];
  gap: number;
  duration: number;
  gain: number;
}

/** Ten short motifs, one per case. They share no note sequence or rhythm. */
export const levelCues: Record<number, LevelCue> = {
  1: {
    name: "入职录音 / 打字机",
    wave: "square",
    notes: [196, 262, 330],
    close: [392, 523],
    gap: 0.075,
    duration: 0.055,
    gain: 0.018,
  },
  2: {
    name: "门禁复核 / 金属闸",
    wave: "sawtooth",
    notes: [880, 740, 494],
    close: [330, 247],
    gap: 0.11,
    duration: 0.075,
    gain: 0.014,
  },
  3: {
    name: "账页核对 / 铅笔",
    wave: "triangle",
    notes: [247, 294, 247],
    close: [392, 330, 262],
    gap: 0.16,
    duration: 0.09,
    gain: 0.02,
  },
  4: {
    name: "标签归位 / 挂钩",
    wave: "square",
    notes: [523, 659, 784, 659],
    close: [1047, 784],
    gap: 0.06,
    duration: 0.045,
    gain: 0.014,
  },
  5: {
    name: "夜班交接 / 低频",
    wave: "sine",
    notes: [110, 98],
    close: [146, 110],
    gap: 0.28,
    duration: 0.16,
    gain: 0.022,
  },
  6: {
    name: "访谈校对 / 三声",
    wave: "triangle",
    notes: [330, 392, 440],
    close: [392, 330],
    gap: 0.18,
    duration: 0.1,
    gain: 0.018,
  },
  7: {
    name: "第七码 / 脉冲",
    wave: "square",
    notes: [440, 554, 659, 880],
    close: [659, 880, 1108],
    gap: 0.07,
    duration: 0.05,
    gain: 0.016,
  },
  8: {
    name: "双源对照 / 交替",
    wave: "sawtooth",
    notes: [330, 440, 330, 440],
    close: [523, 330],
    gap: 0.12,
    duration: 0.07,
    gain: 0.014,
  },
  9: {
    name: "权限审计 / 门铃",
    wave: "square",
    notes: [1000, 1000],
    close: [1200],
    gap: 0.09,
    duration: 0.12,
    gain: 0.012,
  },
  10: {
    name: "归档封存 / 低音和弦",
    wave: "sine",
    notes: [196, 247, 294, 392],
    close: [196, 247, 294, 392, 523],
    gap: 0.22,
    duration: 0.28,
    gain: 0.02,
  },
};

export function cueSignature(id: number, phase: CuePhase): string {
  const cue = levelCues[id] ?? levelCues[1];
  return [cue.wave, cue.notes.join("-"), cue.close.join("-"), cue.gap, cue.duration, cue.gain].join("/");
}

export function playLevelCue(id: number, phase: CuePhase): void {
  const cue = levelCues[id];
  if (!cue || audioBlocked()) return;
  try {
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctor) return;
    const context = new Ctor();
    lastAudioState = context.state;
    const notes = phase === "close" ? cue.close : cue.notes;
    const start = context.currentTime + 0.02;
    const step = cue.gap + cue.duration;
    notes.forEach((frequency, index) => {
      const at = start + index * step;
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = cue.wave;
      oscillator.frequency.setValueAtTime(frequency, at);
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(cue.gain, at + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + cue.duration);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start(at);
      oscillator.stop(at + cue.duration + 0.012);
    });
    const tail = (start + notes.length * step + cue.duration) * 1000;
    window.setTimeout(() => void context.close(), Math.max(120, tail));
  } catch {
    /* Optional sound must never interrupt play. */
  }
}

/** 三种界面短音：轻点 60ms、失败 130ms 低音、开档 430ms 纸张/锁扣。 */
export type UiCue = "tap" | "fail" | "open";

const uiCues: Record<
  UiCue,
  { wave: OscillatorType; notes: number[]; step: number; duration: number; gain: number }
> = {
  tap: { wave: "triangle", notes: [880], step: 0, duration: 0.06, gain: 0.012 },
  fail: { wave: "sine", notes: [196, 147], step: 0.06, duration: 0.07, gain: 0.018 },
  open: { wave: "sawtooth", notes: [330, 262, 196], step: 0.145, duration: 0.14, gain: 0.014 },
};

/** 纯函数：返回该界面音的总时长（毫秒），供文档与测试核对。 */
export function uiCueMs(kind: UiCue): number {
  const cue = uiCues[kind];
  return Math.round(((cue.notes.length - 1) * cue.step + cue.duration) * 1000);
}

export function playUiCue(kind: UiCue): void {
  const cue = uiCues[kind];
  if (audioBlocked()) return;
  try {
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctor) return;
    const context = new Ctor();
    lastAudioState = context.state;
    const start = context.currentTime + 0.01;
    cue.notes.forEach((frequency, index) => {
      const at = start + index * cue.step;
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = cue.wave;
      oscillator.frequency.setValueAtTime(frequency, at);
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(cue.gain, at + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + cue.duration);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start(at);
      oscillator.stop(at + cue.duration + 0.01);
    });
    const tail = (start + (cue.notes.length - 1) * cue.step + cue.duration) * 1000;
    window.setTimeout(() => void context.close(), Math.max(120, tail + 20));
  } catch {
    /* 音效可选，失败静默。 */
  }
}
