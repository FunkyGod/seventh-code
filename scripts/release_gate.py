"""发布门前置检查：自动项全绿，人工项单独列出，不冒充已通过。"""

import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PYTHON = sys.executable


def run(cmd):
    result = subprocess.run(cmd, cwd=ROOT, capture_output=True, text=True)
    return result.returncode, (result.stdout + result.stderr).strip()


def newest_mtime(*paths):
    latest = 0.0
    for base in paths:
        path = ROOT / base
        if path.is_file():
            latest = max(latest, path.stat().st_mtime)
        elif path.is_dir():
            for item in path.rglob("*"):
                if item.is_file():
                    latest = max(latest, item.stat().st_mtime)
    return latest


def main():
    gates = []
    code, out = run([PYTHON, "scripts/verify_design.py"])
    gates.append(("题库与文档一致性", code == 0, out.splitlines()[-1] if out else ""))
    code, out = run([PYTHON, "scripts/check_release.py", "--dir", "dist", "--expect-mode", "browser"])
    gates.append(("资源体积与无远程依赖（browser）", code == 0, out.splitlines()[-1] if out else ""))
    code, out = run([PYTHON, "scripts/check_release.py", "--dir", "dist-xhs", "--expect-mode", "xhs"])
    gates.append(("xhs 包存储模式与资源", code == 0, out.splitlines()[-1] if out else ""))
    code, out = run([PYTHON, "scripts/check_docs_claims.py"])
    gates.append(("文档承诺与实现一致", code == 0, out.splitlines()[-1] if out else ""))
    last = ROOT / "test-results/.last-run.json"
    if last.exists():
        status = json.loads(last.read_text(encoding="utf-8")).get("status")
        gates.append(("浏览器测试", status == "passed", f"last-run={status}"))
    else:
        gates.append(("浏览器测试", False, "没有 test-results/.last-run.json"))

    source_latest = newest_mtime(
        "src", "data", "index.html", "vite.config.ts", "package.json", ".env.browser", ".env.xhs"
    )
    dist_index = ROOT / "dist/index.html"
    dist_ok = dist_index.exists() and dist_index.stat().st_mtime >= source_latest
    gates.append(("dist 不早于源码", dist_ok, "需要先重新构建" if not dist_ok else "fresh"))
    dist_xhs = ROOT / "dist-xhs/index.html"
    xhs_ok = dist_xhs.exists() and dist_xhs.stat().st_mtime >= source_latest
    gates.append(("dist-xhs 不早于源码", xhs_ok, "需要先重新构建 xhs 包" if not xhs_ok else "fresh"))
    if last.exists():
        tests_ok = last.stat().st_mtime >= dist_index.stat().st_mtime if dist_index.exists() else False
        gates.append(("测试晚于构建", tests_ok, "需要重跑测试" if not tests_ok else "fresh"))

    print("自动发布门：")
    ok = True
    for name, passed, detail in gates:
        print(f"  {'PASS' if passed else 'FAIL'} {name}：{detail}")
        ok = ok and passed

    manual = [
        "真机 iOS/Android：启动、资源、存档重开、返回、低版本、断网、分享取消",
        "320/390px 真机无横向溢出，键盘不遮输入",
        "灰度与静音真机可通关",
        "Builder Hub 发布资格、上传规范与审核已核实",
        "授权清单完整，新增素材已登记",
        "回滚包与 contentVersion 已对齐",
    ]
    print("人工发布门（未执行不能当作通过）：")
    for item in manual:
        print("  TODO " + item)
    if not ok:
        raise SystemExit(1)
    print("自动项全部通过；人工项仍需真机与平台审核。")


if __name__ == "__main__":
    main()
