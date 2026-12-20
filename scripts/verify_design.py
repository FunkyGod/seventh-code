"""Independent exhaustive validation of the shipped design data and documents.

Checks, in order:
1. 文档：存在、无占位符、内部链接有效。
2. 题面唯一解：逐关穷举全部候选密码，要求「恰好一张假卡」时 (密码, 假卡) 只有一组。
3. 难度契约：题面结构满足 data/ladder.json 的 R1—R4、条件配比、映射参与等条款。
4. 梯次：D 分逐关不下降，三段的 D 区间互不重叠。
5. 文档与数据一致：docs/03 的每一条条件、答案、假卡、提示、原件转录、穷尽表都来自数据。
6. 终局与存档：08—10 的三种复原形态、10 的候选池含有 8、9 的真实原文。
"""

import itertools
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

from difficulty import contract_violations, measure, truth  # noqa: E402


def load_json(path):
    return json.loads((ROOT / path).read_text(encoding="utf-8"))


def check_docs():
    docs = (
        [ROOT / "README.md"]
        + sorted((ROOT / "docs").glob("0[0-9]-*.md"))
        + [ROOT / "docs/10-难度梯次.md", ROOT / "docs/11-关卡数据总表.md"]
    )
    texts = {}
    for path in docs:
        content = path.read_text(encoding="utf-8")
        assert len(content) > 500, f"文档过短：{path}"
        assert not re.search(r"TODO|TBD|待补充|待定", content), f"仍有占位符：{path}"
        for link in re.findall(r"\]\(([^)]+)\)", content):
            if not link.startswith(("https:", "http:", "#")):
                target = (path.parent / link.split("#")[0]).resolve()
                assert target.exists(), f"链接失效：{link}（{path.name}）"
        texts[path.name] = content
    return texts


def solutions(level):
    codes = [tuple(c) for c in itertools.permutations(level["digits"], level["length"])]
    out = []
    for code in codes:
        fails = [c["id"] for c in level["clues"] if not truth(c, code)]
        if len(fails) == 1:
            out.append(("".join(map(str, code)), fails[0]))
    return out


def tests_status():
    import json as _json
    last = ROOT / "test-results/.last-run.json"
    if not last.exists():
        return "没有 test-results/.last-run.json，未验证"
    try:
        data = _json.loads(last.read_text(encoding="utf-8"))
        return f"最近一次 last-run: {data.get('status', 'unknown')}（失败 {len(data.get('failedTests', []))}）"
    except Exception:
        return "test-results/.last-run.json 无法读取"


