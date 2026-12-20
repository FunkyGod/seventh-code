"""按 data/ladder.json 的难度契约重建十关题面。

做法：先定答案，再挑一组「只用真卡 + 每位不重复就能把答案逼到唯一」的真卡；
再让假卡由一条本就成立的条件就地改写而来（原件因此可复原，终局第三步能验算）。
筛掉单卡钉两位、真卡可删、驳回宽度不足、与真卡近重复（高阶关禁止）等捷径。
"""

import itertools
import json
import random
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

ORD = ["第一位", "第二位", "第三位", "第四位"]
SYM = {1: "圆点", 2: "双线", 3: "三角", 4: "方框", 5: "五角", 6: "六边"}
TITLES = {
    1: "入职测试",
    2: "失效门禁",
    3: "实验账本",
    4: "错位标签",
    5: "午夜值班",
    6: "三人证词",
    7: "第七码",
    8: "双重记录",
    9: "封存指令",
    10: "最后一份档案",
}


def load_ladder():
    ladder = json.loads((ROOT / "data/ladder.json").read_text(encoding="utf-8"))
    return {l["id"]: l for l in ladder["levels"]}


def truth(clue, code):
    op, args = clue["op"], clue["args"]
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
    raise AssertionError(op)


def key(clue):
    return (clue["op"], json.dumps(clue["args"], sort_keys=True))


def family(clue):
    op, args = clue["op"], clue["args"]
    if op in ("diff", "absdiff", "lt"):
        return (op, tuple(sorted(args[:2])))
    if op == "sum":
        return ("sum", tuple(sorted(args[0])) if isinstance(args[0], list) else (args[0],))
    return (op,)


# ---------- 文案 ----------

def pos_name(spec, i):
    names = spec.get("style", {}).get("positionNames")
    return names[i] if names else ORD[i]


def digit_word(spec, d):
    kind = spec.get("style", {}).get("digits", "numeral")
    if kind == "time":
        return f"{17 + d}:00"
    if kind == "symbol":
        return SYM.get(d, str(d))
    return str(d)


def clue_text(spec, clue):
    op, args = clue["op"], clue["args"]
    n = spec["length"]
    style = spec.get("style", {})
    P = lambda i: pos_name(spec, i)
    if op == "eq":
        if style.get("digits") == "time":
            return f"{P(args[0])}的读数停在 {digit_word(spec, args[1])}。"
        return f"{P(args[0])}是 {digit_word(spec, args[1])}。"
    if op == "sum":
        positions, total = args
        if isinstance(positions, list) and len(positions) == n:
            return f"全部数字之和为 {total}。"
        return f"{P(positions[0])}与{P(positions[1])}之和为 {total}。"
    if op == "lt":
        return f"{P(args[0])}小于{P(args[1])}。"
    if op == "diff":
        return f"{P(args[0])}比{P(args[1])}大 {args[2]}。"
    if op == "absdiff":
        return f"{P(args[0])}与{P(args[1])}的差的绝对值为 {args[2]}。"
    if op == "parity":
        return f"{P(args[0])}是{'偶' if args[1] == 0 else '奇'}数。"
    if op == "contains":
        if style.get("digits") == "symbol":
            return f"密码中含有{digit_word(spec, args[0])}。"
        return f"密码中包含 {args[0]}。"
    raise AssertionError(op)


def pool(spec):
    n, digits = spec["length"], spec["digits"]
    out = []
    for i in range(n):
        for d in digits:
            out.append({"op": "eq", "args": [i, d]})
        for p in (0, 1):
            out.append({"op": "parity", "args": [i, p]})
    for d in digits:
        out.append({"op": "contains", "args": [d]})
    for i, j in itertools.combinations(range(n), 2):
        out.append({"op": "lt", "args": [i, j]})
        out.append({"op": "lt", "args": [j, i]})
        for v in range(1, max(digits)):
            out.append({"op": "diff", "args": [i, j, v]})
            out.append({"op": "diff", "args": [j, i, v]})
            out.append({"op": "absdiff", "args": [i, j, v]})
        for v in range(min(digits) * 2, max(digits) * 2 + 1):
            out.append({"op": "sum", "args": [[i, j], v]})
    for v in range(sum(digits[:n]), sum(digits[-n:]) + 1):
        out.append({"op": "sum", "args": [list(range(n)), v]})
    return out


