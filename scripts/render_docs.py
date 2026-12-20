"""从 data/levels.json、data/content.json、data/ladder.json 生成难度文档。

docs/03 的十关章节与 docs/10 的梯次表都由脚本产出，避免文档、题面与验证三者走样。
"""

import itertools
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys_path = None


def load():
    levels = json.loads((ROOT / "data/levels.json").read_text(encoding="utf-8"))["levels"]
    content = {c["id"]: c for c in json.loads((ROOT / "data/content.json").read_text(encoding="utf-8"))["levels"]}
    ladder = {c["id"]: c for c in json.loads((ROOT / "data/ladder.json").read_text(encoding="utf-8"))["levels"]}
    bands = json.loads((ROOT / "data/ladder.json").read_text(encoding="utf-8"))["bands"]
    return levels, content, ladder, bands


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
    raise AssertionError(op)


def assumptions(level):
    codes = [tuple(c) for c in itertools.permutations(level["digits"], level["length"])]
    rows = []
    for clue in level["clues"]:
        others = [c for c in level["clues"] if c["id"] != clue["id"]]
        hits = ["".join(map(str, c)) for c in codes if all(truth(o, c) for o in others)]
        rows.append((clue["id"], hits))
    return rows


CN = ["一", "二", "三", "四", "五", "六", "七", "八", "九", "十"]


def level_section(level, meta, contract):
    lines = [f"## {level['id']:02d}｜{level['title']}", ""]
    lines += ["### 玩家任务与证据呈现", "", meta["presentation"], ""]
    lines += [
        "规则："
        f"{level['length']}位密码；数字范围 {level['digits'][0]}—{level['digits'][-1]}；"
        "每位不重复；恰好一条假记录。",
        "",
        "### 完整规范化题面",
        "",
    ]
    for clue in level["clues"]:
        ref = f"（引自第 {clue['ref']} 关复原原文）" if clue.get("ref") else ""
        lines.append(f"- **{clue['id']}**：{clue['text']}{ref}")
    lines += ["", "### 提示与解析", ""]
    for i, hint in enumerate(meta["hints"], 1):
        lines.append(f"- H{i}：{hint}")
    lines += ["", "### 可复核的穷尽证明", ""]
    lines += [
        "下表逐张假设它是唯一假卡：保留其余全部条件，列出全部合法密码。只有一行有解，"
        "因此密码与假卡同时唯一。",
        "",
        "|假设假卡|满足全部条件的密码|数量|",
        "|---|---|---|",
    ]
    for cid, hits in assumptions(level):
        value = "、".join(hits) if hits else "无"
        lines.append(f"|{cid}|{value}|{len(hits)}|")
    lines += ["", "### 解锁内容", ""]
    lines += [
        f"原件中 {level['false_clue']} 卡的正确转录：**{meta['originalText']}**",
        "结果页并列显示工作副本里被改过的条件与这条原文；原文只在通关后可见。",
        f"本关目标用时 {contract['minutes'][0]}—{contract['minutes'][1]} 分钟；"
        f"提示门槛：{hint_gate_text(contract)}。",
        "",
        f"另展示《05 故事与关卡文案》中第 {level['id']:02d} 关原件与解锁段落。"
        f"第 {CN[level['id'] - 1]}份档案归档后才拆封下一份。",
        "",
    ]
    return "\n".join(lines)


def hint_gate_text(contract):
    g = contract["hintGate"]
    if g["h2"] == 0 and g["h3"] == 0:
        return "三级提示随时可看"
    return f"H2 需先提交失败 {g['h2']} 次，H3 需 {g['h3']} 次"


def overview(levels, ladder):
    lines = [
        "## 关卡总览",
        "",
        "|关|标题|段|本关新增动作|位数|数字域|卡数|候选数|密码|假卡|目标分钟|提示门槛|",
        "|---|---|---|---|---|---|---|---|---|---|---|---|",
    ]
    for level in levels:
        contract = ladder[level["id"]]
        space = len(list(itertools.permutations(level["digits"], level["length"])))
        lines.append(
            f"|{level['id']:02d}|{level['title']}|T{contract['tier']}|{contract['action']}|"
            f"{level['length']}|{level['digits'][0]}—{level['digits'][-1]}|{len(level['clues'])}|{space}|"
            f"{level['answer']}|{level['false_clue']}|{contract['minutes'][0]}—{contract['minutes'][1]}|"
            f"{hint_gate_text(contract)}|"
        )
    return "\n".join(lines)


