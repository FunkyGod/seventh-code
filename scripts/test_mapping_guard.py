"""回归测试：把任意一行映射改错，validate_pack 必须拒绝。"""
import copy
import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TEMP = ROOT / "data/_mapping_guard_tmp.json"


def run(payload):
    TEMP.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
    try:
        result = subprocess.run(
            [sys.executable, str(ROOT / "scripts/validate_pack.py"), str(TEMP)],
            capture_output=True,
            text=True,
        )
    finally:
        TEMP.unlink(missing_ok=True)
    return result.returncode, result.stdout + result.stderr


def main():
    pack = json.loads((ROOT / "data/packs/02-04.json").read_text(encoding="utf-8"))
    original = copy.deepcopy(pack)
    code, out = run(original)
    assert code == 0, out

    # 第 4 关：把标签指向错误的位次
    for level in pack["levels"]:
        if level["id"] == 4:
            level["mapping"]["rows"][0][1] = "第二位"
    code, out = run(pack)
    assert code != 0 and "映射后与题面数据不一致" in out, out

    # 第 5 关：把时刻换成另一个数字
    pack = json.loads((ROOT / "data/packs/05-07.json").read_text(encoding="utf-8"))
    for level in pack["levels"]:
        if level["id"] == 5:
            level["mapping"]["rows"][1][1] = "5"
    code, out = run(pack)
    assert code != 0, out

    print("OK: 映射表语义校验能拒绝被改错的对照表")


if __name__ == "__main__":
    main()