def mutations(spec, card, answer):
    """把一条对答案成立的条件就地改写，得到对答案不成立的假卡候选。"""
    op, args = card["op"], card["args"]
    out = []
    if op == "eq":
        for d in spec["digits"]:
            if d != args[1]:
                out.append({"op": "eq", "args": [args[0], d]})
    elif op == "contains":
        for d in spec["digits"]:
            if d != args[0]:
                out.append({"op": "contains", "args": [d]})
    elif op == "parity":
        out.append({"op": "parity", "args": [args[0], 1 - args[1]]})
    elif op in ("diff", "absdiff"):
        for delta in (1, -1, 2, -2):
            v = args[2] + delta
            if 1 <= v < max(spec["digits"]):
                out.append({"op": op, "args": [args[0], args[1], v]})
    elif op == "sum":
        for delta in (1, -1, 2, -2):
            out.append({"op": "sum", "args": [args[0], args[1] + delta]})
    elif op == "lt":
        out.append({"op": "lt", "args": [args[1], args[0]]})
    # 只留下对答案不成立的改写
    return [c for c in out if not truth(c, answer)]


# ---------- 位掩码工具 ----------

def pop(mask):
    return bin(mask).count("1")


def low_index(mask):
    return mask.bit_length() - 1


ALL = None


def intersect(masks):
    m = ALL
    for x in masks:
        m &= x
    return m


def force_of(masks, answer_bit):
    for k in range(len(masks) + 1):
        for combo in itertools.combinations(masks, k):
            m = intersect(combo)
            if pop(m) == 1 and (m & answer_bit):
                return k
    return len(masks)


def refute_of(lie_mask, true_masks):
    for k in range(len(true_masks) + 1):
        for combo in itertools.combinations(true_masks, k):
            if pop(intersect(combo) & lie_mask) == 0:
                return k
    return None


def pin_of(mask, codes, n):
    pinned = 0
    for pos in range(n):
        vals = {codes[i][pos] for i in range(len(codes)) if mask >> i & 1}
        if len(vals) == 1:
            pinned += 1
    return pinned


def skip_solutions(clue_masks):
    """逐张假设「它是唯一的假卡」，返回每张卡对应的候选密码下标。

    唯一解要求：最后一张（假卡）对应的集合恰为 {答案下标}，其余全部为空。
    """
    out = []
    for skip in range(len(clue_masks)):
        m = ALL
        for i, cm in enumerate(clue_masks):
            if i != skip:
                m &= cm
        m &= ~clue_masks[skip]
        out.append([i for i in range(m.bit_length()) if (m >> i) & 1])
    return out


# ---------- 搜索 ----------