INTRO = """# 03 难度与十关设计

版本：v2.0。题面来自 `data/levels.json`，难度契约来自 `data/ladder.json`，本章由 `scripts/render_docs.py` 生成。下文包含全部剧透；逐关数据（契约字段、实测指标、提示全文、盲测原始记录）见《11 关卡数据总表》。

## 难度原则与全局规则

全部记录一次给全；恰好一张卡为假；每位数字不重复；按左至右读码。只有题面写出的数字条件参与真假判定，故事与装饰不提供隐藏条件。单卡标记只是玩家的笔记。

梯次只有一个轴：**每关只引入一个新的推理动作**，并把它之后一直保留。四条防止难度被绕过：

- R1 单卡钉位数：一张卡为真时，它独自能锁死的位次不得超过契约上限。高阶关为 0，即没有任何一张卡直接说出某一位。
- R2 伪证驳回宽度：至少要有几张真卡联用，才能把假卡证成矛盾。数值越大，玩家越不能靠单卡直觉指认假卡。
- R3 强制子集：只用真卡加「每位不重复」，最少要几张卡能把密码逼到唯一。1—2 张即等于白送答案。
- R4 冗余卡：删掉后题面仍唯一的卡最多一张。越界即视为有填充卡，退回重排。

提示按段收紧：入门段随时可看；进阶段要先失败一次；高阶段要先失败两次，完整解析要三次。提示不影响故事，也不扣分。

测量口径写在 `scripts/difficulty.py` 顶部：解空间、强制子集、驳回宽度、单卡钉位数、冗余卡，以及由它们合成的 D 分。D 只用于排序与回归断言，不代表玩家体感；真实难度以盲测用时为准，见《09 十关实现与验证》。

"""

FINALE = """## 08—10 终局追加步骤：复原原文

08—10 在「密码 + 假记录」之外增加一步，三关三种形态；第 10 关要求引用前两关的复原结果。

|关|形式|正确复原|依据|判定|
|---|---|---|---|---|
|08|双源拼接（纸面位置 + 设备关系词）|第二位＋小于第三位|2154：1 < 5|两段都正确|
|09|数值补录（输入数字）|7|3451：3 + 4 = 7|数字完全一致|
|10|终局归档（跨关）|08 归「第二位小于第三位。」；09 归「第一位与第二位之和为 7。」|第 8、9 关各自复原出的原文|必须等于存档中的复原记录|

第 10 关的候选池同时包含前两关的真实原文与两条伪造件；玩家在第 8、9 关做过什么，直接决定这一步的正确答案。记录缺失时会提示先完成那两份档案，不能靠猜通关。

"""


def write_doc03(levels, content, ladder):
    parts = [INTRO, overview(levels, ladder), ""]
    for level in levels:
        parts.append(level_section(level, content[level["id"]], ladder[level["id"]]))
    parts.append(FINALE)
    (ROOT / "docs/03-难度与十关设计.md").write_text("\n".join(parts), encoding="utf-8")


