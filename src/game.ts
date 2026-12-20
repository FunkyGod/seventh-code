import dataset from "../data/levels.json" with { type: "json" };
import contentData from "../data/content.json" with { type: "json" };
import voicesData from "../data/voices.json" with { type: "json" };
import finaleData from "../data/finale.json" with { type: "json" };
import endingData from "../data/ending.json" with { type: "json" };
import tutorialData from "../data/tutorial.json" with { type: "json" };
import ladderData from "../data/ladder.json" with { type: "json" };

export const levels = dataset.levels;
export const level = levels[0];
export const titles = levels.map((l) => l.title);
export const SAVE_KEY = "seventh-code:prototype:v1";
export const CONTENT_VERSION = "chapter-02-ladder";
export const incorrectMessage =
  "这组密码与伪证尚不能解释所有记录。试着检查你的假设。";

export interface LevelContent {
  id: number;
  title: string;
  lead: string;
  hints: string[];
  originalClue: string;
  originalText: string;
  originalDoc: string;
  unlock: string;
  hook: string;
  narrationLabel?: string;
  narrationTone?: string;
  verdictLabel?: string;
  verdict?: string;
}
type VoiceContent = Pick<
  LevelContent,
  "id" | "narrationLabel" | "narrationTone" | "lead" | "verdictLabel" | "verdict"
>;
const baseContents = contentData.levels as unknown as LevelContent[];
const voices = (voicesData as { levels: VoiceContent[] }).levels;
export const contents: LevelContent[] = baseContents.map((base) => ({
  ...base,
  ...voices.find((voice) => voice.id === base.id),
}));
export function contentFor(id: number): LevelContent {
  return contents.find((c) => c.id === id) ?? contents[0];
}
export function levelFor(id: number) {
  return levels.find((l) => l.id === id) ?? levels[0];
}
export const hints = contentFor(1).hints;

/** 每关的难度契约（提示门槛、目标用时、本关新增动作）。 */
export interface LadderLevel {
  id: number;
  tier: number;
  action: string;
  actionDetail: string;
  minutes: number[];
  hintGate: { h2: number; h3: number };
}
export const ladderLevels = (ladderData as { levels: LadderLevel[] }).levels;
export function ladderFor(id: number): LadderLevel {
  return ladderLevels.find((l) => l.id === id) ?? ladderLevels[0];
}
/** 查看第 n 段提示（1—3）需要先提交失败几次；0 表示随时可看。 */
export function hintGateFor(id: number, hint: number): number {
  const gate = ladderFor(id).hintGate;
  if (hint <= 1) return 0;
  return hint === 2 ? gate.h2 : gate.h3;
}

export interface FinaleGroup {
  id: string;
  label: string;
  options: { id: string; text: string }[];
}
export interface FinaleFragment {
  id: string;
  text: string;
}
export type Finale =
  | {
      id: number;
      type: "pair";
      prompt: string;
      template: string;
      groups: FinaleGroup[];
      correct: Record<string, string>;
      answerText: string;
    }
  | {
      id: number;
      type: "number";
      prompt: string;
      template: string;
      fieldLabel: string;
      correct: string;
      min: number;
      max: number;
      answerText: string;
    }
  | {
      id: number;
      type: "chain";
      prompt: string;
      candidates: { id: string; text: string }[];
      slots: { id: string; label: string }[];
      correct: Record<string, string>;
      answerText: string;
    }
  | {
      id: number;
      type: "order";
      prompt: string;
      slots: string[];
      fragments: FinaleFragment[];
      correct: string[];
      answerText: string;
    };

const finales = (finaleData as { levels: Finale[] }).levels;
export function finaleFor(id: number): Finale | null {
  return finales.find((f) => f.id === id) ?? null;
}

/** 没有跨关记录时的兜底：设计里该关复原出的原文。 */
function priorText(finale: Finale, slot: string): string | undefined {
  // 退路答案直接取该关原件转录，题面重排后不用另改一处常量。
  const id = Number(slot);
  return finaleFor(id)?.answerText;
}

