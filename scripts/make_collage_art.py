"""Generate the per-level collage "case wall" illustrations.

Outputs: src/assets/level-01-wall.svg ... level-10-wall.svg
The wall is decorative: cork board, pinned map, polaroids, clippings, sticky notes
and red yarn. None of the photos, pins or yarn carry a puzzle condition.
Text comes from data/packs/*.json + data/content.json so the artwork never
contradicts the case it belongs to.
"""
import io
import json
import re
from pathlib import Path
from xml.sax.saxutils import escape

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "src/assets"
FONT = "PingFang SC,Microsoft YaHei,sans-serif"
MONO = "ui-monospace,Consolas,monospace"
HAND = "Xingkai SC,STXingkai,Kaiti SC,KaiTi,cursive"

# 十关各自的胶带、图钉、便签字迹与纸张磨损。
DETAILS = {
    1: {"tape": "#e9e0c9", "tape_stripe": None, "tape_rot": -6, "tape_op": .78, "tape_scale": 1.0,
        "pin": "#d8425a", "pin_steel": "#9aa6b8", "pin_size": 6.2,
        "note_bg": "#cbbd8e", "note_ink": "#3c3120", "note_label": "#6b5b35",
        "note_font": "KaiTi,STKaiti,Kaiti SC,cursive", "note_size": 13.5,
        "note_lines": False, "note_line": "#8e8058", "wear": ["stain", "crease", "fray"]},
    2: {"tape": "#b8cbd6", "tape_stripe": None, "tape_rot": -3, "tape_op": .7, "tape_scale": 1.06,
        "pin": "#6f93b0", "pin_steel": "#aebac8", "pin_size": 5.8,
        "note_bg": "#c8dae0", "note_ink": "#1d3446", "note_label": "#496474",
        "note_font": "STKaiti,Kaiti SC,KaiTi,cursive", "note_size": 12.5,
        "note_lines": True, "note_line": "#7f98a3", "wear": ["rust", "fold", "ghost"]},
    3: {"tape": "#a82539", "tape_stripe": "#e85566", "tape_rot": 4, "tape_op": .72, "tape_scale": 1.1,
        "pin": "#c07a3d", "pin_steel": "#b5a38a", "pin_size": 6.4,
        "note_bg": "#e1d9b1", "note_ink": "#4a2520", "note_label": "#765044",
        "note_font": "KaiTi,STKaiti,Kaiti SC,cursive", "note_size": 13,
        "note_lines": True, "note_line": "#8f7c5a", "wear": ["stain", "crease", "scuff"]},
    4: {"tape": "#c9a25c", "tape_stripe": None, "tape_rot": -9, "tape_op": .7, "tape_scale": 0.95,
        "pin": "#b78c45", "pin_steel": "#a5aa96", "pin_size": 5.4,
        "note_bg": "#cfd6b5", "note_ink": "#2f4026", "note_label": "#56674a",
        "note_font": "Xingkai SC,STXingkai,KaiTi,cursive", "note_size": 14,
        "note_lines": True, "note_line": "#7d8b64", "wear": ["ghost", "burn", "hole"]},
    5: {"tape": "#4a4d52", "tape_stripe": None, "tape_rot": 2, "tape_op": .78, "tape_scale": 1.12,
        "pin": "#30343d", "pin_steel": "#9aa1ab", "pin_size": 5.8,
        "note_bg": "#c3d2d1", "note_ink": "#243846", "note_label": "#4c626d",
        "note_font": "KaiTi,STKaiti,cursive", "note_size": 12,
        "note_lines": True, "note_line": "#6e8588", "wear": ["water", "fold", "rust"]},
    6: {"tape": "#d8cfb7", "tape_stripe": None, "tape_rot": -5, "tape_op": .8, "tape_scale": 0.9,
        "pin": "#9d5673", "pin_steel": "#9ba2b0", "pin_size": 6.2,
        "note_bg": "#e0c8c9", "note_ink": "#4a2338", "note_label": "#744e65",
        "note_font": "STXingkai,Xingkai SC,KaiTi,cursive", "note_size": 13,
        "note_lines": False, "note_line": "#b89096", "wear": ["ink", "scuff", "stain"]},
    7: {"tape": "#f0eee8", "tape_stripe": None, "tape_rot": 6, "tape_op": .76, "tape_scale": 0.78,
        "pin": "#b0a181", "pin_steel": "#a8b0bb", "pin_size": 6.4,
        "note_bg": "#d4c4a5", "note_ink": "#3a2d1e", "note_label": "#685743",
        "note_font": "Kaiti SC,KaiTi,STKaiti,cursive", "note_size": 12.5,
        "note_lines": True, "note_line": "#8c795c", "wear": ["burn", "ghost", "fold"]},
    8: {"tape": "#ffffff", "tape_stripe": None, "tape_rot": -2, "tape_op": .42, "tape_scale": 1.06,
        "pin": "#5f9c9a", "pin_steel": "#95aab2", "pin_size": 5.4,
        "note_bg": "#c5dedb", "note_ink": "#1e4646", "note_label": "#4b6d6b",
        "note_font": "STKaiti,KaiTi,Segoe Script,cursive", "note_size": 13.5,
        "note_lines": True, "note_line": "#6b9292", "wear": ["rust", "stain", "hole"]},
    9: {"tape": "#7c1724", "tape_stripe": "#e85566", "tape_rot": -7, "tape_op": .72, "tape_scale": 1.04,
        "pin": "#9b2635", "pin_steel": "#8c95a1", "pin_size": 5.8,
        "note_bg": "#dfc3c4", "note_ink": "#5a1e2a", "note_label": "#814b58",
        "note_font": "Xingkai SC,STXingkai,Kaiti SC,cursive", "note_size": 13,
        "note_lines": False, "note_line": "#b5878b", "wear": ["scuff", "ink", "ghost"]},
    10: {"tape": "#d7c7a6", "tape_stripe": None, "tape_rot": 3, "tape_op": .7, "tape_scale": 1.1,
         "pin": "#a37a50", "pin_steel": "#a3a79f", "pin_size": 6.4,
         "note_bg": "#d8c8a6", "note_ink": "#43321f", "note_label": "#6f5a40",
         "note_font": "KaiTi,STKaiti,Segoe Script,cursive", "note_size": 14,
         "note_lines": True, "note_line": "#836b4c", "wear": ["water", "burn", "fold"]},
}

