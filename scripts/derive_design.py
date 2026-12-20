"""从 levels.json + ladder.json 派生文案、终局、文档与验证结果。

唯一事实源：
- data/levels.json：题面、答案、假卡、原件（build_levels.py 生成）
- data/ladder.json：难度契约、提示门槛、目标分钟

本脚本只做派生，不改题面：
1. content.json：重算提示与原件转录，删掉与 levels.json 重复的题面字段；
2. finale.json：08/09 的复原形态、10 的候选池与正确归档；
3. docs/03 十关单（转调 render_docs）、docs/05 每关原件转录行；
4. 最后运行 verify_design.py，刷新 docs/验证结果.txt。
"""

import itertools
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

from difficulty import truth  # noqa: E402

CONTENT_KEEP = [
    "id", "title", "lead", "presentation", "hook",
    "originalDoc", "unlock", "narrationLabel", "narrationTone",
    "verdictLabel", "verdict",
]
ORD = ["第一位", "第二位", "第三位", "第四位"]


def load(path):
    return json.loads((ROOT / path).read_text(encoding="utf-8"))


def masks(level):
    codes = [tuple(c) for c in itertools.permutations(level["digits"], level["length"])]
    mask = {
        c["id"]: sum(1 << i for i, code in enumerate(codes) if truth(c, code))
        for c in level["clues"]
    }
    answer = tuple(int(ch) for ch in level["answer"])
    return codes, mask, 1 << codes.index(answer)


def pop(m):
    return bin(m).count("1")


def inter(ms):
    out = None
    for m in ms:
        out = m if out is None else out & m
    return out if out is not None else 0


def minimal_subset(items, masks_, target, limit=4):
    """最少几张卡联用能满足条件；返回 (ids, mask)。"""
    for size in range(1, limit + 1):
        for combo in itertools.combinations(items, size):
            m = inter([masks_[c["id"]] for c in combo])
            if target == "pin":
                if pop(m) == 1 and (m & masks_["__answer"]):
                    return [c["id"] for c in combo], m
            elif pop(m & masks_["__lie"]) == 0:
                return [c["id"] for c in combo], m
    return [], 0


def build_hints(level):
    codes, mask, answer_bit = masks(level)
    mask["__answer"] = answer_bit
    false = next(c for c in level["clues"] if c["id"] == level["false_clue"])
    mask["__lie"] = mask[false["id"]] & ~answer_bit
    true_cards = [c for c in level["clues"] if c["id"] != false["id"]]

    clash = None
    for other in true_cards:
        if pop(mask[false["id"]] & mask[other["id"]]) == 0:
            clash = other
            break
    force_ids, _ = minimal_subset(true_cards, mask, "pin", limit=len(true_cards))
    refute_ids, _ = minimal_subset(true_cards, mask, "refute", limit=len(true_cards))
    order = lambda ids: "、".join(ids)

    if clash:
        h1 = (
            f"先看 {false['id']}（{false['text']}）和 {clash['id']}（{clash['text']}）："
            f"两者不可能同时成立，必有一张是假。先假定 {false['id']} 为真，"
            "检查其余记录能否同时成立。"
        )
    else:
        h1 = (
            f"先别急着判定 {false['id']}：把 {order(force_ids)} 这几张真卡同时当真，"
            "密码会被压到唯一一组，再回头检查那张被改写的记录。"
        )

    if refute_ids:
        if len(refute_ids) == 1:
            h2 = (
                f"{refute_ids[0]} 单独就能否决 {false['id']}（{false['text']}），"
                f"所以假记录只能是 {false['id']}。用其余记录收束密码。"
            )
        else:
            h2 = (
                f"把 {order(refute_ids)} 同时当真时，{false['id']}（{false['text']}）"
                "没有合法密码；假记录只能是它。再用剩下几张把密码压到唯一。"
            )
    else:
        h2 = f"用 {order(force_ids)} 联立，先把密码压到一组；再看 {false['id']} 是否与它们冲突。"

    h3 = (
        f"密码是 {level['answer']}，假记录是 {false['id']}。"
        f"假设 {false['id']} 为真、其余卡全真时，找不到任何合法密码；"
        f"反过来其余卡为真时唯一解就是 {level['answer']}。"
        f"原件写的是“{level['original']['text']}”。"
    )
    return [h1, h2, h3]


def check_original(level):
    answer = tuple(int(ch) for ch in level["answer"])
    false = next(c for c in level["clues"] if c["id"] == level["false_clue"])
    original = level["original"]
    assert original["op"] == false["op"], f"L{level['id']}: 原件与假卡不是同一种改写"
    assert truth(original, answer), f"L{level['id']}: 原件对答案不成立"
    assert not truth(false, answer), f"L{level['id']}: 假卡对答案成立"
    assert original["text"] != false["text"], f"L{level['id']}: 原件与假卡文字相同"
    # 「同 op 最近成立改写」：位置不变，只有数值/方向被改，且改动幅度不超过 2
    oa, fa = original["args"], false["args"]
    if original["op"] == "lt":
        assert oa == fa[::-1], f"L{level['id']}: 原件与假卡不是反向关系"
    elif original["op"] in ("diff", "absdiff"):
        assert oa[:2] == fa[:2], f"L{level['id']}: 原件改动换了位次"
        assert 0 < abs(oa[2] - fa[2]) <= 2, f"L{level['id']}: 原件改动幅度过大"
    elif original["op"] == "sum":
        assert oa[0] == fa[0], f"L{level['id']}: 原件改动换了位次"
        assert 0 < abs(oa[1] - fa[1]) <= 2, f"L{level['id']}: 原件改动幅度过大"
    elif original["op"] in ("eq", "contains", "parity"):
        assert oa[:-1] == fa[:-1] if original["op"] != "contains" else True
        assert oa[-1] != fa[-1], f"L{level['id']}: 原件与假卡没有数值差异"