/** 把玩家填写的 restored 编码还原成一句原文；不完整时返回 null。 */
export function finaleAnswer(
  finale: Finale,
  restored: string,
  prior: Record<string, string> = {},
): string | null {
  if (finale.type === "chain") {
    const picked: Record<string, string> = {};
    for (const part of restored.split("|").filter(Boolean)) {
      const [key, value] = part.split(":");
      picked[key] = value;
    }
    const texts = finale.slots.map((slot) => {
      const option = finale.candidates.find((c) => c.id === picked[slot.id]);
      return option
        ? `${String(slot.id).padStart(2, "0")} ${option.text}`
        : "";
    });
    if (texts.some((t) => !t)) return null;
    return texts.join("／");
  }
  if (finale.type === "number") {
    const n = Number(restored);
    if (!Number.isInteger(n) || n < finale.min || n > finale.max) return null;
    return finale.template.replace("{n}", String(n));
  }
  const parts = restored.split("|").filter(Boolean);
  if (finale.type === "pair") {
    const picked: Record<string, string> = {};
    for (const part of parts) {
      const [key, value] = part.split(":");
      picked[key] = value;
    }
    const complete = finale.groups.every((g) =>
      g.options.some((o) => o.id === picked[g.id]),
    );
    if (!complete) return null;
    return finale.template.replace(/\{(\w+)\}/g, (_, key) => {
      const group = finale.groups.find((g) => g.id === key);
      return group?.options.find((o) => o.id === picked[key])?.text ?? "";
    });
  }
  if (parts.length !== finale.slots.length) return null;
  const valid = parts.every((id) =>
    finale.fragments.some((f) => f.id === id),
  );
  if (!valid) return null;
  const joined = parts
    .map((id) => finale.fragments.find((f) => f.id === id)!.text)
    .join("");
  return joined.endsWith("。") ? joined : `${joined}。`;
}

export function finaleSolved(
  finale: Finale,
  restored: string,
  prior: Record<string, string> = {},
  /** strict：必须使用玩家在第 8、9 关实际复原出的记录，缺记录不算通过。 */
  strict = false,
): boolean {
  if (finale.type === "chain") {
    const picked: Record<string, string> = {};
    for (const part of restored.split("|").filter(Boolean)) {
      const [key, value] = part.split(":");
      picked[key] = value;
    }
    return finale.slots.every((slot) => {
      const option = finale.candidates.find((c) => c.id === picked[slot.id]);
      if (!option) return false;
      // 必须与前两关实际复原出的原文一致。
      // 读档校验（strict=false）允许退回设计答案，兼容旧存档；
      // 玩家提交（strict=true）缺记录直接不通过，不能跳过前两关。
      const saved = prior[slot.id];
      const expected = saved && saved.length > 0 ? saved : strict ? undefined : priorText(finale, slot.id);
      return expected ? option.text === expected : false;
    });
  }
  if (finale.type === "number")
    return String(Number(restored)) === finale.correct;
  const parts = restored.split("|").filter(Boolean);
  if (finale.type === "order")
    return (
      parts.length === finale.correct.length &&
      new Set(parts).size === parts.length &&
      parts.every((id, i) => id === finale.correct[i])
    );
  const picked: Record<string, string> = {};
  for (const part of parts) {
    const [key, value] = part.split(":");
    picked[key] = value;
  }
  return Object.entries(finale.correct).every(([k, v]) => picked[k] === v);
}

export type Screen = "home" | "directory" | "playing" | "result" | "ending";
export type Mark = "未判断" | "暂信" | "存疑";
export interface Run {
  code: string;
  falseId: string;
  restored: string;
  notes: string;
  candidates: number[][];
  marks: Record<string, Mark>;
  attempts: number;
  hintLevel: number;
  completed: boolean;
}
export interface Completion {
  attempts: number;
  hintLevel: number;
}
export interface Save {
  version: 1;
  contentVersion: string;
  screen: Screen;
  levelId: number;
  run: Run;
  runs?: Record<string, Run>;
  firstCompletion: Completion | null;
  completions?: Record<string, Completion>;
  restorations?: Record<string, string>;
  endingCompleted?: boolean;
  tutorialSeen?: boolean;
  /** 只有从旧题面存档迁移过来时才有，用于在目录页提示一次。 */
  notice?: string;
  settings: { largeText: boolean; reduceMotion: boolean; sound: boolean };
}