SCENE_FILE = {1: "intake-evidence-01.svg"}
for _lid in range(2, 11):
    SCENE_FILE[_lid] = f"level-{_lid:02d}-scene.svg"

# 每关从自己的现场照片里取两块不同的画面：一块全景、一块细节。
SCENE_CROPS = {
    1: ((150, 160, 900, 480), (520, 180, 560, 390)),
    2: ((150, 165, 900, 430), (640, 170, 380, 300)),
    3: ((125, 170, 950, 380), (160, 250, 520, 270)),
    4: ((170, 190, 860, 340), (250, 210, 520, 260)),
    5: ((140, 170, 950, 390), (150, 185, 430, 340)),
    6: ((120, 180, 900, 350), (720, 185, 340, 300)),
    7: ((180, 170, 840, 380), (210, 185, 500, 310)),
    8: ((115, 175, 970, 390), (620, 180, 430, 320)),
    9: ((270, 175, 660, 400), (300, 185, 420, 340)),
    10: ((115, 170, 970, 420), (130, 290, 620, 320)),
}


def inline_scene(lid, crop, x, y, w, h, tag=""):
    svg = (OUT / SCENE_FILE[lid]).read_text(encoding="utf-8")
    svg = re.sub(r"<svg[^>]*>", "", svg, count=1).rsplit("</svg>", 1)[0]
    for name in set(re.findall(r'id="([A-Za-z0-9_-]+)"', svg)):
        svg = svg.replace(f'id="{name}"', f'id="s{lid}{tag}-{name}"')
        svg = svg.replace(f"url(#{name})", f"url(#s{lid}{tag}-{name})")
    cx, cy, cw, ch = crop
    return (
        f'<svg x="{x}" y="{y}" width="{w}" height="{h}" viewBox="{cx} {cy} {cw} {ch}" '
        f'preserveAspectRatio="xMidYMid slice">{svg}</svg>'
    )

levels = {
    l["id"]: l
    for l in json.load(io.open(ROOT / "data/levels.json", encoding="utf-8"))["levels"]
}
content = {
    c["id"]: c
    for c in json.load(io.open(ROOT / "data/content.json", encoding="utf-8"))["levels"]
}
packs = {}
for name in ("02-04", "05-07", "08-10"):
    packs.update(
        {
        p["id"]: p
        for p in json.load(io.open(ROOT / f"data/packs/{name}.json", encoding="utf-8"))["levels"]
        }
    )

DEFAULT_MAP = {"title": "入职台 / 局部", "labels": ["工位", "证据台", "核验台", "档案柜"]}
DEFAULT_MEMO = {"title": "交接便签", "text": "先找矛盾，再找答案。所有条件文字都必须完整可读。"}
DEFAULT_CLIP = {"title": "站内通讯 · 节选", "text": "封存器只标记“恰好一张条件卡被改动”，不能定位是哪一张。"}

ENVIRONMENTS = {
    1: {"frame": ("#4b3522", "#1b120b", "#5b4128", "#120c08"), "base": "#241c14", "kind": "cork",
        "ambient": ("#ffd9a0", 600, 0, 760, 480, .10), "beam": ("#dfe9ff", .035), "vig": ("#000", .66)},
    2: {"frame": ("#aab3b8", "#3f484f", "#c5ccd0", "#222a2f"), "base": "#18222a", "kind": "enamel",
        "ambient": ("#cfe6ff", 240, -10, 620, 430, .13), "beam": ("#cfe6ff", .045), "vig": ("#020812", .70)},
    3: {"frame": ("#7f6b3e", "#2a2414", "#b39456", "#171207"), "base": "#17251d", "kind": "baize",
        "ambient": ("#ffd28a", 940, 30, 520, 420, .13), "beam": ("#ffd28a", .035), "vig": ("#0a0602", .68)},
    4: {"frame": ("#8b734a", "#2c261b", "#b0945f", "#151209"), "base": "#23221f", "kind": "concrete",
        "ambient": ("#e8eef0", 600, -20, 680, 400, .10), "beam": ("#e8eef0", .03), "vig": ("#080a0a", .68)},
    5: {"frame": ("#88939b", "#2b3338", "#b8c1c5", "#151a1d"), "base": "#1b2226", "kind": "steel",
        "ambient": ("#7fb0d0", 420, 60, 600, 430, .12), "beam": ("#7fb0d0", .035), "vig": ("#020812", .72)},
    6: {"frame": ("#6b5a4a", "#211a18", "#8c7864", "#0f0b09"), "base": "#241e24", "kind": "plaster",
        "ambient": ("#ffc47c", 760, 10, 560, 440, .12), "beam": ("#ffc47c", .035), "vig": ("#0a050a", .70)},
    7: {"frame": ("#5b1f28", "#180f12", "#7c2a35", "#0b0608"), "base": "#141213", "kind": "rubber",
        "ambient": ("#ff6b6b", 600, 30, 620, 440, .10), "beam": ("#ff6b6b", .03), "vig": ("#100202", .74)},
    8: {"frame": ("#4b5a5a", "#20282a", "#6b5842", "#17120c"), "base": "#1b2527", "kind": "split",
        "ambient": ("#b8d9e0", 260, -10, 520, 420, .12), "beam": ("#d8e6de", .035), "vig": ("#020812", .70)},
    9: {"frame": ("#9aa3a8", "#2a3238", "#c5ccd0", "#14191d"), "base": "#161e24", "kind": "security",
        "ambient": ("#ffffff", 600, -30, 700, 420, .14), "beam": ("#ffffff", .045), "vig": ("#02060a", .74)},
    10: {"frame": ("#7a5f3a", "#2b1e12", "#a98756", "#120c07"), "base": "#2a2017", "kind": "wood",
         "ambient": ("#ffd9a0", 550, 20, 640, 430, .12), "beam": ("#ffd9a0", .03), "vig": ("#0a0603", .68)},
}


