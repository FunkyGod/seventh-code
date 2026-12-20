"""Generate per-level scene illustrations and original-document comparisons.

Outputs: src/assets/level-XX-scene.svg, src/assets/level-XX-original.svg
Text is taken from data/levels.json + data/content.json so art never contradicts the puzzle.
"""
import io
import json
from pathlib import Path
from xml.sax.saxutils import escape

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "src/assets"

levels = {l["id"]: l for l in json.load(io.open(ROOT / "data/levels.json", encoding="utf-8"))["levels"]}
content = {c["id"]: c for c in json.load(io.open(ROOT / "data/content.json", encoding="utf-8"))["levels"]}

HEAD = """<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="760" viewBox="0 0 1200 760" fill="none">
  <defs>
    <linearGradient id="bg" x2="0" y2="760" gradientUnits="userSpaceOnUse"><stop stop-color="#1e2a3c"/><stop offset="1" stop-color="#080c13"/></linearGradient>
    <radialGradient id="lamp" cx="0" cy="0" r="1" gradientTransform="translate(600 40) scale(620 420)" gradientUnits="userSpaceOnUse"><stop stop-color="#ffe6bb" stop-opacity=".16"/><stop offset="1" stop-color="#ffe6bb" stop-opacity="0"/></radialGradient>
    <pattern id="grain" width="6" height="6" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r=".6" fill="#ffffff" fill-opacity=".05"/></pattern>
    <filter id="soft" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dy="8" stdDeviation="10" flood-opacity=".55"/></filter>
    <filter id="glow" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="7" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
  </defs>
  <rect width="1200" height="760" fill="url(#bg)"/>
  <rect width="1200" height="760" fill="url(#lamp)"/>
  <rect width="1200" height="760" fill="url(#grain)"/>
  <path d="M28 76V28h48m1048 0h48v48M28 684v48h48m1048 0h48v-48" stroke="#6f7f96"/>
"""

TAIL = """  <path d="M0 760 420 250h150L240 760z" fill="#dfe9ff" fill-opacity=".025"/>
  <radialGradient id="vig" cx="0" cy="0" r="1" gradientTransform="translate(600 380) scale(700 460)" gradientUnits="userSpaceOnUse"><stop stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".62"/></radialGradient>
  <rect width="1200" height="760" fill="url(#vig)"/>
</svg>
"""


def label(x, y, text, size=13, color="#9fb0c9", spacing=3, family="monospace"):
    return f'<text x="{x}" y="{y}" fill="{color}" font-family="{family}" font-size="{size}" letter-spacing="{spacing}">{escape(text)}</text>'


def scene_head(lv, kind):
    return (
        label(58, 68, f"X—07 / SCENE {lv['id']:02d} / {kind}", 13)
        + label(58, 112, content[lv["id"]]["title"] + " · 现场留影", 28, "#eef2f9", 3, "sans-serif")
        + label(58, 142, "示意插图：物件位置与光色不参与推理", 13, "#8b9ab2", 1, "sans-serif")
    )


def scene_footer(lv, caption):
    return (
        '<path d="M0 556h1200" stroke="#3d4d63"/><path d="M0 566h1200" stroke="#26313f"/>'
        '<rect x="140" y="596" width="150" height="34" fill="#1b2432" stroke="#4a5a71" transform="rotate(-2 215 613)"/>'
        '<path d="M158 610h116M158 620h74" stroke="#66788f"/>'
        + label(1014, 96, "03:12", 11, "#7d8ea6")
        + label(1004, 74, "PHOTO %02d" % lv["id"], 12, "#7d8ea6")
        + '<path d="M58 660h1084" stroke="#5d6e86"/>'
        + label(58, 690, caption, 14, "#c3d1e6", 2, "sans-serif")
        + label(905, 690, "QIDENG STATION / ARCHIVE DIVISION", 9, "#7d8ea6", 2)
        + '<g transform="rotate(-5 1075 636)"><rect x="978" y="606" width="196" height="56" stroke="#e2798f" stroke-width="2"/><text x="1000" y="642" fill="#f0a0b3" font-family="sans-serif" font-size="19" letter-spacing="4">现场照片</text></g>'
    )