export function freshRun(levelId = 1): Run {
  const lv = levelFor(levelId);
  const marks: Record<string, Mark> = {};
  lv.clues.forEach((c) => {
    marks[c.id] = "未判断";
  });
  return {
    code: "",
    falseId: "",
    restored: "",
    notes: "",
    candidates: lv.digits.slice(0, lv.length).map(() => []),
    marks,
    attempts: 0,
    hintLevel: 0,
    completed: false,
  };
}
export function freshSave(): Save {
  return {
    version: 1,
    contentVersion: CONTENT_VERSION,
    screen: "home",
    levelId: 1,
    run: freshRun(1),
    runs: {},
    firstCompletion: null,
    completions: {},
    restorations: {},
    endingCompleted: false,
    tutorialSeen: false,
    settings: { largeText: false, reduceMotion: false, sound: false },
  };
}
export function parseSave(raw: string): Save {
  const value = JSON.parse(raw) as Save;
  if (value.version !== 1)
    throw new Error("此进度来自其他版本，请升级后继续。原存档已保留，不会覆盖原有数据。");
  if (value.contentVersion !== CONTENT_VERSION) {
    // 题面整体重排：密码、假卡与复原记录全部失效。
    // 保留「已归档」标记，清掉与旧题面绑定的草稿、假卡选择和复原记录。
    const valid = (n: unknown) => Number.isInteger(n) && Number(n) >= 0;
    const fresh = freshSave();
    fresh.contentVersion = CONTENT_VERSION;
    fresh.completions = {};
    for (const [k, c] of Object.entries(value.completions || {})) {
      if (c && valid(c.attempts) && valid(c.hintLevel) && c.hintLevel <= 3) {
        fresh.completions[k] = { attempts: c.attempts, hintLevel: c.hintLevel };
      }
    }
    if (value.settings && ["largeText", "reduceMotion", "sound"].every((k) => typeof value.settings[k as keyof Save["settings"]] === "boolean")) {
      fresh.settings = { ...fresh.settings, ...value.settings };
    }
    fresh.endingCompleted = !!value.endingCompleted && Object.keys(fresh.completions).length === 10;
    fresh.tutorialSeen = !!value.tutorialSeen;
    fresh.levelId = Math.min(10, Object.keys(fresh.completions).length + 1);
    fresh.run = freshRun(fresh.levelId);
    fresh.runs = { [String(fresh.levelId)]: fresh.run };
    fresh.restorations = {};
    fresh.firstCompletion = null;
    fresh.screen = "directory";
    fresh.notice =
      "题面已按难度梯次重排：旧密码、旧假卡与旧原件不再有效。已归档的档案保留，当前这份请重新核验。";
    return fresh;
  }
  const r = value.run;
  const levelId = Number.isInteger(value.levelId) ? value.levelId : 1;
  const lv = levelFor(levelId);
  const digitRe = new RegExp(`^[${lv.digits.join("")}]{0,${lv.length}}$`);
  const validCount = (n: unknown) => Number.isInteger(n) && Number(n) >= 0;
  const validRun = (run: Run, runLv = lv) =>
    !!run &&
    typeof run.code === "string" &&
    new RegExp(`^[${runLv.digits.join("")}]{0,${runLv.length}}$`).test(run.code) &&
    (run.falseId === "" || runLv.clues.some((c) => c.id === run.falseId)) &&
    typeof run.restored === "string" &&
    run.restored.length <= 32 &&
    typeof run.notes === "string" &&
    run.notes.length <= 500 &&
    Array.isArray(run.candidates) &&
    run.candidates.length === runLv.length &&
    run.candidates.every(
      (a) =>
        Array.isArray(a) &&
        a.every((n) => runLv.digits.includes(n)) &&
        new Set(a).size === a.length,
    ) &&
    !!run.marks &&
    runLv.clues.every((c) =>
      ["未判断", "暂信", "存疑"].includes(run.marks[c.id]),
    ) &&
    validCount(run.attempts) &&
    validCount(run.hintLevel) &&
    run.hintLevel <= 3 &&
    typeof run.completed === "boolean";
  const validCompletion = (c: Completion | null | undefined) =>
    !c ||
    (validCount(c.attempts) &&
      validCount(c.hintLevel) &&
      c.hintLevel <= 3);
  if (
    !["home", "directory", "playing", "result", "ending"].includes(value.screen) ||
    !r ||
    !validRun(r) ||
    !value.settings ||
    !["largeText", "reduceMotion", "sound"].every(
      (k) => typeof value.settings[k as keyof Save["settings"]] === "boolean",
    ) ||
    !validCompletion(value.firstCompletion) ||
    (r.completed &&
      (r.code !== lv.answer ||
        r.falseId !== lv.false_clue ||
        (finaleFor(levelId)
          ? !finaleSolved(finaleFor(levelId)!, r.restored || "")
          : !!r.restored))) ||
    ((value.screen === "result" || value.screen === "ending") && !r.completed)
  ) {
    throw new Error("存档内容无法读取。原存档已保留，本次仅使用临时进度。");
  }
  const runs: Record<string, Run> = {};
  for (const [k, run] of Object.entries(value.runs || {})) {
    const id = Number(k);
    if (!Number.isInteger(id) || id < 1 || id > levels.length) continue;
    if (validRun(run, levelFor(id))) runs[k] = run;
  }
  runs[String(levelId)] = r;
  const restorations: Record<string, string> = {};
  for (const [k, text] of Object.entries(value.restorations || {})) {
    if (typeof text === "string" && text.length <= 120) restorations[k] = text;
  }
  value.restorations = restorations;
  const completions: Record<string, Completion> = {};
  for (const [k, c] of Object.entries(value.completions || {})) {
    if (validCompletion(c)) completions[k] = c as Completion;
  }
  if (value.firstCompletion && r.completed)
    completions[String(levelId)] = value.firstCompletion;
  value.levelId = levelId;
  value.runs = runs;
  value.completions = completions;
  // Reload a finished run on its result page, never mid-animation.
  if (r.completed && value.screen === "playing") value.screen = "result";
  return value;
}

