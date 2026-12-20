"""核对文档里可机器验证的承诺：开场文案、资源数量、测试总数。

只查能自动判定的项；主观内容（难度、体验）不在这里。
"""

import json
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
fails = []


def fail(msg):
    fails.append(msg)


def check_story_openings():
    voices = {x["id"]: x for x in json.loads((ROOT / "data/voices.json").read_text(encoding="utf-8"))["levels"]}
    content = {x["id"]: x for x in json.loads((ROOT / "data/content.json").read_text(encoding="utf-8"))["levels"]}
    for lid, voice in voices.items():
        if content[lid]["lead"] != voice["lead"]:
            fail(f"L{lid}: content.json 与 voices.json 的 lead 不一致，运行时只会显示 voices 版本")
    text = (ROOT / "docs/05-故事与关卡文案.md").read_text(encoding="utf-8")
    for lid in range(1, 11):
        block = re.search(rf"### {lid:02d} [^\n]+\n开场：([^\n]*)", text)
        if not block:
            fail(f"L{lid}: docs/05 缺少开场行")
            continue
        quoted = block.group(1).strip()
        if not (quoted.startswith("“") and quoted.endswith("”")):
            fail(f"L{lid}: docs/05 开场行不是一整句引文")
            continue
        if quoted[1:-1] != voices[lid]["lead"]:
            fail(f"L{lid}: docs/05 开场与运行时文案不一致")


def check_asset_counts():
    assets = ROOT / "src/assets"
    walls = sorted(assets.glob("level-*-wall.svg"))
    originals = sorted(assets.glob("level-*-original.svg"))
    scenes = sorted(assets.glob("level-*-scene.svg"))
    all_svg = sorted(assets.glob("*.svg"))
    doc = (ROOT / "docs/04-美术与声音规范.md").read_text(encoding="utf-8")
    expect = {
        f"`src/assets/` 共 {len(all_svg)} 张 SVG": "随包 SVG 总数",
        f"| `level-01-wall.svg` … `level-10-wall.svg` | {len(walls)} |": "拼贴板数量",
        f"`level-02-original.svg` … `level-10-original.svg` | {len(originals)} |": "原件图数量",
        f"`level-02-scene.svg` … `level-10-scene.svg` | {len(scenes)} |": "现场图数量",
    }
    for needle, label in expect.items():
        if needle not in doc:
            fail(f"docs/04 的{label}与磁盘不一致（{needle} 不存在）")
    if len(walls) != 10 or len(originals) != 9 or len(scenes) != 9:
        fail(f"资源数量异常：墙图 {len(walls)}，原件 {len(originals)}，现场 {len(scenes)}")


def collected_by_file():
    result = subprocess.run(
        ["npx.cmd" if sys.platform == "win32" else "npx", "playwright", "test", "--list"],
        cwd=ROOT,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        shell=False,
    )
    out = (result.stdout or "") + (result.stderr or "")
    counts = {}
    for name in re.findall(r"^\s*([a-z]+\.spec\.ts):\d+:\d+ ›", out, re.M):
        counts[name] = counts.get(name, 0) + 1
    return counts


def collected_tests():
    result = subprocess.run(
        ["npx.cmd" if sys.platform == "win32" else "npx", "playwright", "test", "--list"],
        cwd=ROOT,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        shell=False,
    )
    out = (result.stdout or "") + (result.stderr or "")
    total = re.search(r"Total:\s*(\d+)\s*tests?", out)
    if total:
        return int(total.group(1))
    listed = re.findall(r"^\s+\[?[\w-]*\]?\s*›", out, re.M)
    return len(listed)


def check_test_counts():
    total = collected_tests()
    if total == 0:
        fail("无法读取 Playwright 用例数量（--list 输出为空）")
        return
    for name, text in (
        ("docs/09", (ROOT / "docs/09-十关实现与验证.md").read_text(encoding="utf-8")),
        ("docs/15", (ROOT / "docs/15-完成度核对.md").read_text(encoding="utf-8")),
    ):
        if f"{total} passed" not in text:
            fail(f"{name} 里的测试总数不是 {total}（Playwright 实际收集 {total} 个）")
    doc09 = (ROOT / "docs/09-十关实现与验证.md").read_text(encoding="utf-8")
    parts = [int(x) for x in re.findall(r"`tests/\w+\.spec\.ts`（(\d+) 项", doc09)]
    if parts and sum(parts) != total:
        fail(f"docs/09 分项合计 {sum(parts)} 与 Playwright 收集的 {total} 不一致")

    by_file = collected_by_file()
    proto = by_file.get("prototype.spec.ts")
    docs08 = (ROOT / "docs/08-第1关原型与验证.md").read_text(encoding="utf-8")
    for value in re.findall(r"当前该文件 (\d+) 项", docs08):
        if proto is not None and int(value) != proto:
            fail(f"docs/08 说 prototype.spec 当前 {value} 项，实际收集 {proto} 个")
    for value in re.findall(r"当前 (\d+) 项", docs08):
        if int(value) != total:
            fail(f"docs/08 说当前 {value} 项，实际用例总数是 {total}")

    # 任何“N 项全部通过 / N passed”都必须等于当前用例总数，除非明确标了“当时”
    for path in sorted((ROOT / "docs").glob("*.md")):
        name = path.stem
        text = path.read_text(encoding="utf-8")
        for line in text.splitlines():
            if "当时" in line or "现为" in line:
                continue
            for claim in re.findall(
                r"(\d+)\s*项全部通过|(\d+)\s*passed|\|(\d+) passed\||总数\s*(\d+)\s*项|共\s*(\d+)\s*项|测试\s*(\d+)\s*项|(\d+)\s*个用例|(\d+)\s*项浏览器测试", line
            ):
                value = next((v for v in claim if v), "")
                if int(value) != total:
                    fail(f"docs/{name}: 出现「{value} 项/passed」，实际用例总数是 {total}")


def main():
    check_story_openings()
    check_asset_counts()
    check_test_counts()
    if fails:
        print("FAIL: 文档与实现不一致")
        for item in fails:
            print("  -", item)
        raise SystemExit(1)
    print("OK: 开场文案、资源数量与测试总数都与实现一致")


if __name__ == "__main__":
    main()
