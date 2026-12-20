"""难度度量：把十关题面换算成可复核的客观指标，供设计、验证与测试共用。

指标定义（数值只由 data/levels.json 与 data/ladder.json 决定）：

- space    解空间：数字域内不重复的全排列数量。只是工作量上界，不当难度。
- force    强制子集：只用真卡（不含假卡）+ 每位不重复，最少几张卡能把答案逼到唯一。
           force 等于真卡数 ⇔ 每张真卡都在承重。1—2 张即「一张卡送答案」。
- refute   伪证驳回宽度：最少几张真卡联用才能把假卡证成矛盾。1 表示一张卡就能否决它。
- pin      单卡钉位数：某张卡为真时，它独自能锁死的位次数。2 以上等于白送答案。
- redundancy 冗余卡：删掉后题面仍唯一为真的真卡数量（≈真卡数 − force）。
- score    D 合成分 0—100，只用于排序、回归与文档对照，不代表玩家体感。

D 的权重写死在下面，改权重等于改难度判定口径，必须同步 docs/10-难度梯次.md。
"""

import itertools
import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def load():
    ladder = json.loads((ROOT / "data/ladder.json").read_text(encoding="utf-8"))
    levels = json.loads((ROOT / "data/levels.json").read_text(encoding="utf-8"))
    return {l["id"]: l for l in ladder["levels"]}, levels["levels"]


def truth(clue, code):
    args = clue["args"]
    op = clue["op"]
    if op == "eq":
        return code[args[0]] == args[1]
    if op == "sum":
        return sum(code[i] for i in args[0]) == args[1]
    if op == "lt":
        return code[args[0]] < code[args[1]]
    if op == "diff":
        return code[args[0]] == code[args[1]] + args[2]
    if op == "absdiff":
        return abs(code[args[0]] - code[args[1]]) == args[2]
    if op == "parity":
        return code[args[0]] % 2 == args[1]
    if op == "contains":
        return args[0] in code
    raise AssertionError(f"Unknown operation {op}")


def codes_for(level):
    return [tuple(c) for c in itertools.permutations(level["digits"], level["length"])]


def survivors(clues, codes):
    return {c for c in codes if all(truth(r, c) for r in clues)}


def pin_of(level, clue, codes):
    live = [c for c in codes if truth(clue, c)]
    if not live:
        return level["length"]
    return sum(
        1 for pos in range(level["length"])
        if len({c[pos] for c in live}) == 1
    )


def family(clue):
    args = clue["args"]
    op = clue["op"]
    if op in ("diff", "absdiff", "lt"):
        return (op, tuple(sorted(args[:2])))
    if op == "sum":
        return ("sum", tuple(sorted(args[0])) if isinstance(args[0], list) else ())
    return (op,)


def pos_set(clue):
    args = clue["args"]
    op = clue["op"]
    if op == "sum":
        return tuple(sorted(args[0])) if isinstance(args[0], list) else ()
    if op in ("lt", "diff", "absdiff"):
        return tuple(sorted(args[:2]))
    return ()


def measure(level):
    codes = codes_for(level)
    clues = level["clues"]
    answer = tuple(int(ch) for ch in level["answer"])
    false_id = level["false_clue"]
    true_cards = [c for c in clues if c["id"] != false_id]
    lie = next(c for c in clues if c["id"] == false_id)

    space = len(codes)
    force = None
    for k in range(len(true_cards) + 1):
        for subset in itertools.combinations(true_cards, k):
            live = survivors(subset, codes)
            if len(live) == 1 and next(iter(live)) == answer:
                force = k
                break
        if force is not None:
            break

    pin = max(pin_of(level, c, codes) for c in clues)

    refute = None
    lie_live = [c for c in codes if truth(lie, c)]
    for k in range(len(true_cards) + 1):
        for subset in itertools.combinations(true_cards, k):
            if not survivors(subset, lie_live):
                refute = k
                break
        if refute is not None:
            break

    redundant = sum(
        1
        for card in true_cards
        if len(survivors([c for c in true_cards if c is not card], codes)) == 1
    )

    lie_family = family(lie)
    near_duplicate = any(
        family(c) == lie_family and c["op"] == lie["op"] and pos_set(c) == pos_set(lie)
        for c in true_cards
    )
    clash = any(
        not survivors([a, b], codes)
        for a, b in itertools.combinations(clues, 2)
    )
    total_sum = any(
        r["op"] == "sum" and isinstance(r["args"][0], list) and len(r["args"][0]) == level["length"]
        for r in clues
    )
    lt_cards = sum(1 for r in clues if r["op"] == "lt")
    sum_cards = sum(1 for r in clues if r["op"] == "sum")
    contains_cards = sum(1 for r in clues if r["op"] == "contains")
    ops = sorted({c["op"] for c in clues})
    families = len({family(c) for c in clues})
    max_same_pair = max(
        (sum(1 for c in clues if pos_set(c) == pair) for pair in itertools.combinations(range(level["length"]), 2)),
        default=0,
    )

    # D：结构性合成分，六项权重固定
    s = min(1.0, math.log10(space + 1) / 2.557)          # 空间
    q = min(1.0, (refute or 0) / 6.0)                     # 驳回宽度
    load = min(1.0, max(0.0, (len(clues) - 4) / 4.0))      # 阅读量
    fam = min(1.0, families / 6.0)                         # 条件类型广度
    p = {0: 1.0, 1: 0.6, 2: 0.2}.get(pin, 0.0)             # 单卡钉位越少越好
    f = (force - 1) / max(1, len(clues) - 2)               # 强制子集
    score = round(100 * (0.15 * s + 0.20 * q + 0.15 * load + 0.10 * fam + 0.15 * p + 0.10 * f), 1)

    return {
        "id": level["id"],
        "space": space,
        "force": force,
        "refute": refute,
        "pin": pin,
        "redundancy": redundant,
        "score": score,
        "ops": ops,
        "clash": clash,
        "nearDuplicate": near_duplicate,
        "totalSum": total_sum,
        "ltCards": lt_cards,
        "sumCards": sum_cards,
        "containsCards": contains_cards,
        "families": families,
        "maxSamePair": max_same_pair,
        "cards": len(clues),
    }