def env_defs(lid):
    e = ENVIRONMENTS[lid]
    frame = e["frame"]
    wall_id = f"wall{lid}"
    if e["kind"] == "split":
        wall = (
            f'<linearGradient id="{wall_id}" x2="1200" y2="0" gradientUnits="userSpaceOnUse">'
            '<stop stop-color="#1e2a2c"/><stop offset=".52" stop-color="#1e2a2c"/>'
            '<stop offset=".521" stop-color="#2a2118"/><stop offset="1" stop-color="#2a2118"/>'
            "</linearGradient>"
        )
    else:
        if e["kind"] == "cork":
            inner = ('<circle cx="5" cy="6" r="1.5" fill="#a37c4d" fill-opacity=".13"/>'
                     '<circle cx="17" cy="13" r="2.1" fill="#6f4f2e" fill-opacity=".15"/>'
                     '<circle cx="24" cy="4" r=".9" fill="#d0a56b" fill-opacity=".12"/>'
                     '<circle cx="9" cy="22" r="1.2" fill="#000" fill-opacity=".15"/>')
            size = "26 26"
        elif e["kind"] == "enamel":
            inner = ('<path d="M0 21h42M21 0v42" stroke="#ffffff08" stroke-width="1"/>'
                     '<path d="M0 12c10 4 22-3 42 2" stroke="#dfe8f00d" stroke-width="7"/>'
                     '<circle cx="7" cy="31" r="1.4" fill="#ffffff0b"/>')
            size = "42 42"
        elif e["kind"] == "baize":
            inner = ('<circle cx="2" cy="2" r=".9" fill="#6f9a7a33"/>'
                     '<circle cx="5" cy="5" r=".7" fill="#00000020"/>'
                     '<circle cx="1" cy="6" r=".6" fill="#a3c3a822"/>')
            size = "7 7"
        elif e["kind"] == "concrete":
            inner = ('<circle cx="5" cy="7" r="1.3" fill="#ffffff0a"/>'
                     '<circle cx="18" cy="14" r="1.8" fill="#00000022"/>'
                     '<circle cx="11" cy="21" r=".9" fill="#ffffff07"/>'
                     '<path d="M0 12h24" stroke="#00000012"/>')
            size = "24 24"
        elif e["kind"] == "steel":
            inner = ('<path d="M2 0v5M4 0v5" stroke="#ffffff0b" stroke-width=".7"/>'
                     '<path d="M0 0v5" stroke="#00000018" stroke-width="1.4"/>')
            size = "5 5"
        elif e["kind"] == "plaster":
            inner = ('<circle cx="9" cy="13" r="4" fill="#ffffff06"/>'
                     '<circle cx="44" cy="31" r="6" fill="#00000014"/>'
                     '<path d="M13 22c8 6 13 18 24 22s15 7 28 3" stroke="#ffffff0a" stroke-width="1"/>'
                     '<path d="M40 48c-6-5-5-13 4-17" stroke="#00000016" stroke-width="1.2"/>')
            size = "64 64"
        elif e["kind"] == "rubber":
            inner = ('<path d="M0 7h14M7 0v14" stroke="#ffffff06" stroke-width="1"/>')
            size = "14 14"
        elif e["kind"] == "security":
            inner = ('<path d="M0 15h30M15 0v30" stroke="#dfe8f011" stroke-width="1"/>'
                     '<circle cx="6" cy="6" r="1.1" fill="#ffffff10"/>')
            size = "30 30"
        elif e["kind"] == "wood":
            inner = ('<path d="M2 0c3 40-2 80 1 120M8 0c-2 40 3 80-1 120M15 0c2 40-3 80 2 120" stroke="#ffffff08" stroke-width="1.2"/>'
                     '<path d="M5 0c-2 50 3 80-1 120" stroke="#00000020" stroke-width="2"/>')
            size = "18 120"
        else:
            inner, size = "", "20 20"
        wall = (
            f'<pattern id="{wall_id}" width="{size.split()[0]}" height="{size.split()[1]}" patternUnits="userSpaceOnUse">'
            f"{inner}</pattern>"
        )
    return (
        '<defs>'
        f'<linearGradient id="frame{lid}" x2="0" y2="760" gradientUnits="userSpaceOnUse">'
        f'<stop stop-color="{frame[0]}"/><stop offset=".38" stop-color="{frame[1]}"/>'
        f'<stop offset=".66" stop-color="{frame[2]}"/><stop offset="1" stop-color="{frame[3]}"/>'
        "</linearGradient>"
        + wall
        + f'<radialGradient id="ambient{lid}" cx="0" cy="0" r="1" gradientTransform="translate({e["ambient"][1]} {e["ambient"][2]}) scale({e["ambient"][3]} {e["ambient"][4]})" gradientUnits="userSpaceOnUse">'
        + f'<stop stop-color="{e["ambient"][0]}" stop-opacity="{e["ambient"][5]}"/><stop offset="1" stop-color="{e["ambient"][0]}" stop-opacity="0"/>'
        + "</radialGradient>"
        + (
            f'<radialGradient id="ambient{lid}b" cx="0" cy="0" r="1" gradientTransform="translate(940 0) scale(520 420)" gradientUnits="userSpaceOnUse">'
            '<stop stop-color="#ffd9a0" stop-opacity=".12"/><stop offset="1" stop-color="#ffd9a0" stop-opacity="0"/>'
            "</radialGradient>"
            if lid == 8
            else ""
        )
        + f'<radialGradient id="vig{lid}" cx="0" cy="0" r="1" gradientTransform="translate(600 380) scale(760 480)" gradientUnits="userSpaceOnUse">'
        + f'<stop stop-color="{e["vig"][0]}" stop-opacity="0"/><stop offset="1" stop-color="{e["vig"][0]}" stop-opacity="{e["vig"][1]}"/>'
        + "</radialGradient></defs>"
    )


