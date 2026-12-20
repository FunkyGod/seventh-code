"""Validate presentation packs for levels 2-10 against the shipped puzzle data.

Usage: python scripts/validate_pack.py data/packs/<file>.json
"""
import json
import sys
import io
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ALLOWED_PAPER = {"typed", "grid", "card", "photo", "clip", "ledger"}
ALLOWED_SCRAP = {"photo", "memo", "clip"}


def fail(msg):
    print("FAIL:", msg)
    raise SystemExit(1)


ORD = ["第一位", "第二位", "第三位", "第四位"]
POS_INDEX = {name: i for i, name in enumerate(ORD)}


def parse_condition(text, n=4):
    """把玩家可读条件解析回 (op, args)，用于反查映射是否一致。"""
    t = text.strip().rstrip("。")
    if m := re.fullmatch(r"密码中包含 ?(\d+)", t):
        return "contains", [int(m.group(1))]
    if m := re.fullmatch(r"密码中含?有? ?(\d+)", t):
        return "contains", [int(m.group(1))]
    if m := re.fullmatch(r"(.+)是(奇|偶)数", t):
        return "parity", [POS_INDEX[m.group(1)], 1 if m.group(2) == "奇" else 0]
    if m := re.fullmatch(r"(.+)的读数停在 (\d+)", t):
        return "eq", [POS_INDEX[m.group(1)], int(m.group(2))]
    if m := re.fullmatch(r"全部数字之和为 (\d+)", t):
        return "sum", [list(range(n)), int(m.group(1))]
    if m := re.fullmatch(r"(.+)与(.+)之和为 (\d+)", t):
        return "sum", [[POS_INDEX[m.group(1)], POS_INDEX[m.group(2)]], int(m.group(3))]
    if m := re.fullmatch(r"(.+)与(.+)的差的绝对值为 (\d+)", t):
        return "absdiff", [POS_INDEX[m.group(1)], POS_INDEX[m.group(2)], int(m.group(3))]
    if m := re.fullmatch(r"(.+)比(.+)大 (\d+)", t):
        return "diff", [POS_INDEX[m.group(1)], POS_INDEX[m.group(2)], int(m.group(3))]
    if m := re.fullmatch(r"(.+)小于(.+)", t):
        return "lt", [POS_INDEX[m.group(1)], POS_INDEX[m.group(2)]]
    if m := re.fullmatch(r"(.+)是 (\d+)", t):
        return "eq", [POS_INDEX[m.group(1)], int(m.group(2))]
    raise ValueError(f"无法解析条件：{text}")


def mapping_kind(mapping, lv):
    rows = mapping["rows"]
    tos = [to for _, to in rows]
    if all(to in POS_INDEX for to in tos):
        return "position"
    if all(to.isdigit() for to in tos):
        return "digit"
    fail(f"L{lv['id']}: 映射目标既不是位次也不是数字：{tos}")


def check_mapping(lv, contract, mapping):
    style = contract.get("style", {})
    if contract["require"].get("mapping") and mapping is None:
        fail(f"L{lv['id']}: 契约要求映射参与读题，但没有映射表")
    if mapping is None:
        return
    kind = mapping_kind(mapping, lv)
    if style.get("positions") == "labels":
        if kind != "position":
            fail(f"L{lv['id']}: 标签关的映射目标必须是位次")
        if any(to not in POS_INDEX for _, to in mapping["rows"]):
            fail(f"L{lv['id']}: 标签映射指向了不存在的位次")
    if style.get("digits") in ("time", "symbol") and kind != "digit":
        fail(f"L{lv['id']}: 时刻/符号关的映射目标必须是数字")

    rows = mapping["rows"]
    used = 0
    for clue in lv["clues"]:
        text = clue["text"]
        for src, dst in sorted(rows, key=lambda r: -len(r[0])):
            if src in text:
                text = text.replace(src, dst)
                used += 1
        try:
            parsed_op, parsed_args = parse_condition(text, lv["length"])
        except (ValueError, KeyError) as exc:
            fail(f"L{lv['id']}: 映射后条件无法还原（{exc}）")
        if parsed_op != clue["op"] or parsed_args != clue["args"]:
            fail(
                f"L{lv['id']}: {clue['id']} 卡映射后与题面数据不一致："
                f"{parsed_op}{parsed_args} != {clue['op']}{clue['args']}"
            )
    if used == 0:
        fail(f"L{lv['id']}: 映射表没有被任何条件使用，只是装饰")