def attempt(spec, codes, answer, rng, masks_of, truths, lies, allowed, anchors=()):
    """一次随机构造：
    随机抽 n_cards-1 张真卡（先按单卡钉位数过滤），要求它们的交正好只剩答案；
    anchors 是必须保留的真卡（第 10 关引用第 8、9 关复原原文），不参与随机抽取。
    """
    n = spec["length"]
    n_cards = spec["cards"]
    rules, req, forbid = spec["rules"], spec["require"], spec["forbid"]
    aidx = codes.index(answer)
    abut = 1 << aidx
    anchors = list(anchors)
    k = n_cards - 1 - len(anchors)

    if len(allowed) < k:
        return None

    # 先放入固定真卡，再逐张加卡；只在最后一张才允许「只剩答案」。
    picked, m = list(anchors), intersect([masks_of(a) for a in anchors]) if anchors else ALL
    if not (m & abut):
        return None
    for step in range(k):
        last = step == k - 1
        viable = [
            c
            for c in allowed
            if key(c) not in {key(x) for x in picked} and 0 < pop(m & masks_of(c)) < pop(m)
        ]
        if last:
            viable = [c for c in viable if pop(m & masks_of(c)) == 1 and (m & masks_of(c)) & abut]
        else:
            viable = [c for c in viable if pop(m & masks_of(c)) >= 2]
        if not viable:
            # 逐张逼近走不通时退回随机抽样，让后面的承重检查来兜底
            picked = list(anchors) + rng.sample(allowed, k)
            m = intersect([masks_of(c) for c in picked])
            break
        c = rng.choice(viable)
        picked.append(c)
        m &= masks_of(c)
    if len(picked) != k + len(anchors) or pop(m) != 1 or low_index(m) != aidx:
        return None

    if len({family(c) for c in picked}) < rules["minFamilies"]:
        return None

    tm = [masks_of(c) for c in picked]
    force = force_of(tm, abut)
    if force < rules["minForce"]:
        return None

    # 冗余卡
    redundant = 0
    for i in range(len(tm)):
        rest = [x for j, x in enumerate(tm) if j != i]
        mm = intersect(rest)
        if pop(mm) == 1 and low_index(mm) == aidx:
            redundant += 1
    if redundant > rules["maxRedundancy"]:
        return None

    # 5) 假卡：从一条成立的条件就地改写
    anchor_keys = {key(a) for a in anchors}
    false_source = spec.get("falseSource")
    pool_pairs = []
    for src in truths:
        if key(src) in anchor_keys:
            continue  # 复原原文本身必须是真卡，不能当伪证的改写来源
        if false_source and key(src) != key(false_source):
            continue  # 该关的伪证必须由指定原件改写而来，保证终局引用的是弱条件
        for mut in mutations(spec, src, answer):
            if key(mut) in {key(c) for c in picked}:
                continue
            pool_pairs.append((src, mut))
    rng.shuffle(pool_pairs)
    for src, mut in pool_pairs:
        if forbid.get("nearDuplicatePair") and any(family(mut) == family(c) for c in picked):
            continue
        if pin_of(masks_of(mut), codes, n) > rules["maxPin"]:
            continue
        lm = masks_of(mut)
        ref = refute_of(lm, tm)
        if ref is None or ref < rules["minRefute"]:
            continue
        cards = picked + [mut]
        all_masks = tm + [lm]
        sols = skip_solutions(all_masks)
        if sols[-1] != [aidx] or any(sols[i] for i in range(len(all_masks) - 1)):
            continue
        # 6) 需求项
        ops = {c["op"] for c in cards}
        if not set(req["ops"]).issubset(ops):
            continue
        op_count = {}
        for c in cards:
            op_count[c["op"]] = op_count.get(c["op"], 0) + 1
        if op_count.get("contains", 0) > rules["maxContains"]:
            continue
        if len(ops) < rules["minOps"]:
            continue
        if any(op_count.get(op, 0) < need for op, need in req.get("counts", {}).items()):
            continue
        # 同一对位次上的关系卡不超过 maxSamePair，避免整关只围绕一对数字
        def pos_set(c):
            if c["op"] == "sum":
                return tuple(sorted(c["args"][0])) if isinstance(c["args"][0], list) else ()
            if c["op"] in ("lt", "diff", "absdiff"):
                return tuple(sorted(c["args"][:2]))
            return ()
        for pair in itertools.combinations(range(n), 2):
            if sum(1 for c in cards if pos_set(c) == pair) > rules["maxSamePair"]:
                return None
        # 每个位次都至少被提到一次，避免某位只能靠排除猜出来
        mentioned = set()
        for c in cards:
            if c["op"] == "sum":
                mentioned.update(c["args"][0] if isinstance(c["args"][0], list) else c["args"][:1])
            elif c["op"] in ("eq", "parity", "lt"):
                mentioned.update(c["args"][:2] if c["op"] == "lt" else c["args"][:1])
            elif c["op"] in ("diff", "absdiff"):
                mentioned.update(c["args"][:2])
        if len(mentioned) != n:
            continue
        # 映射必须真的参与读题：本关若用时刻/符号写卡，至少有一张卡必须对照换算
        style = spec.get("style", {})
        if req.get("mapping") and style.get("digits") in ("time", "symbol"):
            marker = "eq" if style.get("digits") == "time" else "contains"
            if not any(c["op"] == marker for c in cards):
                continue
        clash = any(
            pop(masks_of(x) & masks_of(y)) == 0
            for x, y in itertools.combinations(cards, 2)
        )
        near = any(
            family(x) == family(y) and key(x) != key(y)
            for x, y in itertools.combinations(cards, 2)
        )
        total_sum = any(
            x["op"] == "sum" and isinstance(x["args"][0], list) and len(x["args"][0]) == n
            for x in cards
        )
        if req.get("clashPair") and not clash:
            continue
        if req.get("nearDuplicatePair") and not near:
            continue
        if forbid.get("nearDuplicatePair") and near:
            continue
        if req.get("totalSum") and not total_sum:
            continue
        # 评分只用来在合格候选里挑「更贴近契约下限、更不重复」的一组，
        # 避免同一契约下偶然挑到远高于下限的题面，把难度曲线挤出梯次。
        score = len({c["op"] for c in cards}) + (1 if clash else 0)
        if total_sum:
            score += 2 if req.get("totalSum") else -3
        if len([c for c in cards if c["op"] == "contains"]) > 1:
            score -= 2
        score -= 2 if ref > rules["minRefute"] + 1 else 0
        score -= 2 if force > rules["minForce"] + 2 else 0
        return {
            "answer": "".join(map(str, answer)),
            "picked": picked,
            "src": src,
            "lie": mut,
            "force": force,
            "refute": ref,
            "redundancy": redundant,
            "score": score,
        }
    return None