def pair_groups(level, original):
    """08 双源拼接：纸面选位置，设备日志选关系词。"""
    false = next(c for c in level["clues"] if c["id"] == level["false_clue"])
    a, b = original["args"][:2]
    paper_positions = [a] + [p for p in range(level["length"]) if p != a][:2]
    letters = "ABC"
    paper_ids = {p: letters[i] for i, p in enumerate(paper_positions)}
    paper = [
        {"id": letters[i], "text": ORD[p]} for i, p in enumerate(paper_positions)
    ]
    relations = [
        f"小于{ORD[b]}", f"大于{ORD[b]}", f"与{ORD[b]}相差 1",
    ]
    device = [{"id": letters[i], "text": t} for i, t in enumerate(relations)]
    return {
        "id": level["id"],
        "type": "pair",
        "prompt": "纸面记录与设备日志各留半句：拼出被改写前的完整条件",
        "template": "{paper}{device}。",
        "groups": [
            {"id": "paper", "label": "纸面记录", "options": paper},
            {"id": "device", "label": "设备日志", "options": device},
        ],
        "correct": {"paper": paper_ids[a], "device": "A"},
        "answerText": original["text"],
    }


def number_finale(level, original):
    """09 数值补录：从原件文案里抽出一个数字空位。"""
    op, args = original["op"], original["args"]
    if op == "sum":
        positions, value = args
        label = "全部数字" if len(positions) == level["length"] else (
            f"{ORD[positions[0]]}与{ORD[positions[1]]}"
        )
        template = f"{label}之和为 {{n}}。"
    elif op in ("diff", "absdiff"):
        i, j, value = args
        if op == "diff":
            template = f"{ORD[i]}比{ORD[j]}大 {{n}}。"
        else:
            template = f"{ORD[i]}与{ORD[j]}的差的绝对值为 {{n}}。"
    elif op == "eq":
        i, value = args
        template = f"{ORD[i]}是 {{n}}。"
    else:
        raise SystemExit(f"L{level['id']}: 无法从 {op} 原件生成数值补录")
    return {
        "id": level["id"],
        "type": "number",
        "prompt": "补录被改写的数字：封存指令只留下一个空位",
        "template": template,
        "fieldLabel": "被改写的数字",
        "correct": str(value),
        "min": 1,
        "max": max(level["digits"]) * 2,
        "answerText": original["text"],
    }


def chain_finale(l8, l9):
    false8 = next(c for c in l8["clues"] if c["id"] == l8["false_clue"])
    false9 = next(c for c in l9["clues"] if c["id"] == l9["false_clue"])
    return {
        "id": 10,
        "type": "chain",
        "prompt": "终局归档：从候选原文里，认出 08、09 各自被复原的那一句",
        "candidates": [
            {"id": "A", "text": l8["original"]["text"]},
            {"id": "B", "text": false8["text"]},
            {"id": "C", "text": l9["original"]["text"]},
            {"id": "D", "text": false9["text"]},
        ],
        "slots": [
            {"id": "8", "label": "08 双重记录 · 原件"},
            {"id": "9", "label": "09 封存指令 · 原件"},
        ],
        "correct": {"8": "A", "9": "C"},
        "answerText": f"08 {l8['original']['text']}／09 {l9['original']['text']}",
    }


def write_content(levels):
    old = {c["id"]: c for c in load("data/content.json")["levels"]}
    levels_out = []
    for level in levels:
        base = {k: old[level["id"]].get(k, "") for k in CONTENT_KEEP}
        base["hints"] = build_hints(level)
        base["originalClue"] = level["false_clue"]
        base["originalText"] = level["original"]["text"]
        levels_out.append(base)
    (ROOT / "data/content.json").write_text(
        json.dumps({"levels": levels_out}, ensure_ascii=False, indent=1) + "\n",
        encoding="utf-8",
    )


def write_finale(levels):
    l8, l9 = levels[7], levels[8]
    data = {"levels": [pair_groups(l8, l8["original"]), number_finale(l9, l9["original"]), chain_finale(l8, l9)]}
    (ROOT / "data/finale.json").write_text(
        json.dumps(data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8"
    )


def write_story_originals(levels):
    path = ROOT / "docs/05-故事与关卡文案.md"
    text = path.read_text(encoding="utf-8")
    text = re.sub(r"\n本关原件转录：[^\n]*\n", "\n", text)
    parts = re.split(r"(### \d{2} [^\n]*\n)", text)
    out = [parts[0]]
    by_id = {level["id"]: level for level in levels}
    for i in range(1, len(parts), 2):
        heading, body = parts[i], parts[i + 1]
        lid = int(re.match(r"### (\d{2})", heading).group(1))
        line = f"\n本关原件转录：**{by_id[lid]['original']['text']}**\n"
        main_body, sep, tail = body.partition("\n## ")
        out += [heading, main_body.rstrip("\n") + "\n" + line]
        if sep:
            out += [sep + tail]
    path.write_text("".join(out), encoding="utf-8")


def main():
    levels = load("data/levels.json")["levels"]
    for level in levels:
        check_original(level)
    write_content(levels)
    write_finale(levels)
    write_story_originals(levels)
    import render_docs
    import verify_design

    render_docs.main()
    verify_design.main()


if __name__ == "__main__":
    main()