DEFS = """  <defs>
    <linearGradient id="wood" x2="0" y2="760" gradientUnits="userSpaceOnUse"><stop stop-color="#3a2a1d"/><stop offset=".45" stop-color="#241a12"/><stop offset="1" stop-color="#140e09"/></linearGradient>
    <pattern id="woodgrain" width="240" height="760" patternUnits="userSpaceOnUse"><path d="M22 0c8 120-9 240 4 380 10 108-4 260 2 380M68 0c-7 140 11 240-3 380M118 0c9 120-6 260 5 380M176 0c-8 160 10 240-2 380M214 0c7 120-5 280 4 380" stroke="#ffffff08" stroke-width="1.4"/><path d="M42 0c6 150-7 230 3 380M150 0c-6 140 8 260-1 380" stroke="#00000033" stroke-width="2"/></pattern>
    <pattern id="cork" width="26" height="26" patternUnits="userSpaceOnUse"><circle cx="5" cy="6" r="1.5" fill="#a37c4d" fill-opacity=".11"/><circle cx="17" cy="13" r="2.1" fill="#6f4f2e" fill-opacity=".13"/><circle cx="24" cy="4" r=".9" fill="#d0a56b" fill-opacity=".1"/><circle cx="9" cy="22" r="1.2" fill="#000000" fill-opacity=".13"/><path d="M0 18l26 5" stroke="#ffffff05"/></pattern>
    <pattern id="grain" width="6" height="6" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r=".6" fill="#ffffff" fill-opacity=".055"/></pattern>
    <pattern id="halftone" width="5" height="5" patternUnits="userSpaceOnUse"><circle cx="1.4" cy="1.4" r=".55" fill="#000000" fill-opacity=".13"/></pattern>
    <filter id="paperShadow" x="-18%" y="-18%" width="136%" height="142%"><feDropShadow dx="2" dy="11" stdDeviation="9" flood-color="#000" flood-opacity=".62"/></filter>
    <filter id="softShadow" x="-18%" y="-18%" width="136%" height="142%"><feDropShadow dx="0" dy="5" stdDeviation="5" flood-color="#000" flood-opacity=".5"/></filter>
    <filter id="glow" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="6" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
    <filter id="blurred"><feGaussianBlur stdDeviation="1.6"/></filter>
    <linearGradient id="photoGlow" x2="0" y2="1"><stop stop-color="#263b58"/><stop offset=".6" stop-color="#0d1420"/><stop offset="1" stop-color="#070a0f"/></linearGradient>
    <radialGradient id="photoVignette" cx="0" cy="0" r="1" gradientTransform="translate(101 84) scale(96 72)" gradientUnits="userSpaceOnUse"><stop stop-color="#000" stop-opacity="0"/><stop offset=".65" stop-color="#000" stop-opacity=".12"/><stop offset="1" stop-color="#000" stop-opacity=".72"/></radialGradient>
  </defs>
"""


def text(x, y, s, size=14, color="#e8e2d1", family=FONT, spacing=0, weight="400", opacity=1):
    return (
        f'<text x="{x}" y="{y}" fill="{color}" font-family="{family}" font-size="{size}" '
        f'letter-spacing="{spacing}" font-weight="{weight}" opacity="{opacity}">{escape(s)}</text>'
    )


def wrap(s, n):
    lines = []
    current = ""
    for ch in s:
        current += ch
        if len(current) >= n:
            lines.append(current)
            current = ""
    if current:
        lines.append(current)
    return lines[:5]


def tape(x, y, w=64, h=20, rot=-8, tone="#e9e0c9", stripe=None, op=.82, scale=1.0):
    w = int(w * scale)
    h = int(h * scale)
    stripes = ""
    if stripe:
        for i in range(4, w, 9):
            stripes += f'<rect x="{i}" y="-2" width="4.5" height="{h+4}" fill="{stripe}" opacity=".55"/>'
    return (
        f'<g transform="translate({x} {y}) rotate({rot})" opacity="{op}" data-tape="{tone}">'
        f'<rect width="{w}" height="{h}" fill="{tone}" fill-opacity=".78"/>'
        + stripes
        + f'<path d="M0 0h{w}v{h}H0z" fill="none" stroke="#ffffff33"/>'
        f'<path d="M{w*0.12:.1f} 0v{h}M{w*0.86:.1f} 0v{h}" stroke="#00000018"/>'
        "</g>"
    )


def pin(x, y, steel=False, tone=None, size=None):
    if tone:
        pin_fill = tone
    else:
        pin_fill = "#9aa6b8" if steel else "#d8425a"
    r = size or 6.2
    return (
        f'<g transform="translate({x} {y})" filter="url(#softShadow)" data-pin="{pin_fill}">'
        f'<circle r="{r}" fill="{pin_fill}"/>'
        f'<circle cx="-1.6" cy="-2" r="{r*0.34:.2f}" fill="#fff" fill-opacity=".55"/>'
        f'<path d="M0 {r*0.8:.2f}v9" stroke="#5f2a32" stroke-width="1.2" opacity=".55"/>'
        "</g>"
    )


