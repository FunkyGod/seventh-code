"""Design-time helper: produce deterministic puzzle drafts, never run by the game."""
import itertools
import json
import random
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def evaluate(rule, code):
    op, args = rule["op"], rule["args"]
    if op == "eq": return code[args[0]] == args[1]
    if op == "sum": return sum(code[i] for i in args[0]) == args[1]
    if op == "lt": return code[args[0]] < code[args[1]]
    if op == "diff": return code[args[0]] - code[args[1]] == args[2]
    if op == "parity": return code[args[0]] % 2 == args[1]
    if op == "contains": return args[0] in code
    if op == "absdiff": return abs(code[args[0]] - code[args[1]]) == args[2]
    raise ValueError(op)


def pool_for(n, digits, exact):
    pool = []
    def add(text, op, args): pool.append({"text": text, "op": op, "args": args})
    pos = ["第一位", "第二位", "第三位", "第四位"]
    for i in range(n):
        if exact:
            for d in digits: add(f"{pos[i]}是 {d}。", "eq", [i, d])
        for p in (0, 1): add(f"{pos[i]}是{'偶' if p == 0 else '奇'}数。", "parity", [i, p])
    for d in digits: add(f"密码中包含 {d}。", "contains", [d])
    for i, j in itertools.combinations(range(n), 2):
        add(f"{pos[i]}小于{pos[j]}。", "lt", [i, j])
        add(f"{pos[j]}小于{pos[i]}。", "lt", [j, i])
        for v in range(1, max(digits)):
            add(f"{pos[i]}比{pos[j]}大 {v}。", "diff", [i, j, v])
            add(f"{pos[j]}比{pos[i]}大 {v}。", "diff", [j, i, v])
            add(f"{pos[i]}与{pos[j]}的差的绝对值为 {v}。", "absdiff", [i, j, v])
        for v in range(3, 2 * max(digits)):
            add(f"{pos[i]}与{pos[j]}之和为 {v}。", "sum", [[i, j], v])
    for v in range(sum(digits[:n]), sum(digits[-n:]) + 1):
        add(f"全部数字之和为 {v}。", "sum", [list(range(n)), v])
    return pool


def generate():
    specs = [
        ("入职测试", [1, 2, 3], (1, 3), 4),
        ("失效门禁", [1, 2, 3, 4], (2, 4, 1), 5),
        ("实验账本", [1, 2, 3, 4, 5], (3, 1, 5), 5),
        ("错位标签", [1, 2, 3, 4, 5], (4, 2, 5), 5),
        ("午夜值班", [1, 2, 3, 4, 5, 6], (2, 5, 3), 6),
        ("三人证词", [1, 2, 3, 4, 5, 6], (6, 3, 1), 6),
        ("第七码", [1, 2, 3, 4, 5, 6], (4, 1, 6), 6),
        ("双重记录", [1, 2, 3, 4, 5, 6], (3, 6, 2, 5), 7),
        ("封存指令", [1, 2, 3, 4, 5, 6], (5, 2, 6, 1), 7),
        ("最后一份档案", [1, 2, 3, 4, 5, 6], (6, 1, 4, 3), 7),
    ]
    levels = []
    for number, (title, digits, target, count) in enumerate(specs, 1):
        candidates = list(itertools.permutations(digits, len(target)))
        pool = pool_for(len(target), digits, number <= 2)
        truths = [r for r in pool if evaluate(r, target)]
        lies = [r for r in pool if not evaluate(r, target)]
        rng = random.Random(1000 + number)
        if number == 1:
            rules = [
                {"text": "第一位是 1。", "op": "eq", "args": [0, 1]},
                {"text": "第二位是 2。", "op": "eq", "args": [1, 2]},
                {"text": "全部数字之和为 4。", "op": "sum", "args": [[0, 1], 4]},
                {"text": "密码中包含 3。", "op": "contains", "args": [3]},
            ]
        else:
            for attempt in range(20000):
                rules = rng.sample(truths, count - 1) + [rng.choice(lies)]
                # Avoid identical positional focus and keep at least three rule types.
                if len({r["op"] for r in rules}) < 3: continue
                if number >= 5:
                    def family(r):
                        if r["op"] in ("diff", "absdiff", "lt"):
                            return ("relation", tuple(sorted(r["args"][:2])))
                        if r["op"] == "sum": return ("sum", tuple(r["args"][0]))
                        return (r["op"], str(r["args"]))
                    if len({family(r) for r in rules}) != len(rules): continue
                solutions = [c for c in candidates if sum(not evaluate(r, c) for r in rules) == 1]
                if solutions == [target]:
                    rng.shuffle(rules)
                    break
            else: raise RuntimeError(f"No design found: {number}")
        for label, rule in zip("ABCDEFG", rules): rule["id"] = label
        false_id = next(r["id"] for r in rules if not evaluate(r, target))
        levels.append({"id": number, "title": title, "digits": digits,
                       "length": len(target), "allow_repeat": False,
                       "false_count": 1, "clues": rules,
                       "answer": "".join(map(str, target)), "false_clue": false_id})
    out = ROOT / "data" / "levels.json"
    out.parent.mkdir(exist_ok=True)
    out.write_text(json.dumps({"schema_version": 1, "levels": levels}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    for level in levels:
        print(f"{level['id']:02d} {level['title']} / {level['answer']} / false {level['false_clue']}")
        for r in level["clues"]: print(f"  {r['id']} {r['text']}")


if __name__ == "__main__": generate()