def sheet(x, y, w, h, rot=0, tone="#243043", stroke="#7d8ea6"):
    return (
        f'<g transform="translate({x} {y}) rotate({rot} {w/2} {h/2})" filter="url(#soft)">'
        f'<rect width="{w}" height="{h}" fill="{tone}" stroke="{stroke}"/>'
        f'<rect x="10" y="10" width="{w-20}" height="{h-20}" stroke="#5f7089" stroke-opacity=".5"/>'
        "</g>"
    )


# ── 每关的现场主体 ────────────────────────────────────────────
MOTIF = {}

MOTIF[2] = """
  <g filter="url(#soft)"><rect x="180" y="150" width="520" height="470" fill="#1a2534" stroke="#7d8ea6"/>
  <rect x="210" y="182" width="460" height="406" stroke="#5d6f88"/>
  <path d="M214 400h452" stroke="#46566d" stroke-dasharray="3 6"/>
  <rect x="246" y="430" width="120" height="128" fill="#16202c" stroke="#4a5a71"/>
  <path d="M260 452h92M260 470h68M260 488h84" stroke="#4d5f78"/>
  <circle cx="512" cy="386" r="7" stroke="#9fb0c9"/><path d="M512 393v22" stroke="#9fb0c9"/>
  <rect x="286" y="214" width="308" height="26" fill="#7c1724" fill-opacity=".55" stroke="#c34456"/>
  <rect x="700" y="300" width="90" height="150" fill="#101722" stroke="#8798b0"/>
  <rect x="716" y="322" width="58" height="42" fill="#0b1119" stroke="#5f7089"/>
  <circle cx="745" cy="398" r="9" fill="#e2798f" filter="url(#glow)"/>
  <path d="M700 300h-40v150h40" stroke="#7d8ea6"/>
  <g transform="translate(760 210) rotate(9)"><rect width="210" height="120" fill="#26313f" stroke="#8e9fb8"/>
  <rect x="14" y="16" width="52" height="34" fill="#33455c"/><path d="M14 76h180M14 92h120" stroke="#7f90a9"/>
  <text x="80" y="42" fill="#f0a0b3" font-family="sans-serif" font-size="15">VISITOR / 已注销</text></g>
  <path d="M214 560c80-26 240-26 452 0" stroke="#5d6f88" stroke-dasharray="6 7"/>
  <text x="214" y="606" fill="#8fa0b8" font-family="monospace" font-size="12">DATA ROOM / SEALED DOOR</text></g>
"""

MOTIF[3] = """
  <g filter="url(#soft)"><rect x="150" y="170" width="900" height="360" fill="#20293a" stroke="#8798b0"/>
  <path d="M150 230h900" stroke="#7f90a9"/><path d="M150 386h900" stroke="#5d6f88"/>
  <path d="M330 230v300M520 230v300M710 230v300M880 230v300" stroke="#46566d"/>
  <text x="182" y="212" fill="#c6d5ea" font-family="monospace" font-size="14" letter-spacing="2">物资账 / 停机前调拨</text>
  <g fill="#8ea0ba" font-family="monospace" font-size="15">
    <text x="182" y="276">甲 校准件 × 2</text><text x="362" y="276">乙 滤芯 × 6</text><text x="552" y="276">丙 记录带 × 3</text></g>
  <g fill="#a9bad2" font-family="monospace" font-size="15">
    <text x="182" y="336">甲 校准件 × 3</text><text x="362" y="336">乙 滤芯 × 4</text><text x="552" y="336">丙 记录带 × 1</text></g>
  <circle cx="610" cy="330" r="46" stroke="#e2798f" stroke-width="2" transform="rotate(-6 610 330)" filter="url(#glow)"/>
  <text x="182" y="440" fill="#8fa0b8" font-family="monospace" font-size="12">STOCK LEDGER / PAGE 03</text></g>
"""