def paper_wear(w, h, lid, types):
    """Deterministic paper damage: each level uses a different set/offset."""
    shapes = []
    for k, kind in enumerate(types[:3]):
        dx = (lid % 3) * 5 + k * 3
        dy = (lid % 2) * 4 + k * 2
        if kind in ("stain", "water"):
            cx = w * .64 - dx
            cy = h * .58 + dy
            rx = max(18, min(w, h) * .21)
            shapes.append(
                f'<g class="paperWear" data-wear="{kind}"><ellipse cx="{cx:.1f}" cy="{cy:.1f}" rx="{rx:.1f}" ry="{rx*.72:.1f}" fill="#6b4a22" opacity=".10"/>'
                f'<ellipse cx="{cx:.1f}" cy="{cy:.1f}" rx="{rx*.78:.1f}" ry="{rx*.55:.1f}" fill="none" stroke="#6b4a22" stroke-width="2.2" opacity=".22"/></g>'
            )
        elif kind == "rust":
            cx = w * .82 - dx
            cy = h * .2 + dy
            shapes.append(
                f'<g class="paperWear" data-wear="rust"><ellipse cx="{cx:.1f}" cy="{cy:.1f}" rx="{9 + k:.1f}" ry="{7 + k:.1f}" fill="#8a4a1e" opacity=".38" filter="url(#blurred)"/>'
                f'<circle cx="{cx+2:.1f}" cy="{cy-1:.1f}" r="2.2" fill="#5f2f14" opacity=".38"/></g>'
            )
        elif kind == "fold":
            if lid % 2 == 0:
                points = f"{w} 0 {w-30} 0 {w} 30"
            else:
                points = "0 0 30 0 0 30"
            shapes.append(
                f'<g class="paperWear" data-wear="fold"><path d="M{points}z" fill="#b7ac94" opacity=".85"/>'
                f'<path d="M{points.split()[0]} {points.split()[1]} L{points.split()[2]} {points.split()[3]}" stroke="#ffffff55"/></g>'
            )
        elif kind == "ghost":
            gw = min(72, w * .22)
            shapes.append(
                f'<g class="paperWear" data-wear="ghost"><rect x="{w*.08+dx:.1f}" y="{h*.22+dy:.1f}" width="{gw:.1f}" height="16" fill="#ffffff30" stroke="#8b7b57" stroke-opacity=".28" stroke-dasharray="3 3" transform="rotate(-6)"/></g>'
            )
        elif kind == "hole":
            cx = w * .74 + dx
            cy = h * .72 - dy
            shapes.append(
                f'<g class="paperWear" data-wear="hole"><ellipse cx="{cx:.1f}" cy="{cy:.1f}" rx="5" ry="4" fill="#0a0806" opacity=".9"/><ellipse cx="{cx:.1f}" cy="{cy:.1f}" rx="8" ry="7" fill="none" stroke="#6f5c40" stroke-width="1.2" opacity=".3"/></g>'
            )
        elif kind == "scuff":
            shapes.append(
                f'<g class="paperWear" data-wear="scuff"><path d="M{w-2} {h*.22}l-7 {h*.18} 5 {h*.22}-7 {h*.18} 8 3z" fill="#000" opacity=".16"/></g>'
            )
        elif kind == "ink":
            shapes.append(
                f'<g class="paperWear" data-wear="ink"><ellipse cx="{w*.14+dx:.1f}" cy="{h*.78-dy:.1f}" rx="26" ry="15" fill="#12243c" opacity=".22" filter="url(#blurred)"/></g>'
            )
        elif kind == "press":
            shapes.append(
                f'<g class="paperWear" data-wear="press"><path d="M12 {h*.54:.1f}h{w*.7:.1f}" stroke="#ffffff55" stroke-width="1.4"/><path d="M12 {h*.55:.1f}h{w*.7:.1f}" stroke="#00000016"/></g>'
            )
        elif kind == "burn":
            cx = w * .9 - dx
            cy = h * .16 + dy
            shapes.append(
                f'<g class="paperWear" data-wear="burn"><ellipse cx="{cx:.1f}" cy="{cy:.1f}" rx="12" ry="9" fill="#0a0705" opacity=".66"/><ellipse cx="{cx:.1f}" cy="{cy:.1f}" rx="16" ry="13" fill="#5c3416" opacity=".2"/></g>'
            )
        elif kind == "fray":
            shapes.append(
                f'<g class="paperWear" data-wear="fray"><path d="M{w-1} {h*.25}l4 12-5 13 4 13-6 13 3 12-4 10" fill="#bda57e" opacity=".5"/></g>'
            )
    return "".join(shapes)


def polaroid(x, y, rot, title, caption, photo_svg, lid):
    w, h = 202, 238
    d = DETAILS[lid]
    return (
        f'<g transform="translate({x} {y}) rotate({rot} {w/2} {h/2})" filter="url(#paperShadow)">'
        f'<rect width="{w}" height="{h}" fill="#eee8d8"/>'
        f'<rect x="11" y="11" width="{w-22}" height="168" fill="#080b10"/>'
        + photo_svg
        + f'<rect x="11" y="11" width="{w-22}" height="168" fill="url(#photoVignette)" opacity=".66"/>'
        + f'<rect x="11" y="11" width="{w-22}" height="168" fill="none" stroke="#00000077"/>'
        + f'<circle cx="{w-38}" cy="30" r="4" fill="#e85566" opacity=".8"/>'
        + tape(62, -5, 78, 19, d["tape_rot"], d["tape"], d["tape_stripe"], d["tape_op"], d["tape_scale"])
        + text(18, 202, title, 13, "#3d3528", FONT, 1, "600")
        + text(18, 224, caption[:17], 11, d["note_ink"], d["note_font"], 0, "400", 0.8)
        + "</g>"
    )


def map_card(x, y, m, lid, rot=-2.4):
    w, h = 420, 302
    d = DETAILS[lid]
    positions = [(58, 94), (196, 70), (318, 158), (146, 226)]
    labels = (m.get("labels") or [])[:4]
    while len(labels) < 4:
        labels.append("")
    plan = (
        f'<rect x="20" y="46" width="380" height="212" fill="#e2dac5" stroke="#9d927e"/>'
        f'<path d="M20 46h380v212H20z" fill="none"/>'
        f'<path d="M36 120h348M36 170h348M132 62v196M260 62v196" stroke="#b7ac96" stroke-width="1.2"/>'
        f'<path d="M56 138h60v28H56zM204 138h42v28h-42zM276 78h74v34h-74zM276 186h74v44h-74z" fill="#cfc5ad" stroke="#a79c86"/>'
        f'<path d="M116 152h88M246 152h30M313 112v74" stroke="#8e8370" stroke-dasharray="4 5"/>'
        f'<path d="M58 94C110 84 128 120 196 108s100 12 122 50" fill="none" stroke="#a6283a" stroke-width="2.4" opacity=".72"/>'
        f'<path d="M196 108c40 56 92 66 122 50" fill="none" stroke="#a6283a" stroke-width="1.8" opacity=".5" stroke-dasharray="6 6"/>'
    )
    for i, (px, py) in enumerate(positions):
        plan += pin(px, py, steel=(i == 2), tone=(d["pin_steel"] if i == 2 else d["pin"]), size=d["pin_size"])
        plan += text(px + 10, py + 4, labels[i], 11, "#3f3a30", FONT)
        plan += f'<path d="M{px} {py + 14}v12" stroke="#8b3540" stroke-width=".8" opacity=".35"/>'
    plan += (
        text(32, 66, "NO SCALE", 8, "#756b5a", MONO, 2)
        + text(32, 250, "示意图 · 不参与推理", 8.5, "#7a705e", FONT)
        + f'<path d="M270 246h88" stroke="#6f6655"/><path d="M270 242v8M358 242v8" stroke="#6f6655"/>'
        + text(300, 240, "10 M", 8, "#756b5a", MONO, 1)
    )
    return (
        f'<g transform="translate({x} {y}) rotate({rot} {w/2} {h/2})" filter="url(#paperShadow)">'
        f'<rect width="{w}" height="{h}" fill="#d9d0ba"/>'
        f'<rect x="0" y="0" width="{w}" height="{h}" fill="url(#halftone)" opacity=".25"/>'
        + paper_wear(w, h, lid, [d["wear"][0], d["wear"][1]])
        + tape(150, -8, 92, 21, d["tape_rot"] + 8, d["tape"], d["tape_stripe"], d["tape_op"], d["tape_scale"])
        + text(24, 28, f"X-07 / CASE MAP / {lid:02d}", 9.5, "#4d473a", MONO, 2)
        + text(24, 42, m.get("title", "现场方位 / 局部"), 12, "#2e2a22", FONT, 1, "600")
        + plan
        + "</g>"
    )