def contract_violations(level, contract, metrics):
    rules, req, forbid = contract["rules"], contract["require"], contract["forbid"]
    bad = []
    if level["length"] != contract["length"]:
        bad.append(f"位数 {level['length']}≠{contract['length']}")
    if level["digits"] != contract["digits"]:
        bad.append(f"数字域 {level['digits']}≠{contract['digits']}")
    if len(level["clues"]) != contract["cards"]:
        bad.append(f"卡数 {len(level['clues'])}≠{contract['cards']}")
    if level["false_count"] != 1 or level["allow_repeat"] is not False:
        bad.append("必须恰好一假、每位不重复")
    if metrics["pin"] > rules["maxPin"]:
        bad.append(f"R1 单卡钉位数 {metrics['pin']}>{rules['maxPin']}")
    if metrics["force"] < rules["minForce"]:
        bad.append(f"R3 强制子集 {metrics['force']}<{rules['minForce']}")
    if (metrics["refute"] or 0) < rules["minRefute"]:
        bad.append(f"R2 驳回宽度 {metrics['refute']}<{rules['minRefute']}")
    if metrics["redundancy"] > rules["maxRedundancy"]:
        bad.append(f"R4 冗余卡 {metrics['redundancy']}>{rules['maxRedundancy']}")
    if metrics["families"] < rules["minFamilies"]:
        bad.append(f"条件族 {metrics['families']}<{rules['minFamilies']}")
    if len(metrics["ops"]) < rules["minOps"]:
        bad.append(f"条件类型 {len(metrics['ops'])}<{rules['minOps']}")
    if metrics["containsCards"] > rules["maxContains"]:
        bad.append(f"「包含」卡 {metrics['containsCards']}>{rules['maxContains']}")
    if metrics["space"] < rules.get("minSpace", 0):
        bad.append(f"R0 解空间 {metrics['space']}<{rules['minSpace']}")
    if metrics["maxSamePair"] > rules["maxSamePair"]:
        bad.append(f"同一对位次关系卡 {metrics['maxSamePair']}>{rules['maxSamePair']}")
    for op in req["ops"]:
        if op not in metrics["ops"]:
            bad.append(f"缺条件类型 {op}")
    for op, need in req.get("counts", {}).items():
        got = {"sum": metrics["sumCards"], "lt": metrics["ltCards"], "contains": metrics["containsCards"]}.get(
            op, metrics["ops"].count(op)
        )
        if got < need:
            bad.append(f"{op} 卡 {got}<{need}")
    if req["clashPair"] and not metrics["clash"]:
        bad.append("缺对冲卡对")
    if req["nearDuplicatePair"] and not metrics["nearDuplicate"]:
        bad.append("缺近重复卡对")
    if forbid["nearDuplicatePair"] and metrics["nearDuplicate"]:
        bad.append("假卡与真卡近重复（可被直接对比）")
    if req["totalSum"] and not metrics["totalSum"]:
        bad.append("缺总和卡")
    style = contract.get("style", {})
    if req["mapping"] and style.get("digits") not in (None, "numeral"):
        marker = "eq" if style["digits"] == "time" else "contains"
        if not any(c["op"] == marker for c in level["clues"]):
            bad.append(f"映射未参与读题（缺 {marker} 卡）")
    return bad


def table():
    ladder, levels = load()
    rows = []
    for level in levels:
        m = measure(level)
        rows.append((m, contract_violations(level, ladder[level["id"]], m)))
    return rows


def report():
    rows = table()
    lines = [
        "DIFFICULTY CURVE",
        f"{'关':>3} {'空间':>5} {'强制':>4} {'驳回':>4} {'钉位':>4} {'冗余':>4} {'D':>5}  契约",
        "-" * 74,
    ]
    for m, bad in rows:
        status = "OK" if not bad else "；".join(bad)
        lines.append(
            f"{m['id']:>3} {m['space']:>5} {m['force']:>4} {m['refute']:>4} {m['pin']:>4} "
            f"{m['redundancy']:>4} {m['score']:>5}  {status}"
        )
    scores = [m["score"] for m, _ in rows]
    lines.append("-" * 74)
    lines.append(f"D 曲线：{' → '.join(str(s) for s in scores)}")
    drops = [
        f"{rows[i][0]['id']}→{rows[i + 1][0]['id']}"
        for i in range(len(rows) - 1)
        if scores[i + 1] < scores[i]
    ]
    lines.append(f"倒挂：{'、'.join(drops) if drops else '无'}")
    return "\n".join(lines)


if __name__ == "__main__":
    print(report())