def main(path):
    data = json.load(io.open(path, encoding="utf-8"))
    levels = json.load(io.open(ROOT / "data/levels.json", encoding="utf-8"))["levels"]
    content = json.load(io.open(ROOT / "data/content.json", encoding="utf-8"))["levels"]
    ladder = {c["id"]: c for c in json.load(io.open(ROOT / "data/ladder.json", encoding="utf-8"))["levels"]}
    by_id = {l["id"]: l for l in levels}
    content_by_id = {c["id"]: c for c in content}
    packs = data.get("levels")
    if not isinstance(packs, list) or not packs:
        fail("packs must be a non-empty list under key 'levels'")

    seen = set()
    for p in packs:
        lid = p.get("id")
        if lid not in by_id or lid == 1:
            fail(f"unexpected level id {lid}")
        if lid in seen:
            fail(f"duplicate level {lid}")
        seen.add(lid)
        lv, ct = by_id[lid], content_by_id[lid]
        n = len(lv["clues"])

        for key in ("boardTitle", "lead"):
            if not isinstance(p.get(key), str) or not p[key].strip():
                fail(f"L{lid}: missing {key}")
        papers = p.get("papers")
        if not isinstance(papers, list) or len(papers) != n:
            fail(f"L{lid}: papers must have {n} entries")
        if any(x not in ALLOWED_PAPER for x in papers):
            fail(f"L{lid}: unknown paper kind in {papers}")
        sources = p.get("clueSources")
        if not isinstance(sources, list) or len(sources) != n or not all(
            isinstance(s, str) and s.strip() for s in sources
        ):
            fail(f"L{lid}: clueSources must have {n} non-empty strings")

        scraps = p.get("scraps")
        if not isinstance(scraps, list) or not (1 <= len(scraps) <= 3):
            fail(f"L{lid}: scraps must contain 1-3 items")
        for s in scraps:
            if s.get("kind") not in ALLOWED_SCRAP:
                fail(f"L{lid}: bad scrap kind {s.get('kind')}")
            for k in ("title", "text"):
                if not isinstance(s.get(k), str) or not s[k].strip():
                    fail(f"L{lid}: scrap missing {k}")
                if len(s[k]) > 90:
                    fail(f"L{lid}: scrap {k} too long")
            if "<" in s["text"] or ">" in s["text"]:
                fail(f"L{lid}: no HTML in scraps")

        mapping = p.get("mapping")
        check_mapping(lv, ladder[lid], mapping)
        if mapping is not None:
            rows = mapping.get("rows")
            if not isinstance(rows, list) or not (2 <= len(rows) <= 6):
                fail(f"L{lid}: mapping.rows must have 2-6 rows")
            for r in rows:
                if not (isinstance(r, list) and len(r) == 2 and all(isinstance(x, str) and x.strip() for x in r)):
                    fail(f"L{lid}: mapping row must be [from, to]")
            if not mapping.get("title"):
                fail(f"L{lid}: mapping.title required")
            if mapping.get("note") is not None:
                note = mapping["note"]
                if not isinstance(note, str) or not note.strip() or len(note) > 120:
                    fail(f"L{lid}: mapping.note must be a short non-empty string")
                if "不参与真假判定" not in note:
                    fail(f"L{lid}: mapping.note must say it is not part of truth judging")

        map_data = p.get("map")
        if map_data is not None:
            if not isinstance(map_data.get("title"), str) or not map_data["title"].strip():
                fail(f"L{lid}: map.title required")
            labels = map_data.get("labels")
            if not isinstance(labels, list) or not (3 <= len(labels) <= 5):
                fail(f"L{lid}: map.labels must have 3-5 entries")
            if not all(isinstance(x, str) and x.strip() and len(x) <= 12 for x in labels):
                fail(f"L{lid}: map labels must be non-empty strings <= 12 chars")

        timeline = p.get("timeline")
        if timeline is not None:
            blob = json.dumps(timeline, ensure_ascii=False)
            for word in ("密码", "假记录", "条件为", "答案为"):
                if word in blob:
                    fail(f"L{lid}: 时间线不得引入新的判定条件（出现「{word}」）")
            ev = timeline.get("events")
            if not isinstance(ev, list) or not (2 <= len(ev) <= 5):
                fail(f"L{lid}: timeline.events must have 2-5 entries")
            for e in ev:
                if not (isinstance(e.get("time"), str) and isinstance(e.get("label"), str)):
                    fail(f"L{lid}: timeline event needs time+label")

        for key in ("originalDoc", "unlock"):
            if not isinstance(p.get(key), str) or not p[key].strip():
                fail(f"L{lid}: missing {key}")

        # 不允许改写题目条件：与 data/levels.json 完全一致
        for c in lv["clues"]:
            if c["id"] not in (p.get("clueIds") or [c["id"] for c in lv["clues"]]):
                fail(f"L{lid}: clue set mismatch")
        # 文案不得暗示额外规则，也不得把答案、假卡或复原原文写进呈现包
        banned = ["隐藏条件", "真正密码是", "答案是", "提示：", "查出入登记"]
        banned += [
            f"密码是 {lv['answer']}",
            f"密码 {lv['answer']}",
            f"假记录是 {lv['false_clue']}",
            f"假卡是 {lv['false_clue']}",
            (lv.get("original") or {}).get("text", ""),
        ]
        blob = json.dumps(p, ensure_ascii=False)
        for b in banned:
            if b and b in blob:
                fail(f"L{lid}: banned phrase {b}")

    print(f"OK: {len(packs)} packs validated: {sorted(seen)}")
    print("note: answers/hints come from data/content.json, not from packs")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        print(__doc__)
        raise SystemExit(2)
    main(sys.argv[1])