MOTIF[4] = """
  <g filter="url(#soft)"><rect x="200" y="200" width="800" height="300" fill="#1b2431" stroke="#7d8ea6"/>
  <g transform="rotate(-3 330 350)"><rect x="250" y="250" width="200" height="200" fill="#e6dfcd" stroke="#a89f8a"/>
  <text x="300" y="330" fill="#2b3340" font-family="sans-serif" font-size="64">甲</text><text x="278" y="392" fill="#5d6470" font-family="sans-serif" font-size="18">第一位</text></g>
  <g transform="rotate(4 590 350)"><rect x="500" y="250" width="200" height="200" fill="#e6dfcd" stroke="#a89f8a"/>
  <text x="550" y="330" fill="#2b3340" font-family="sans-serif" font-size="64">乙</text><text x="528" y="392" fill="#5d6470" font-family="sans-serif" font-size="18">第二位</text></g>
  <g transform="rotate(-2 830 350)"><rect x="750" y="250" width="200" height="200" fill="#e6dfcd" stroke="#a89f8a"/>
  <text x="800" y="330" fill="#2b3340" font-family="sans-serif" font-size="64">丙</text><text x="778" y="392" fill="#5d6470" font-family="sans-serif" font-size="18">第三位</text></g>
  <circle cx="880" cy="262" r="10" fill="#e2798f" filter="url(#glow)"/></g>
"""

MOTIF[5] = """
  <g filter="url(#soft)"><circle cx="320" cy="330" r="130" fill="#131b26" stroke="#8b9cb4" stroke-width="3"/>
  <circle cx="320" cy="330" r="6" fill="#e2798f"/><path d="M320 330V236" stroke="#e6edf7" stroke-width="4"/><path d="M320 330l64 42" stroke="#e2798f" stroke-width="4"/>
  <g fill="#7f90a9" font-family="monospace" font-size="16"><text x="312" y="216">00</text><text x="432" y="336">03</text><text x="312" y="456">06</text><text x="196" y="336">09</text></g>
  <rect x="540" y="200" width="520" height="330" fill="#1b2431" stroke="#7d8ea6"/>
  <path d="M540 258h520M540 316h520M540 374h520M540 432h520" stroke="#46566d"/>
  <path d="M700 200v330" stroke="#46566d"/>
  <g fill="#a9bad2" font-family="monospace" font-size="14"><text x="562" y="240">18:00</text><text x="562" y="298">19:00</text><text x="562" y="356">20:00</text><text x="562" y="414">21:00</text><text x="562" y="470">22:00</text></g>
  <g fill="#c6d5ea" font-family="sans-serif" font-size="13"><text x="722" y="240">值班 / 陈禾</text><text x="722" y="298">交接 / 设备隔离</text><text x="722" y="356">数据室 / 有人</text><text x="722" y="414">巡查 / 空</text><text x="722" y="470">复核 / 待办</text></g>
  <rect x="716" y="340" width="330" height="34" stroke="#e2798f" stroke-dasharray="5 4"/></g>
"""

MOTIF[6] = """
  <g filter="url(#soft)">
  <g transform="rotate(-4 300 350)"><rect x="170" y="210" width="260" height="300" fill="#e6dfcd" stroke="#a89f8a"/>
  <text x="196" y="256" fill="#43474f" font-family="sans-serif" font-size="14">证词 / 陈禾</text>
  <path d="M196 286h206M196 316h180M196 346h200M196 376h150" stroke="#8d8a7e"/></g>
  <g transform="rotate(2 590 340)"><rect x="460" y="190" width="260" height="320" fill="#e2dbc7" stroke="#a89f8a"/>
  <text x="486" y="236" fill="#43474f" font-family="sans-serif" font-size="14">证词 / 周宁</text>
  <path d="M486 266h206M486 296h170M486 326h196M486 356h140M486 386h180" stroke="#8d8a7e"/></g>
  <g transform="rotate(-2 880 350)"><rect x="750" y="220" width="260" height="290" fill="#e8e1cf" stroke="#a89f8a"/>
  <text x="776" y="266" fill="#43474f" font-family="sans-serif" font-size="14">证词 / 许闻</text>
  <path d="M776 296h206M776 326h160M776 356h190" stroke="#8d8a7e"/>
  <path d="M776 300h120" stroke="#c02f3f" stroke-width="2"/></g>
  <circle cx="960" cy="300" r="12" fill="#e2798f" filter="url(#glow)"/></g>
"""