def answer_ok(answer, digits, length, tier, used=(), prev=None):
    if length >= 3 and all(abs(answer[i + 1] - answer[i]) == 1 for i in range(length - 1)):
        return False  # 连号密码会让玩家怀疑题目在开玩笑
    if tier >= 5 and max(answer) < max(digits) - 1:
        return False  # 高阶关要真的用到大数字
    if prev:
        o = tuple(int(ch) for ch in prev)
        if len(o) == len(answer) and o[:2] == answer[:2]:
            return False  # 与相邻一关的密码开头相同，玩家会以为在做同一题
    return True


def solve_level(spec, codes, trials, avoid=(), prev=None, anchors=()):
    global ALL
    ALL = (1 << len(codes)) - 1
    rng = random.Random(spec["id"] * 1009)
    full = pool(spec)
    cache = {}

    def masks_of(card):
        k = key(card)
        if k not in cache:
            m = 0
            for idx, code in enumerate(codes):
                if truth(card, code):
                    m |= 1 << idx
            cache[k] = m
        return cache[k]

    pin_cache = {}
    def pin_cached(card):
        k2 = key(card)
        if k2 not in pin_cache:
            pin_cache[k2] = pin_of(masks_of(card), codes, spec["length"])
        return pin_cache[k2]

    answers = [tuple(c) for c in itertools.permutations(spec["digits"], spec["length"])]
    answers.sort(key=lambda a: (sum(a), a))
    best = None
    for answer in answers:
        if "".join(map(str, answer)) in avoid:
            continue
        if not answer_ok(answer, spec["digits"], spec["length"], spec["tier"], prev=prev):
            continue
        must = spec.get("answerMust") or []
        if any(not truth(m, answer) for m in must):
            continue
        if spec.get("falseSource") and not truth(spec["falseSource"], answer):
            continue
        if any(not truth(a, answer) for a in anchors):
            continue  # 引用卡必须对答案成立
        truths = [c for c in full if truth(c, answer)]
        lies = [c for c in full if not truth(c, answer)]
        if len(truths) < spec["cards"] - 1 - len(anchors):
            continue
        allowed = [c for c in truths if pin_cached(c) <= spec["rules"]["maxPin"]]
        for _ in range(trials):
            got = attempt(spec, codes, answer, rng, masks_of, truths, lies, allowed, anchors=anchors)
            if got and (best is None or got["score"] > best["score"]):
                best = got
                if best["score"] >= 13:
                    return best
    return best