export interface TutorialStep {
  title: string;
  body: string;
}
export interface Tutorial {
  title: string;
  lead: string;
  rules: string[];
  steps: TutorialStep[];
  demo: {
    title: string;
    rule: string;
    cards: string[];
    walkthrough: string[];
    answer: string;
    false: string;
    note: string;
  };
  closing: string;
}
export const tutorial = tutorialData as Tutorial;

export interface EndingData {
  eyebrow: string;
  title: string;
  lead: string;
  truth: string[];
  closing: string;
  share: { title: string; subtitle: string; note: string };
}
export const ending = endingData as EndingData;
export function unlockedThrough(save: Save): number {
  let n = 1;
  while (n < levels.length && save.completions?.[String(n)]) n += 1;
  return n;
}

export function validateCode(levelId: number, code: string): string | null {
  const lv = levelFor(levelId);
  const re = new RegExp(`^[${lv.digits.join("")}]+$`);
  if (code.length !== lv.length)
    return `请输入完整的${lv.length === 2 ? "两" : lv.length === 3 ? "三" : "四"}位密码。`;
  if (!re.test(code))
    return `密码只能使用 ${lv.digits.join("、")}。`;
  if (new Set(code).size !== lv.length)
    return `${lv.length === 2 ? "两" : lv.length === 3 ? "三" : "四"}位数字不能重复。`;
  return null;
}

export function validateSubmission(
  code: string,
  falseId: string,
  levelId = 1,
  restored = "",
  prior: Record<string, string> = {},
): string | null {
  const codeError = validateCode(levelId, code);
  if (codeError) return codeError;
  const lv = levelFor(levelId);
  if (!lv.clues.some((c) => c.id === falseId)) return "请选择一张假记录。";
  const finale = finaleFor(levelId);
  if (finale) {
    if (finale.type === "chain") {
      const missing = finale.slots.filter(
        (slot) => !(prior[slot.id] && prior[slot.id].length > 0),
      );
      if (missing.length > 0)
        return `终局还差一步：先完成第 ${missing.map((s) => s.id).join("、")} 关并复原它们的原文。`;
    }
    if (!finaleAnswer(finale, restored, prior))
      return restored && restored.length > 0
        ? finale.type === "number"
          ? `复原的数字需在 ${finale.min}—${finale.max} 之间。`
          : "复原的原文不完整或与前两关记录不一致，请按提示核对后再提交。"
        : "终局还差一步：复原被改写的原文。";
  }
  return null;
}