def clipping(x, y, title, body, lid, rot=1.7):
    w, h = 372, 232
    d = DETAILS[lid]
    lines = wrap(body, 15)
    rows = "".join(
        text(22 + (i % 2) * 176, 118 + (i // 2) * 17, " ".join(ln), 8.2, "#4a463d", FONT, 0, "400", .82)
        for i, ln in enumerate(lines[:8])
    )
    return (
        f'<g transform="translate({x} {y}) rotate({rot} {w/2} {h/2})" filter="url(#paperShadow)">'
        f'<rect width="{w}" height="{h}" fill="#d5cebc"/>'
        f'<rect width="{w}" height="{h}" fill="url(#halftone)" opacity=".4"/>'
        f'<path d="M0 0h{w}l-6 8 7 9-8 10 5 8-6 10 7 9-4 8V0z" fill="#d5cebc" opacity=".01"/>'
        + text(22, 34, "栖灯研究站通讯 / QIDENG BULLETIN", 8.5, "#5b5549", MONO, 1.5)
        + '<path d="M20 44h332" stroke="#776f60"/>'
        + text(22, 72, title[:12], 21, "#27241d", FONT, 1.5, "700")
        + text(22, 92, f"第 07 期 · 封存档案 / CASE {lid:02d}", 8, "#6d6658", MONO, 1.3)
        + f'<path d="M20 100h332" stroke="#8b8270" stroke-dasharray="3 4"/>'
        + rows
        + f'<circle cx="300" cy="170" r="35" fill="none" stroke="#af2638" stroke-width="2.2" opacity=".8" transform="rotate(-7 300 170)"/>'
        + text(268, 210, "剪报抄件", 9, "#5b5549", MONO, 1.5, "400", .7)
        + tape(258, -7, 74, 20, d["tape_rot"] + 11, d["tape"], d["tape_stripe"], d["tape_op"], d["tape_scale"])
        + "</g>"
    )


def sticky(x, y, title, body, lid, rot=3.2):
    w, h = 182, 176
    d = DETAILS[lid]
    lines = wrap(body, 9)[:5]
    ruled = ""
    if d["note_lines"]:
        ruled = "".join(
            f'<path d="M16 {62 + i * 22}h150" stroke="{d["note_line"]}" opacity=".35"/>'
            for i in range(5)
        )
    hand = "".join(
        text(18, 58 + i * 22, line, d["note_size"], d["note_ink"], d["note_font"], 0, "400", .9)
        for i, line in enumerate(lines)
    )
    return (
        f'<g transform="translate({x} {y}) rotate({rot} {w/2} {h/2})" filter="url(#paperShadow)">'
        f'<rect width="{w}" height="{h}" fill="{d["note_bg"]}"/>'
        f'<rect width="{w}" height="{h}" fill="#ffffff10"/>'
        + paper_wear(w, h, lid, [d["wear"][2]])
        + f'<path d="M{w} 0l0 26-26-26z" fill="{d["note_bg"]}" opacity=".75"/>'
        + text(16, 30, title[:10], 10, d["note_label"], FONT, 1, "600")
        + f'<path d="M16 40h146" stroke="{d["note_label"]}" stroke-dasharray="4 4"/>'
        + ruled
        + hand
        + pin(26, 6, tone=d["pin"], size=d["pin_size"] * .82)
        + tape(96, -9, 86, 21, d["tape_rot"] - 2, d["tape"], d["tape_stripe"], d["tape_op"], d["tape_scale"])
        + "</g>"
    )


def evidence_card(x, y, lid, rot=-3.4):
    w, h = 186, 164
    d = DETAILS[lid]
    lines = "".join(
        f'<rect x="16" y="{58 + i * 17}" width="{110 - (i % 3) * 18}" height="6" fill="#494439" opacity="{.55 + (i % 2) * .1}"/>'
        for i in range(4)
    )
    return (
        f'<g transform="translate({x} {y}) rotate({rot} {w/2} {h/2})" filter="url(#paperShadow)">'
        f'<rect width="{w}" height="{h}" fill="#ded7c6"/>'
        + paper_wear(w, h, lid, [d["wear"][0], d["wear"][2]])
        + pin(w / 2, 4, tone=d["pin"], size=d["pin_size"] * .85)
        + text(14, 26, f"EVIDENCE / {lid:02d}", 8.5, "#565044", MONO, 1.6)
        + text(14, 44, "条件卡副本", 10.5, "#33302a", FONT, 1, "600")
        + lines
        + f'<circle cx="146" cy="122" r="25" fill="none" stroke="#a6283a" stroke-width="1.6" opacity=".65" transform="rotate(-12 146 122)"/>'
        + text(122, 126, "封存", 11, "#8f2634", FONT, 0, "700", .78)
        + tape(60, -7, 70, 18, d["tape_rot"] + 10, d["tape"], d["tape_stripe"], d["tape_op"], d["tape_scale"])
        + "</g>"
    )


WALL_LAYOUTS = {
    1: {"map": (56, 152, -2.4), "p1": (516, 132, -4.2), "p2": (742, 108, 4.8),
        "clip": (540, 410, 1.7), "sticky": (946, 302, 3.2), "card": (952, 86, -3.4)},
    2: {"map": (700, 152, 2.2), "p1": (100, 130, -3.6), "p2": (100, 380, 3.8),
        "clip": (320, 400, 1.4), "sticky": (480, 100, -2.6), "card": (960, 470, 2.8)},
    3: {"map": (390, 152, -1.4), "p1": (60, 130, -4.8), "p2": (960, 112, 3.2),
        "clip": (60, 450, 2.2), "sticky": (960, 400, -2.4), "card": (760, 500, 1.8)},
    4: {"map": (56, 152, 2.6), "p1": (960, 120, -3.4), "p2": (960, 380, 2.8),
        "clip": (520, 400, -1.8), "sticky": (100, 500, 3.4), "card": (760, 86, -2.2)},
    5: {"map": (700, 150, -1.8), "p1": (60, 130, 3.2), "p2": (60, 360, -2.8),
        "clip": (320, 400, 1.6), "sticky": (480, 100, 2.4), "card": (960, 470, -2.6)},
    6: {"map": (390, 150, 2.4), "p1": (60, 130, -3.2), "p2": (960, 330, 2.6),
        "clip": (60, 450, -2.2), "sticky": (960, 100, 1.8), "card": (760, 480, 3.2)},
    7: {"map": (56, 152, -2.8), "p1": (700, 120, 4.6), "p2": (920, 300, -3.4),
        "clip": (540, 400, 1.2), "sticky": (960, 100, -2.4), "card": (500, 86, 2.6)},
    8: {"map": (680, 152, 2.2), "p1": (100, 130, -4.4), "p2": (100, 360, 3.6),
        "clip": (500, 470, 1.8), "sticky": (480, 100, -2.2), "card": (960, 470, 2.8)},
    9: {"map": (300, 152, -1.2), "p1": (60, 130, -3.8), "p2": (960, 112, 4.2),
        "clip": (60, 470, 2.4), "sticky": (960, 380, -3.2), "card": (760, 500, 1.6)},
    10: {"map": (700, 152, 2.6), "p1": (60, 130, -4.2), "p2": (330, 110, 2.2),
         "clip": (80, 400, -2.6), "sticky": (480, 360, 3.6), "card": (760, 500, -1.8)},
}
YARN_LINKS = {
    1: [("map", "p1"), ("map", "clip"), ("p1", "p2"), ("p2", "card"), ("sticky", "card"), ("clip", "sticky"), ("p1", "clip"), ("map", "p2"), ("map", "card"), ("p1", "card")],
    2: [("map", "p1"), ("map", "clip"), ("p1", "p2"), ("p2", "sticky"), ("card", "sticky")],
    3: [("map", "p1"), ("map", "clip"), ("p1", "p2"), ("p2", "sticky"), ("sticky", "card"), ("clip", "card"), ("p1", "card")],
    4: [("map", "p2"), ("map", "clip"), ("p1", "p2"), ("p1", "sticky"), ("card", "sticky")],
    5: [("map", "p1"), ("map", "clip"), ("p1", "p2"), ("p2", "sticky"), ("clip", "sticky")],
    6: [("map", "p1"), ("map", "clip"), ("p1", "p2"), ("p2", "card"), ("clip", "sticky")],
    7: [("map", "p1"), ("map", "clip"), ("p1", "p2"), ("p2", "card"), ("sticky", "card")],
    8: [("map", "p1"), ("map", "clip"), ("p1", "p2"), ("p2", "sticky"), ("sticky", "card"), ("map", "p2")],
    9: [("map", "p1"), ("map", "clip"), ("p1", "p2"), ("p2", "sticky"), ("card", "sticky"), ("map", "p2"), ("p1", "card")],
    10: [("map", "p1"), ("map", "clip"), ("p1", "p2"), ("p2", "sticky"), ("sticky", "card"), ("p1", "card")],
}


def _segment_hit(a, b, c, d):
    rx, ry = b[0] - a[0], b[1] - a[1]
    sx, sy = d[0] - c[0], d[1] - c[1]
    den = rx * sy - ry * sx
    if abs(den) < 1e-6:
        return None
    t = ((c[0] - a[0]) * sy - (c[1] - a[1]) * sx) / den
    u = ((c[0] - a[0]) * ry - (c[1] - a[1]) * rx) / den
    if t < 0 or t > 1 or u < 0 or u > 1:
        return None
    return (a[0] + t * rx, a[1] + t * ry)


def _yarn_knots(curves, anchors):
    """Sample quadratic yarn curves and return visible crossing points."""
    knots = []
    steps = 22
    points = []
    for (ax, ay, cx, cy, bx, by) in curves:
        pts = []
        for i in range(steps + 1):
            t = i / steps
            u = 1 - t
            pts.append((u * u * ax + 2 * u * t * cx + t * t * bx,
                        u * u * ay + 2 * u * t * cy + t * t * by))
        points.append(pts)
    for i in range(len(curves)):
        for j in range(i + 1, len(curves)):
            for a in range(steps):
                for b in range(steps):
                    hit = _segment_hit(points[i][a], points[i][a + 1],
                                       points[j][b], points[j][b + 1])
                    if not hit:
                        continue
                    if any((hit[0] - x) ** 2 + (hit[1] - y) ** 2 < 16 ** 2
                           for x, y in anchors.values()):
                        continue
                    if any((hit[0] - x) ** 2 + (hit[1] - y) ** 2 < 12 ** 2
                           for x, y in knots):
                        continue
                    knots.append(hit)
    return knots[:6]


def yarn_layer(cfg, lid):
    anchors = {
        "map": (cfg["map"][0] + 64, cfg["map"][1] + 92),
        "p1": (cfg["p1"][0] + 101, cfg["p1"][1] + 84),
        "p2": (cfg["p2"][0] + 101, cfg["p2"][1] + 84),
        "clip": (cfg["clip"][0] + 58, cfg["clip"][1] + 46),
        "sticky": (cfg["sticky"][0] + 92, cfg["sticky"][1] + 42),
        "card": (cfg["card"][0] + 92, cfg["card"][1] + 42),
    }
    paths = []
    curves = []
    for i, (a, b) in enumerate(YARN_LINKS[lid]):
        ax, ay = anchors[a]
        bx, by = anchors[b]
        mx = (ax + bx) / 2
        my = (ay + by) / 2 + (28 if i % 2 else -22)
        curves.append((ax, ay, mx, my, bx, by))
        paths.append(
            f'<path d="M{ax:.1f} {ay:.1f} Q{mx:.1f} {my:.1f} {bx:.1f} {by:.1f}" '
            f'fill="none" stroke="#b42b3c" stroke-width="{2.4 if i % 3 else 2.8}" '
            f'opacity="{0.8 if i % 2 else 0.62}" filter="url(#softShadow)"/>'
        )
    dots = "".join(
        f'<circle cx="{x:.1f}" cy="{y:.1f}" r="4.4" fill="#e7dfcd" stroke="#7c2b39"/>'
        for x, y in anchors.values()
    )
    knots = "".join(
        f'<g class="threadKnot" transform="translate({x:.1f} {y:.1f})">'
        f'<circle r="3.6" fill="#b42b3c" stroke="#f0b3bb" stroke-width=".9"/>'
        f'<circle r="1.25" fill="#2a0d12"/></g>'
        for x, y in _yarn_knots(curves, anchors)
    )
    return f'<g class="yarn" aria-hidden="true">{"".join(paths)}{dots}{knots}</g>'


def build(lid):
    lv = levels[lid]
    c = content[lid]
    p = packs.get(lid, {})
    m = p.get("map") or DEFAULT_MAP
    scraps = p.get("scraps") or []
    memo = next((s for s in scraps if s["kind"] == "memo"), DEFAULT_MEMO)
    clip = next((s for s in scraps if s["kind"] == "clip"), DEFAULT_CLIP)
    photo = next((s for s in scraps if s["kind"] == "photo"), None)
    photo_title = photo["title"] if photo else "现场留影"
    photo_caption = photo["text"] if photo else "材料摆放示意，照片与位置不参与推理。"

    e = ENVIRONMENTS[lid]
    body = DEFS + env_defs(lid)
    body += f'<rect width="1200" height="760" fill="url(#frame{lid})"/>'
    if e["kind"] in ("cork", "wood", "plaster"):
        body += '<rect width="1200" height="760" fill="url(#woodgrain)" opacity=".22"/>'
    body += f'<rect x="18" y="18" width="1164" height="724" fill="{e["base"]}"/>'
    body += f'<rect x="24" y="24" width="1152" height="712" fill="url(#wall{lid})"/>'
    body += f'<rect x="24" y="24" width="1152" height="712" fill="url(#ambient{lid})"/>'
    if lid == 8:
        body += '<rect x="24" y="24" width="1152" height="712" fill="url(#ambient8b)"/>'
    body += '<rect x="24" y="24" width="1152" height="712" fill="#00000018"/>'
    body += '<rect x="30" y="30" width="1140" height="700" fill="none" stroke="#00000055"/>'
    body += '<rect x="24" y="24" width="1152" height="712" fill="#0a0c12" opacity=".12"/>'

    # board header
    body += text(58, 70, f"X—07 / CASE {lid:02d} / COLLAGE BOARD", 11, "#cbb99a", MONO, 2.2)
    body += text(58, 104, lv["title"], 34, "#f1eadb", FONT, 3, "600")
    body += text(58, 126, "案情拼贴 · 证据、照片、剪报与红线", 12, "#b3a996", FONT, 1)
    body += text(1104, 70, "栖灯研究站 / ARCHIVE DIVISION", 8.5, "#a89980", MONO, 1.4, "400", .7)

    # pinned papers: each level gets a different arrangement and its own photos
    cfg = WALL_LAYOUTS[lid]
    crop_a, crop_b = SCENE_CROPS[lid]
    photo_a = inline_scene(lid, crop_a, 11, 11, 180, 168, "a")
    photo_b = inline_scene(lid, crop_b, 11, 11, 180, 168, "b")
    body += map_card(cfg["map"][0], cfg["map"][1], m, lid, cfg["map"][2])
    body += polaroid(*cfg["p1"], photo_title, photo_caption, photo_a, lid)
    body += polaroid(*cfg["p2"], "细节 / DETAIL", "同一张现场照片的第二块取样。", photo_b, lid)
    body += clipping(cfg["clip"][0], cfg["clip"][1], clip["title"], clip["text"], lid, cfg["clip"][2])
    body += sticky(cfg["sticky"][0], cfg["sticky"][1], memo["title"], memo["text"], lid, cfg["sticky"][2])
    body += evidence_card(cfg["card"][0], cfg["card"][1], lid, cfg["card"][2])

    # red yarn: pins on map, photos, clipping, sticky note and condition copy
    body += yarn_layer(cfg, lid)

    # bottom typewritten strip
    body += '<rect x="44" y="676" width="1112" height="40" fill="#d9d0ba" opacity=".92" transform="rotate(-.35 600 696)" filter="url(#softShadow)"/>'
    body += text(64, 703, "材料摆放示意：地图、照片、剪报、便签与红线不参与真假判定。", 12, "#3e392f", FONT, 1)
    body += text(900, 702, f"QIDENG / X-07 / CASE {lid:02d}", 8.5, "#736a5a", MONO, 1.5)
    body += '<g transform="rotate(-6 1072 704)"><rect x="988" y="684" width="168" height="40" fill="none" stroke="#a6283a" stroke-width="1.6"/><text x="1004" y="711" fill="#9e2a3a" font-family="sans-serif" font-size="14" letter-spacing="3">材料拼贴</text></g>'

    # film-noir light + grain + per-level vignette
    body += f'<path d="M0 760 420 250h150L240 760z" fill="{e["beam"][0]}" fill-opacity="{e["beam"][1]}"/>'
    body += '<rect width="1200" height="760" fill="url(#grain)"/>'
    body += f'<rect width="1200" height="760" fill="url(#vig{lid})"/>'
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="760" viewBox="0 0 1200 760" fill="none">{body}</svg>\n'


for lid in range(1, 11):
    body = build(lid)
    (OUT / f"level-{lid:02d}-wall.svg").write_text(body, encoding="utf-8")
print("generated", len(list(OUT.glob("level-*-wall.svg"))), "wall files")