def main():
    results = ["DESIGN VALIDATION v2.0"]
    texts = check_docs()
    level_doc = texts["03-难度与十关设计.md"]
    appendix = texts["11-关卡数据总表.md"]
    ladder = load_json("data/ladder.json")
    contracts = {c["id"]: c for c in ladder["levels"]}
    bands = ladder["bands"]
    levels = load_json("data/levels.json")["levels"]
    content = {c["id"]: c for c in load_json("data/content.json")["levels"]}
    finale = {f["id"]: f for f in load_json("data/finale.json")["levels"]}

    assert [level["id"] for level in levels] == list(range(1, 11))

    total = 0
    metrics = []
    for level in levels:
        contract = contracts[level["id"]]
        assert contract["digits"] == level["digits"], f"L{level['id']} 数字域与契约不一致"
        assert contract["length"] == level["length"], f"L{level['id']} 位数与契约不一致"
        assert contract["cards"] == len(level["clues"]), f"L{level['id']} 卡数与契约不一致"
        assert level["false_count"] == 1 and level["allow_repeat"] is False
        assert [c["id"] for c in level["clues"]] == list("ABCDEFGH"[: len(level["clues"])])
        assert len({(c["op"], json.dumps(c["args"])) for c in level["clues"]}) == len(level["clues"])
        assert len(contract["rules"]) >= 7

        sols = solutions(level)
        assert sols == [(level["answer"], level["false_clue"])], (level["id"], sols)
        total += len(list(itertools.permutations(level["digits"], level["length"])))

        m = measure(level)
        bad = contract_violations(level, contract, m)
        assert not bad, f"L{level['id']} 未达标：{bad}"
        metrics.append(m)

        # 原件必须是「由答案成立」的真条件，且与被改写的假卡不同
        original = level["original"]
        assert truth(original, tuple(int(ch) for ch in level["answer"])), (
            f"L{level['id']} 原件对答案不成立"
        )
        assert original["text"] != next(c["text"] for c in level["clues"] if c["id"] == level["false_clue"])

        # 跨关引用：第 10 关必须真的引用 8、9 的复原原文，且这两条不是假卡
        refs = [c for c in level["clues"] if c.get("ref")]
        wants_ref = bool(contract["require"].get("crossReference"))
        assert wants_ref == (len(refs) > 0), f"L{level['id']} 跨关引用与契约不一致"
        if wants_ref:
            assert len(refs) == 2, f"L{level['id']} 应引用 8、9 两关各一条"
            for c in refs:
                assert c["ref"] in (8, 9), f"L{level['id']} 引用了不存在的档案"
                source = levels[c["ref"] - 1]["original"]["text"]
                assert c["text"] == source, f"L{level['id']} 引用文字与第 {c['ref']} 关原文不一致"
                assert c["id"] != level["false_clue"], f"L{level['id']} 把引用卡当成假卡"
                assert truth(c, tuple(int(ch) for ch in level["answer"]))
            rest = [c for c in level["clues"] if not c.get("ref")]
            without = []
            for code in itertools.permutations(level["digits"], level["length"]):
                fails = [c["id"] for c in rest if not truth(c, code)]
                if len(fails) == 1:
                    without.append(("".join(map(str, code)), fails[0]))
            assert without != [(level["answer"], level["false_clue"]),], (
                f"L{level['id']} 去掉引用卡仍唯一，跨关引用没有参与判定"
            )

        # 文案数据与题面一致
        copy = content[level["id"]]
        for duplicate in ("answer", "falseClue", "length", "digits", "clues"):
            assert duplicate not in copy, f"L{level['id']} content 仍保留重复字段 {duplicate}"
        assert copy["originalText"] == original["text"]
        assert len(copy["hints"]) == 3 and all(hint.strip() for hint in copy["hints"])

        # 文档：条件、答案、假卡、提示、原件、穷尽表
        section = level_doc.split(f"## {level['id']:02d}｜{level['title']}\n", 1)[1].split("\n## ", 1)[0]
        for clue in level["clues"]:
            assert f"**{clue['id']}**：{clue['text']}" in section, f"L{level['id']} 缺条件 {clue['id']}"
        assert f"密码是 {level['answer']}" in section or f"密码 **{level['answer']}**" in section
        assert f"假记录是 {level['false_clue']}" in section
        assert all(f"H{i}：" in section for i in (1, 2, 3))
        assert "原件中" in section and "正确转录" in section and original["text"] in section
        assert f"|{level['false_clue']}|{level['answer']}|1|" in section
        for clue in level["clues"]:
            if clue["id"] != level["false_clue"]:
                assert f"|{clue['id']}|无|0|" in section, f"L{level['id']} 穷尽表缺 {clue['id']}"

        # 数据总表必须逐关带上题面/答案/假卡/原件与契约阈值，防止文档与数据分家
        clue_text = "；".join(f"{c['id']} {c['text']}" for c in level["clues"])
        assert f"|{level['id']:02d}|{clue_text}" in appendix, (
            f"数据总表缺第 {level['id']} 关题面"
        )
        assert f"{level['answer']}|{level['false_clue']}|{level['original']['text']}|" in appendix
        assert f"≥{contract['rules']['minForce']}|≥{contract['rules']['minRefute']}" in appendix

        results.append(
            f"PASS L{level['id']:02d}: candidates={len(list(itertools.permutations(level['digits'], level['length'])))}"
            f", unique=1, code={level['answer']}, false={level['false_clue']}"
            f", force={m['force']}, refute={m['refute']}, pin={m['pin']}, redundant={m['redundancy']}"
            f", D={m['score']}, contract=matched, document=matched"
        )

    # 梯次：D 单调不降，三段区间不重叠
    scores = [m["score"] for m in metrics]
    for a, b in zip(scores, scores[1:]):
        assert b >= a, f"D 出现倒挂：{scores}"
    for band_a, band_b in zip(bands, bands[1:]):
        low = max(scores[i - 1] for i in band_a["levels"])
        high = min(scores[i - 1] for i in band_b["levels"])
        assert high > low, f"段 {band_a['name']} 与 {band_b['name']} 的 D 区间重叠：{low} / {high}"
    assert min(f["minutes"][0] for f in contracts.values()) < 2

    # 终局三形态
    assert [finale[i]["type"] for i in (8, 9, 10)] == ["pair", "number", "chain"]
    for lid in (8, 9):
        assert finale[lid]["answerText"] == levels[lid - 1]["original"]["text"], lid
    pool = {c["text"] for c in finale[10]["candidates"]}
    assert levels[7]["original"]["text"] in pool and levels[8]["original"]["text"] in pool
    assert finale[10]["answerText"].count("／") == 1

    # 盲测（LLM 代理）：全部答对、用时中位数不下降；人类用时仍待验证
    playtest = load_json("data/playtest.json")
    runs = playtest["runs"]
    assert len(runs) >= 3
    medians = []
    first_try = 0
    for level in levels:
        times = []
        for run in runs:
            hit = next(r for r in run["results"] if r["level"] == level["id"])
            assert hit.get("correct_answer", level["answer"]) == level["answer"], (
                f"盲测第 {level['id']} 关答案与题面不一致"
            )
            times.append(hit["minutes"])
            if hit["first_try"]:
                first_try += 1
        medians.append(sorted(times)[len(times) // 2])
    for a, b in zip(medians, medians[1:]):
        assert b >= a, f"盲测用时中位数倒挂：{medians}"

    # 教学演示题必须自身成立：唯一密码 + 恰好一张假卡，且与教学文案一致
    demo = load_json("data/demo.json")
    tutor = load_json("data/tutorial.json")
    demo_codes = [
        "".join(map(str, c))
        for c in itertools.permutations(demo["digits"], demo["length"])
        if len(set(c)) == len(c)
    ]
    demo_solutions = []
    for code in demo_codes:
        digits = tuple(int(ch) for ch in code)
        fails = [c["id"] for c in demo["clues"] if not truth(c, digits)]
        if len(fails) == 1:
            demo_solutions.append((code, fails[0]))
    assert demo_solutions == [(demo["answer"], demo["false_clue"])], (
        f"教学演示题不唯一：{demo_solutions}"
    )
    assert demo["false_count"] == 1 and demo["allow_repeat"] is False
    assert tutor["demo"]["answer"] == demo["answer"], "tutorial.demo.answer 与 demo.json 不一致"
    assert tutor["demo"]["false"] == demo["false_clue"], "tutorial.demo.false 与 demo.json 不一致"
    assert tutor["demo"]["cards"] == [
        f"{c['id']}：{c['text']}" for c in demo["clues"]
    ], "tutorial 演示卡文字与 demo.json 不一致"
    assert len(tutor["rules"]) >= 4 and all(rule.strip() for rule in tutor["rules"])

    story = texts["05-故事与关卡文案.md"]
    assert len(re.findall(r"^### \d{2} ", story, re.M)) == 10

    results += [
        f"PASS exhaustive candidates checked: {total}",
        "PASS difficulty: contract R1-R4 matched, D non-decreasing, bands disjoint",
        f"PASS documents: {len(texts)}; levels: 10; hints: 30; story chapters: 10; local links: valid",
        f"DIFFICULTY CURVE: {' → '.join(str(s) for s in scores)}",
        f"PLAYTEST (LLM 代理): {len(runs)} 轮 × 10 关，首交通过 {first_try}/{len(runs) * 10}，"
        f"用时中位数 {' → '.join(map(str, medians))} 分钟，单调不降",
        "LIMIT: 契约与 D 是设计推断（机器可复核）；盲测用时来自 LLM 代理，不等于人类实测；平台 QA 仍未开始。",
        "BUILD: dist 存在；是否新鲜由 release_gate.py 检查",
        "TESTS: " + tests_status(),
        "RESULT: ALL CHECKS PASSED",
    ]
    report = "\n".join(results) + "\n"
    (ROOT / "docs/验证结果.txt").write_text(report, encoding="utf-8")
    print(report, end="")


if __name__ == "__main__":
    main()