MOTIF[7] = """
  <g filter="url(#soft)"><rect x="220" y="180" width="760" height="360" fill="#1a2331" stroke="#8798b0"/>
  <text x="250" y="222" fill="#c6d5ea" font-family="monospace" font-size="14" letter-spacing="2">对照表 / 第七码协议</text>
  <path d="M220 244h760" stroke="#5d6f88"/>
  <g fill="#a9bad2" font-family="monospace" font-size="20">
    <text x="270" y="300">1 · 甲</text><text x="470" y="300">2 · 乙</text><text x="670" y="300">3 · 丙</text>
    <text x="270" y="380">4 · 丁</text><text x="470" y="380">5 · 戊</text><text x="670" y="380">6 · 己</text></g>
  <g stroke="#5d6f88"><path d="M250 320h660M250 400h660"/></g>
  <g transform="translate(840 420)"><circle r="76" fill="#101822" stroke="#8b9cb4" stroke-width="3"/>
  <circle cx="0" cy="-46" r="5" fill="#e2798f"/><path d="M0 0V-34" stroke="#e6edf7" stroke-width="4"/></g>
  <text x="252" y="492" fill="#e2798f" font-family="monospace" font-size="14">CODE TABLE / SEALED</text></g>
"""

MOTIF[8] = """
  <g filter="url(#soft)">
  <rect x="150" y="200" width="420" height="340" fill="#e2dbc7" stroke="#a89f8a"/>
  <text x="180" y="244" fill="#43474f" font-family="sans-serif" font-size="15">纸面记录 / 交接单</text>
  <path d="M180 280h350M180 312h300M180 344h330M180 376h260M180 408h310M180 440h200" stroke="#8d8a7e"/>
  <rect x="640" y="200" width="410" height="340" fill="#101822" stroke="#6f829c"/>
  <rect x="660" y="220" width="370" height="300" fill="#0a1019" stroke="#3d4d64"/>
  <path d="M690 280h310M690 330h250M690 380h290M690 430h210" stroke="#33465c"/>
  <text x="690" y="256" fill="#8fa0b8" font-family="monospace" font-size="13">DEVICE LOG / 04</text>
  <circle cx="930" cy="430" r="10" fill="#e2798f" filter="url(#glow)"/>
  <path d="M570 370h70" stroke="#e2798f" stroke-width="2" stroke-dasharray="6 5"/></g>
"""

MOTIF[9] = """
  <g filter="url(#soft)"><rect x="300" y="180" width="600" height="380" fill="#1b2432" stroke="#8798b0"/>
  <rect x="330" y="210" width="540" height="320" stroke="#5d6f88"/>
  <text x="360" y="258" fill="#c6d5ea" font-family="monospace" font-size="14" letter-spacing="2">封存指令 / 权限与时间</text>
  <path d="M360 286h480" stroke="#5d6f88"/>
  <g fill="#a9bad2" font-family="sans-serif" font-size="15">
    <text x="360" y="330">持有人 / 许闻 · W17</text><text x="360" y="368">时段 / 21:00 — 21:40</text><text x="360" y="406">对象 / 对外移交副本</text></g>
  <circle cx="620" cy="392" r="34" fill="none" stroke="#e2798f" stroke-width="2" filter="url(#glow)"/>
  <g transform="rotate(-8 830 500)"><circle cx="830" cy="500" r="54" fill="#7c1724" stroke="#d1495c"/>
  <text x="796" y="506" fill="#ffd7dd" font-family="sans-serif" font-size="15">封存</text></g></g>
"""

MOTIF[10] = """
  <g filter="url(#soft)">
  <rect x="140" y="180" width="920" height="120" fill="#1a2331" stroke="#6f829c"/>
  <rect x="140" y="320" width="920" height="120" fill="#1a2331" stroke="#6f829c"/>
  <rect x="140" y="460" width="920" height="120" fill="#1a2331" stroke="#6f829c"/>
  <g fill="#a9bad2" font-family="monospace" font-size="15">
    <text x="176" y="228">01 入职测试</text><text x="400" y="228">02 失效门禁</text><text x="624" y="228">03 实验账本</text><text x="848" y="228">04 错位标签</text>
    <text x="176" y="368">05 午夜值班</text><text x="400" y="368">06 三人证词</text><text x="624" y="368">07 第七码</text><text x="848" y="368">08 双重记录</text>
    <text x="176" y="508">09 封存指令</text><text x="400" y="508">10 最后一份档案</text></g>
  <g transform="translate(700 470) rotate(-3)"><rect width="330" height="96" fill="#e6dfcd" stroke="#a89f8a"/>
  <text x="22" y="40" fill="#2b3340" font-family="sans-serif" font-size="17">最后一份 / 原件已核对</text>
  <path d="M22 62h250" stroke="#8d8a7e"/></g>
  <circle cx="900" cy="500" r="12" fill="#e2798f" filter="url(#glow)"/></g>
"""