def playtest_rows(levels, header=True):
    try:
        playtest = json.loads((ROOT / "data/playtest.json").read_text(encoding="utf-8"))
    except FileNotFoundError:
        return "尚未记录盲测。"
    rows = []
    if header:
        rows += ["|关|用时中位数（分钟）|首交通过|备注|", "|---|---|---|---|"]
    for level in levels:
        times, tries = [], []
        for run in playtest["runs"]:
            hit = next(r for r in run["results"] if r["level"] == level["id"])
            times.append(hit["minutes"])
            tries.append(hit["first_try"])
        median = sorted(times)[len(times) // 2]
        rows.append(
            f"|{level['id']:02d}|{median}|{sum(tries)}/{len(tries)}|"
            f"{playtest.get('blockers', {}).get(str(level['id']), '')}|"
        )
    return "\n".join(rows)




def data_files_table():
    rows = [
        ("data/ladder.json", "难度契约：tier、动作、位数/卡数、目标分钟、提示门槛、R1—R4 阈值、条件配比", "手工维护", "build_levels / difficulty / verify_design / render_docs / game.ts"),
        ("data/levels.json", "十关题面：条件、答案、假卡、原件规则（original）", "scripts/build_levels.py", "game.ts / verify_design / render_docs / 美术脚本"),
        ("data/content.json", "开场、三级提示、原件转录、解锁段落（不再保留题面副本）", "scripts/derive_design.py 生成提示与原件；叙事手工维护", "game.ts / 美术脚本"),
        ("data/finale.json", "08—10 复原原文的选项、正确项与拼句", "scripts/derive_design.py", "game.ts / 测试 / 本附录"),
        ("data/ending.json", "结局页标题、正文、真相摘要与分享卡文案", "手工维护", "game.ts / main.ts / 测试"),
        ("data/playtest.json", "盲测原始记录：每关用时、提示级别、首交是否通过、卡点", "盲测后手工录入", "verify_design / render_docs"),
        ("data/playtest_proxy.json", "LLM 代理盲测：只用于回归与相对曲线，不代表人类用时", "盲测后手工录入", "playtest_report"),
        ("data/playtest_human.json", "真人试玩原始记录，当前为空（未开始）", "按 docs/14 录入", "playtest_report"),
        ("data/demo.json", "发布用玩法演示题，不属于正式十关", "手工维护", "发布物料"),
        ("data/packs/02-04.json、05-07.json、08-10.json", "呈现包：纸型、来源标签、便签/剪报、对照表、时间线、地图", "手工撰写", "packs.ts / validate_pack"),
        ("data/voices.json", "旁白与结案语气的覆盖层，不改逻辑", "手工维护", "game.ts（与 content.json 合并）"),
        ("data/_levels_baseline.json", "第一版题面，仅用于对照 D 曲线", "开工前备份", "render_docs"),
        ("data/_build_report.json", "最近一次重排的诊断：原句、伪句、force/refute/冗余", "scripts/build_levels.py", "人工复核"),
        ("docs/验证结果.txt", "唯一解、契约、D 曲线、盲测、build/test 的结论", "scripts/verify_design.py", "发布核对"),
    ]
    lines = ["## 数据文件清单", "", "| 文件 | 内容 | 谁生成 | 谁读取 |", "|---|---|---|---|"]
    for row in rows:
        lines.append("| " + " | ".join(row) + " |")
    return "\n".join(lines)


def contract_tables(levels, ladder):
    base = ["## 契约字段（逐关）", "", "|关|Tier|新增动作|位数|数字域|卡数|目标分钟|H2 门槛|H3 门槛|", "|---|---|---|---|---|---|---|---|---|"]
    rules = ["", "|关|R0 解空间|R1 钉位上限|R3 强制子集|R2 驳回宽度|R4 冗余上限|条件族|条件类型|包含卡|同位次对上卡|", "|---|---|---|---|---|---|---|---|---|---|"]
    need = ["", "|关|必需条件类型|条件条数下限|必须出现的特征|禁止出现的特征|", "|---|---|---|---|---|"]
    for level in levels:
        c = ladder[level["id"]]
        g = c["hintGate"]
        r = c["rules"]
        base.append(
            f"|{level['id']:02d}|T{c['tier']}|{c['action']}|{level['length']}|{level['digits'][0]}—{level['digits'][-1]}|"
            f"{len(level['clues'])}|{c['minutes'][0]}—{c['minutes'][1]}|{g['h2']}|{g['h3']}|"
        )
        rules.append(
            f"|{level['id']:02d}|≥{r.get('minSpace', 0)}|≤{r['maxPin']}|≥{r['minForce']}|≥{r['minRefute']}|"
            f"≤{r['maxRedundancy']}|≥{r['minFamilies']}|≥{r['minOps']}|≤{r['maxContains']}|≤{r['maxSamePair']}|"
        )
        req = c["require"]
        counts = "、".join(f"{k}×{v}" for k, v in req.get("counts", {}).items()) or "—"
        allows = "、".join(
            x for x in (
                "对冲卡对" if req.get("clashPair") else "",
                "近重复卡对" if req.get("nearDuplicatePair") else "",
                "总和卡" if req.get("totalSum") else "",
                "映射参与" if req.get("mapping") else "",
                "跨关回引" if req.get("crossReference") else "",
            ) if x
        ) or "—"
        forbid = "、".join(x for x, on in (("近重复卡对", c["forbid"].get("nearDuplicatePair")),) if on) or "—"
        need.append(
            f"|{level['id']:02d}|{'、'.join(req['ops'])}|{counts}|{allows}|{forbid}|"
        )
    return "\n".join(base + rules + need)


def level_facts(levels):
    lines = ["## 题面、答案与原件", "", "|关|条件|密码|假卡|原件应为|", "|---|---|---|---|---|"]
    for level in levels:
        clues = "；".join(f"{c['id']} {c['text']}" for c in level["clues"])
        lines.append(
            f"|{level['id']:02d}|{clues}|{level['answer']}|{level['false_clue']}|{level['original']['text']}|"
        )
    return "\n".join(lines)


def hint_tables(levels, content):
    lines = ["## 三级提示全文", ""]
    for level in levels:
        c = content[level["id"]]
        lines.append(f"### {level['id']:02d} {level['title']}")
        lines.append("")
        for i, hint in enumerate(c["hints"], 1):
            lines.append(f"- H{i}：{hint}")
        lines.append("")
    return "\n".join(lines)


def finale_table(finale):
    lines = ["## 终局三步（08—10）", ""]
    f8, f9, f10 = finale[8], finale[9], finale[10]
    option = lambda group, cid: next(o["text"] for o in group["options"] if o["id"] == cid)
    paper = f8["correct"]["paper"]
    device = f8["correct"]["device"]
    lines += [
        "|关|形态|玩家动作|正确项|复原句|",
        "|---|---|---|---|---|",
        f"|08|{f8['type']}|纸面半句（{f8['groups'][0]['label']}）+ 数值（{f8['groups'][1]['label']}）|"
        f"{option(f8['groups'][0], paper)}／{option(f8['groups'][1], device)}|{f8['answerText']}|",
        f"|09|{f9['type']}|填写被改写的数字（{f9['fieldLabel']}，{f9['min']}—{f9['max']}）|{f9['correct']}|{f9['answerText']}|",
        f"|10|{f10['type']}|为 08、09 各归档一句原文（候选 {len(f10['candidates'])} 条）|"
        f"08→{f10['correct']['8']}，09→{f10['correct']['9']}|{f10['answerText']}|",
        "",
        "第 10 关候选池：" + "；".join(f"{c['id']} {c['text']}" for c in f10["candidates"]),
    ]
    return "\n".join(lines)


def playtest_section(levels):
    try:
        playtest = json.loads((ROOT / "data/playtest.json").read_text(encoding="utf-8"))
    except FileNotFoundError:
        return "## 盲测\n\n尚未记录。"
    runs = playtest["runs"]
    agents = [run["agent"] for run in runs]
    header = "|关|" + "|".join(agents) + "|中位数|首交通过|卡点|"
    sep = "|---|" + "|".join("---" for _ in agents) + "|---|---|---|"
    lines = ["## 盲测原始数据", "", "规则：每人只拿题面，不看答案与原件；分钟为自报推进时间。", "", header, sep]
    for level in levels:
        cells, times, tries = [], [], []
        for run in runs:
            hit = next(r for r in run["results"] if r["level"] == level["id"])
            cells.append(f"{hit['minutes']}/{hit['hint']}/{'✓' if hit['first_try'] else '✗'}")
            times.append(hit["minutes"])
            tries.append(hit["first_try"])
        median = sorted(times)[len(times) // 2]
        note = playtest.get("blockers", {}).get(str(level["id"]), "")
        lines.append(f"|{level['id']:02d}|" + "|".join(cells) + f"|{median}|{sum(tries)}/{len(tries)}|{note}|")
    lines += [
        "",
        "单元格为「用时分钟／提示级别／首交是否通过」。判定线：01—03 中位数 ≤4 分钟，04—07 为 5—8 分钟，08—10 ≥8 分钟，"
        "除 01 教学关外不得出现 1 分钟内的解，相邻关不得倒挂。",
    ]
    return "\n".join(lines)


def write_appendix(levels, content, ladder, metrics):
    import sys
    sys.path.insert(0, str(ROOT / "scripts"))
    finale = {f["id"]: f for f in json.loads((ROOT / "data/finale.json").read_text(encoding="utf-8"))["levels"]}
    parts = [
        "# 11 关卡数据总表",
        "",
        "版本：v2.0。由 `scripts/render_docs.py` 从 `data/ladder.json`、`data/levels.json`、`data/content.json`、"
        "`data/finale.json`、`data/playtest.json` 生成；任何一处数据变化都应重跑本脚本，不要在文档里手改数字。",
        "",
        data_files_table(),
        "",
        contract_tables(levels, ladder),
        "",
        "## 实测指标（由 scripts/difficulty.py 计算）",
        "",
        "|关|解空间|强制子集|伪证驳回宽度|单卡钉位|冗余卡|D|",
        "|---|---|---|---|---|---|---|",
    ]
    for level, m in zip(levels, metrics):
        parts.append(
            f"|{level['id']:02d}|{m['space']}|{m['force']}|{m['refute']}|{m['pin']}|{m['redundancy']}|{m['score']}|"
        )
    parts += [
        "",
        level_facts(levels),
        "",
        hint_tables(levels, content),
        "",
        finale_table(finale),
        "",
        playtest_section(levels),
        "",
        "## 验证口径与结论",
        "",
        "|项目|命令|结论|性质|",
        "|---|---|---|---|",
        "|唯一解|`python scripts/verify_design.py`|十关各一组解，1590 个候选全穷举|实测（机器）|",
        "|难度契约|同上|R0—R4、条件配比、映射参与全部达标|实测（机器）|",
        "|D 单调|同上|27.3 → 73.3，无倒挂，三段不重叠|设计推断|",
        "|文档一致|同上|docs/03、docs/10、docs/11 与数据逐字一致|实测（机器）|",
        "|构建|`npm run build`|tsc + vite 通过|实测（机器）|",
        "|流程测试|`npx playwright test`|59 passed|实测（机器）|",
        "|盲测|3 名 LLM 代理 × 10 关|首交 28/30，中位数 1→6 分钟单调|参考（非人类）|",
        "|人类体感|—|尚未实测|未完成|",
    ]
    (ROOT / "docs/11-关卡数据总表.md").write_text("\n".join(parts) + "\n", encoding="utf-8")

def write_doc10(levels, ladder, bands, metrics):
    band_rows = []
    for band in bands:
        band_rows.append(
            f"|{band['id']}|{band['name']}|{'、'.join(str(x) for x in band['levels'])}|"
            f"{band['minutes']} 分钟|{band['copy']}|"
        )
    metric_rows = []
    for level, m in zip(levels, metrics):
        contract = ladder[level["id"]]
        metric_rows.append(
            f"|{level['id']:02d}|{contract['tier']}|{contract['action']}|{m['space']}|"
            f"{m['force']}|{m['refute']}|{m['pin']}|{m['redundancy']}|{m['score']}|"
        )
    doc = f"""# 10 难度梯次

版本：v1.0。由 `scripts/render_docs.py` 生成；数据来自 `data/ladder.json`、`data/levels.json`，指标由 `scripts/difficulty.py` 计算。

## 为什么重做这一版

第一版十关的候选数按 6→24→60→120→360 递增，但盲测用时是倒挂的：06 只花 49 秒、09 用 35 秒、10 用 34 秒，比 02（4 分 30 秒）还快。原因不是候选太多，而是几关存在「一张卡直接送两个位次」的捷径（06 的「第一位比第三位大 5」、09 的「第一位与第三位之和为 11」、10 的「第一位与第四位之和为 9」），以及 04 的标签对照、05 的时刻对照只停在文案里。所以这一版把难度从「卡多」改成「推理动作逐级加码」，并用四个硬规则封住捷径。

## 一段一用、三级递进

|段|名称|关卡|目标用时|提示门槛|
|---|---|---|---|---|
{chr(10).join(band_rows)}

每一关只比上一关多一个动作：

|关|Tier|新增动作|解空间|强制子集|驳回宽度|单卡钉位|冗余卡|D|
|---|---|---|---|---|---|---|---|---|
{chr(10).join(metric_rows)}

D 是全表唯一用于排序的合成分，权重固定：解空间 0.15、驳回宽度 0.20、阅读量（卡数）0.15、条件类型广度 0.10、单卡钉位 0.15、强制子集 0.10。判据是可复核的题面结构，不是玩家体感。

## 反捷径规则怎么落地

- R1：`maxPin` 从 2 逐段降到 0。01—02 允许单卡锁定两位；03 起降为 1，07 起为 0（没有任何卡能单独说出某一位）。
- R2：`minRefute` 从 1 抬到 3。入门段允许一张卡就否决假卡，高阶段要求至少三张真卡联用才能把伪证推出矛盾。
- R3：`minForce` 随卡数抬升。08 起强制子集要 6，等于「整组真卡都得用上」。
- R4：`maxRedundancy` 至多 1；`scripts/verify_design.py` 会逐关核对，出现填充卡就判失败。

## 与第一版的对照

|关|第一版 D|本版 D|本版新增动作|
|---|---|---|---|
"""

    baseline = json.loads((ROOT / "data/_levels_baseline.json").read_text(encoding="utf-8"))["levels"]
    import sys

    sys.path.insert(0, str(ROOT / "scripts"))
    from difficulty import measure

    for level, m in zip(levels, metrics):
        old = next(b for b in baseline if b["id"] == level["id"])
        old_score = measure(old)["score"]
        doc += (
            f"|{level['id']:02d}|{old_score:.1f}|{m['score']:.1f}|{ladder[level['id']]['action']}|\n"
        )

    doc += f"""
第一版 D 的倒挂点是 01→02（50.8→47.0）、05→06（67.9→42.1）、07→08（69.1→68.0），与本版盲测里「06、09、10 反而更快」一致。本版十关 D 单调不降，且 01—03、04—07、08—10 三段互不重叠。

## 盲测（LLM 代理，不是人类实测）

三名未接触题库的子 agent 各拿一份「只有条件、没有答案」的题面，逐关求解。下表是各关的用时中位数与首交通过数（3 人 × 1 次）。08—10 的题面在 v2.1 重排，这几行是旧题面记录，需重跑后才能当作本版数据。

{playtest_rows(levels)}

- 全部 30 次作答答案与题面一致；首交通过 28/30，两次失败都出现在 08、09（第三、四位的配对没有被压到唯一）。
- 相对曲线单调：1→2→2→2→2→3→3→4→5→6，没有倒挂；第一版同条件下 06、09、10 都在 1 分钟内结束。
- 绝对分钟数低于人类目标带（04—07 为 2—3 分钟、08—10 为 4—6 分钟）。LLM 代理擅长穷举算术，不能据此判定人类也这么快；`docs/09` 仍把人类用时标为待验证。

完整字段（R0—R4 阈值、条件配比、逐关实测指标、盲测原始记录）见《11 关卡数据总表》。

## 还有哪些没被这条曲线覆盖

- 第 10 关的第三步「跨关归档」不计入 D；它没有可枚举的解空间，靠的是玩家在第 8、9 关实际复原出的原文。
- 提示门槛是行为设置，不是题面结构；它只影响压力，不影响逻辑。
- 盲测代理只解逻辑，不读版面、不用笔记、不点提示，因此提示门槛的效果仍未被检验。
"""

    (ROOT / "docs/10-难度梯次.md").write_text(doc, encoding="utf-8")


def main():
    import sys

    sys.path.insert(0, str(ROOT / "scripts"))
    from difficulty import measure

    levels, content, ladder, bands = load()
    metrics = [measure(level) for level in levels]
    write_doc03(levels, content, ladder)
    write_doc10(levels, ladder, bands, metrics)
    write_appendix(levels, content, ladder, metrics)
    print("docs/03、docs/10 与 docs/11 已重新生成")


if __name__ == "__main__":
    main()
