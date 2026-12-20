import { test, expect } from "@playwright/test";
import { hintGateFor, ladderFor, ladderLevels, levels } from "../src/game";

function permutations(n: number, k: number) {
  let total = 1;
  for (let i = 0; i < k; i += 1) total *= n - i;
  return total;
}

test("十关的难度契约逐关加码，不允许倒挂", () => {
  expect(ladderLevels).toHaveLength(10);
  expect(ladderLevels.map((l) => l.tier)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);

  for (const [index, level] of levels.entries()) {
    const contract = ladderFor(level.id);
    expect(contract.id).toBe(level.id);
    expect(contract.cards).toBe(level.clues.length);
    expect(contract.length).toBe(level.length);
    expect(contract.digits).toEqual(level.digits);
    expect(contract.action.trim().length).toBeGreaterThan(0);
  }

  const pins = ladderLevels.map((l) => l.rules.maxPin);
  const refutes = ladderLevels.map((l) => l.rules.minRefute);
  const cards = ladderLevels.map((l) => l.cards);
  const spaces = ladderLevels.map((_, i) =>
    permutations(levels[i].digits.length, levels[i].length),
  );

  for (let i = 1; i < 10; i += 1) {
    expect(pins[i], `第 ${i + 1} 关的单卡钉位上限不得放宽`).toBeLessThanOrEqual(pins[i - 1]);
    expect(refutes[i], `第 ${i + 1} 关的驳回宽度不得下降`).toBeGreaterThanOrEqual(refutes[i - 1]);
    expect(cards[i], `第 ${i + 1} 关的卡数不得减少`).toBeGreaterThanOrEqual(cards[i - 1]);
    expect(spaces[i], `第 ${i + 1} 关的解空间不得缩小`).toBeGreaterThanOrEqual(spaces[i - 1]);
  }

  // 三条硬门槛：高阶关没有单卡捷径，伪证驳回要联用三张以上真卡
  expect(Math.max(...pins.slice(7))).toBe(0);
  expect(Math.min(...refutes.slice(7))).toBeGreaterThanOrEqual(3);
  expect(Math.max(...cards)).toBe(8);
});

test("提示门槛按段收紧，且与关卡数据同源", () => {
  for (const level of levels) {
    const gate = ladderFor(level.id).hintGate;
    expect(hintGateFor(level.id, 1)).toBe(0);
    expect(hintGateFor(level.id, 2)).toBe(gate.h2);
    expect(hintGateFor(level.id, 3)).toBe(gate.h3);
    expect(gate.h2).toBeLessThanOrEqual(gate.h3);
  }
  expect(hintGateFor(1, 3)).toBe(0);
  expect(hintGateFor(5, 2)).toBeGreaterThan(0);
  expect(hintGateFor(10, 3)).toBeGreaterThanOrEqual(hintGateFor(7, 3));
});