def build(trials=300, only=None):
    ladder = load_ladder()
    design = []
    report = []
    if only:
        existing = json.loads((ROOT / "data/levels.json").read_text(encoding="utf-8"))["levels"]
        design = [lv for lv in existing if lv["id"] not in only]
        report = [
            {"id": lv["id"], "answer": lv["answer"]}
            for lv in existing
            if lv["id"] not in only
        ]
    for lid in range(1, 11):
        if only and lid not in only:
            continue
        spec = ladder[lid]
        codes = [tuple(c) for c in itertools.permutations(spec["digits"], spec["length"])]
        anchors = []
        if lid == 10:
            # 终局题面必须真的引用第 8、9 关复原出的原文；
            # 这两张卡固定为真，答案必须同时满足它们。
            for src_id in (8, 9):
                prev_lv = next(lv for lv in design if lv["id"] == src_id)
                original = prev_lv["original"]
                anchors.append(
                    {"op": original["op"], "args": original["args"], "ref": src_id}
                )
                assert clue_text(spec, anchors[-1]) == original["text"], (
                    f"第 10 关无法逐字引用第 {src_id} 关原文"
                )
        best = solve_level(
            spec, codes, trials,
            avoid={r["answer"] for r in report},
            prev=report[-1]["answer"] if report else None,
            anchors=anchors,
        )
        if best is None:
            raise SystemExit(f"第 {lid} 关没有找到满足契约的题面，需要调 data/ladder.json")
        cards = best["picked"] + [best["lie"]]
        rng = random.Random(lid * 77)
        rng.shuffle(cards)
        ids = "ABCDEFGH"
        clues = [
            {
                "text": clue_text(spec, c),
                "op": c["op"],
                "args": c["args"],
                "id": ids[i],
                **(({"ref": c["ref"]}) if c.get("ref") else {}),
            }
            for i, c in enumerate(cards)
        ]
        false_id = next(x["id"] for x, c in zip(clues, cards) if c is best["lie"])
        design.append(
            {
                "id": lid,
                "title": TITLES[lid],
                "digits": spec["digits"],
                "length": spec["length"],
                "allow_repeat": False,
                "false_count": 1,
                "clues": clues,
                "answer": best["answer"],
                "false_clue": false_id,
                "original": {
                    "op": best["src"]["op"],
                    "args": best["src"]["args"],
                    "text": clue_text(spec, best["src"]),
                },
                **(({"refs": [a["ref"] for a in anchors]}) if anchors else {}),
            }
        )
        report.append(
            {
                "id": lid,
                "answer": best["answer"],
                "false": false_id,
                "force": best["force"],
                "refute": best["refute"],
                "redundancy": best["redundancy"],
                "original": clue_text(spec, best["src"]),
                "forged": clue_text(spec, best["lie"]),
                "clues": [f"{c['id']} {c['text']}" for c in clues],
            }
        )
        print(
            f"{lid:02d} {TITLES[lid]} 答案 {best['answer']} 假卡 {false_id} "
            f"force={best['force']} refute={best['refute']} 冗余={best['redundancy']} score={best['score']}"
            + (f" 引用={[a['ref'] for a in anchors]}" if anchors else "")
        )
        for c in clues:
            print(f"   {c['id']} {c['text']}")

    if only:
        design.sort(key=lambda lv: lv["id"])
        (ROOT / "data/levels.json").write_text(
            json.dumps({"schema_version": 1, "levels": design}, ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8",
        )
        (ROOT / "data/_build_report.json").write_text(
            json.dumps({"levels": report}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
        )
        return
    (ROOT / "data/levels.json").write_text(
        json.dumps({"schema_version": 1, "levels": design}, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    (ROOT / "data/_build_report.json").write_text(
        json.dumps({"levels": report}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )


if __name__ == "__main__":
    import sys

    only = [int(x) for x in sys.argv[1:]] or None
    build(only=only)