CAPTION = {
    2: "门禁副本与已注销的访客卡并排放在值班台上。",
    3: "停机前的物资账页，数量彼此牵制。",
    4: "三张错位标签被重新钉回挂架。",
    5: "值班钟与交接表，时间被换算成锁位编码。",
    6: "三份证词摊在同一张桌上，只有一份有红笔痕迹。",
    7: "第七码对照表与刻度盘，编码要换成数字才成立。",
    8: "纸面记录与设备日志描述同一次封存。",
    9: "封存指令上的权限与时段，决定了谁有机会改写。",
    10: "十份档案归位，最后一份仍封着。",
}


def scene(lv):
    lid = lv["id"]
    body = HEAD + scene_head(lv, "EVIDENCE PHOTO") + MOTIF[lid] + scene_footer(lv, CAPTION[lid]) + TAIL
    (OUT / f"level-{lid:02d}-scene.svg").write_text(body, encoding="utf-8")


def original(lv):
    lid = lv["id"]
    c = content[lid]
    fake = next(x["text"] for x in lv["clues"] if x["id"] == lv["false_clue"])
    true_text = c["originalText"]
    body = (
        HEAD
        + label(58, 68, f"X—07 / ORIGINAL DOCUMENT / {lid:02d}", 13)
        + label(58, 112, c["title"] + " · 原件与副本核对", 29, "#edf1fa", 3, "sans-serif")
        + sheet(70, 158, 465, 408, -1)
        + label(146, 207, "工作副本 / 修改后的条件", 16, "#bac7dd", 1, "sans-serif")
        + label(98, 305, "副本记载", 14, "#a7b6cf", 1, "sans-serif")
        + label(98, 359, fake, 32, "#e8edf7", 1, "sans-serif")
        + f'<path d="M95 348h{min(400, len(fake)*34)}" stroke="#f17e95" stroke-width="2"/>'
        + label(98, 433, "与封存原件不一致", 16, "#f3a3b5", 1, "sans-serif")
        + label(98, 514, "WORKING COPY / TRANSCRIPTION", 12, "#acbdd6")
        + sheet(652, 158, 465, 408, 1)
        + label(728, 207, "封存原件 / 入库时的条件", 16, "#d1ddef", 1, "sans-serif")
        + label(680, 305, "原件记载", 14, "#b6c8e2", 1, "sans-serif")
        + label(680, 359, true_text, 32, "#f2f6fc", 1, "sans-serif")
        + label(680, 433, f"{lv['false_clue']} 卡被改写过", 16, "#ffb2c4", 1, "sans-serif")
        + label(680, 514, "SEALED ORIGINAL / TRANSCRIPTION", 12, "#c5d2e8")
        + '<path d="M556 362h74m-15-14 15 14-15 14" stroke="#ef879d" stroke-width="2"/>'
        + label(555, 399, "核对", 13, "#b3c3dc", 1, "sans-serif")
        + '<path d="M65 611h1060" stroke="#687a96"/>'
        + '<circle cx="87" cy="648" r="5" fill="#c5d1e5"/><path d="M104 648h212" stroke="#788ba8"/>'
        + '<circle cx="333" cy="648" r="5" fill="#ed819a"/>'
        + label(76, 680, "入库", 14, "#c6d5ec", 1, "sans-serif")
        + label(316, 680, "更正", 14, "#f2a5b9", 1, "sans-serif")
        + label(405, 652, "更正时间晚于入库时间，副本内容曾被改写。", 16, "#cedaef", 1, "sans-serif")
        + '<g transform="rotate(-6 1012 669)"><rect x="905" y="637" width="217" height="59" stroke="#ec879d" stroke-width="2"/><rect x="911" y="643" width="205" height="47" stroke="#ec879d"/><text x="928" y="675" fill="#f4a3b7" font-family="sans-serif" font-size="21" letter-spacing="5">原件已核对</text></g>'
        + TAIL
    )
    (OUT / f"level-{lid:02d}-original.svg").write_text(body, encoding="utf-8")


for lid in range(2, 11):
    scene(levels[lid])
    original(levels[lid])
print("generated", len(list(OUT.glob("level-*-*.svg"))), "files")
