"""把构建好的小工具目录打成可直接上传的 zip（根目录 index.html + assets/）。

用法：python scripts/pack_release.py --out release/<包名>.zip
默认打包 dist-xhs，先跑

    npm run build:xhs
    python scripts/check_release.py --dir dist-xhs --expect-mode xhs
"""

import argparse
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--dir", default="dist-xhs")
    parser.add_argument("--out", required=True)
    args = parser.parse_args()

    src = ROOT / args.dir
    if not (src / "index.html").exists():
        raise SystemExit(f"FAIL: {args.dir}/index.html 不存在，请先构建")
    out = ROOT / args.out
    out.parent.mkdir(parents=True, exist_ok=True)

    files = sorted(p for p in src.rglob("*") if p.is_file())
    stray = [p for p in files if p.suffix in {".map", ".env"} or p.name.startswith(".")]
    if stray:
        raise SystemExit("FAIL: 包内出现不该上传的文件：" + "、".join(str(p.relative_to(src)) for p in stray))

    # 固定条目顺序与时间戳，同样的构建产物打出同样的包，便于回滚比对。
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
        for path in files:
            info = zipfile.ZipInfo(path.relative_to(src).as_posix(), date_time=(2026, 12, 10, 12, 0, 0))
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = 0o644 << 16
            archive.writestr(info, path.read_bytes())

    print(f"OK: {out.relative_to(ROOT)}（{len(files)} 个文件，{out.stat().st_size / 1024:.1f} KB）")


if __name__ == "__main__":
    main()
