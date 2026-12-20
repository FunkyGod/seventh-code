"""发布前静态检查：纯前端资源、无远程依赖、体积预算。

用法：先 npm run build，再 python scripts/check_release.py
"""

import argparse
import gzip
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TOTAL_BUDGET = 3 * 1024 * 1024
FIRST_BUDGET = 500 * 1024
ALLOWED_HOSTS = ("www.w3.org",)
# 平台规则 JS-MEDIA-001：系统相册写入必须由可识别的用户手势触发。
# 自动审核会反复判包内写入“不在手势回调里”，因此首版改用下载/长按，包内不得出现这些接口。
FORBIDDEN_APIS = {
    "saveImageToPhotosAlbum": "系统相册图片写入",
    "saveVideoToPhotosAlbum": "系统相册视频写入",
}
# 容器禁止联网。下面两项只出现在 vendored 的 core-js / SystemJS polyfill 里：
# 许可证与错误文档链接、URL polyfill 自检用的字面量，都不会发起任何请求。
# 只对这个 vendor 文件放行，业务代码依旧必须零外链。
VENDOR_FILE_PREFIX = "polyfills-legacy"
VENDOR_HOSTS = ("github.com/zloirock/core-js", "github.com/systemjs/systemjs")
VENDOR_LITERALS = {
    "https://a",
    "https://a#б",
    "https://a/c%20d?a=1&c=3",
    "https://a@b",
    "https://x",
    "https://тест",
}


def vendored_url(path, url):
    if not path.name.startswith(VENDOR_FILE_PREFIX):
        return False
    # 压缩后的字符串用反引号包住，正则会把后面的代码带进来，先截到字面量为准。
    literal = url.split("`")[0].split("'")[0].split('"')[0]
    return literal in VENDOR_LITERALS or any(host in literal for host in VENDOR_HOSTS)


def fail(msg):
    print("FAIL:", msg)
    raise SystemExit(1)


def gz_size(path):
    return len(gzip.compress(path.read_bytes(), 9))


def main(argv=None):
    parser = argparse.ArgumentParser()
    parser.add_argument("--dir", default="dist")
    parser.add_argument("--expect-mode", choices=["browser", "xhs"])
    args = parser.parse_args(argv)
    dist = ROOT / args.dir
    if not (dist / "index.html").exists():
        fail(f"{args.dir}/index.html 不存在，请先构建")
    files = [p for p in dist.rglob("*") if p.is_file()]
    total = sum(p.stat().st_size for p in files)
    print(f"dist 文件 {len(files)} 个，未压缩总计 {total / 1024:.1f} KB")
    if total > TOTAL_BUDGET:
        fail(f"总资产 {total / 1024:.0f} KB 超过 3 MB 预算")

    html = (dist / "index.html").read_text(encoding="utf-8")
    refs = re.findall(r'(?:src|href)="([^"]+)"', html)
    external = [r for r in refs if r.startswith(("http:", "https:", "//"))]
    if external:
        fail(f"index.html 含远程资源：{external[:3]}")
    mode = re.search(r'<meta name="storage-mode" content="([^"]*)"', html)
    if not mode or "%" in mode.group(1):
        fail("index.html 缺少 storage-mode 构建标记")
    if args.expect_mode and mode.group(1) != args.expect_mode:
        fail(f"构建存储模式为 {mode.group(1)}，期望 {args.expect_mode}")
    first = [dist / "index.html"]
    for ref in refs:
        if ref.endswith((".js", ".css")):
            target = (dist / ref.split("?")[0]).resolve()
            if target.exists():
                first.append(target)
    first_gz = sum(gz_size(p) for p in first)
    print(f"首屏（index + js/css）gzip 约 {first_gz / 1024:.1f} KB")
    if first_gz > FIRST_BUDGET:
        fail(f"首屏 gzip {first_gz / 1024:.0f} KB 超过 500 KB 预算")

    network = []
    dynamic = []
    forbidden = []
    for path in files:
        if path.suffix.lower() not in {".html", ".js", ".css", ".svg", ".json"}:
            continue
        text = path.read_text(encoding="utf-8", errors="ignore")
        for api, label in FORBIDDEN_APIS.items():
            if api in text:
                forbidden.append(f"{path.relative_to(dist)}: {api}（{label}）")
        for match in re.finditer(r"https?://[^\s\"'<>)]+", text):
            url = match.group(0)
            if not any(host in url for host in ALLOWED_HOSTS) and not vendored_url(path, url):
                network.append(f"{path.relative_to(dist)}: {url}")
        if re.search(r"\beval\(|new Function\(", text):
            dynamic.append(str(path.relative_to(dist)))
    if network:
        fail("发现远程请求地址：" + "；".join(network[:3]))
    if dynamic:
        fail("发现动态代码：" + "、".join(dynamic[:3]))
    if forbidden:
        fail("包内出现系统相册写入接口：" + "；".join(forbidden[:3]))

    src_dir = ROOT / "src"
    loops = []
    for path in src_dir.rglob("*.ts"):
        text = path.read_text(encoding="utf-8", errors="ignore")
        if "setInterval(" in text or "requestAnimationFrame(" in text:
            loops.append(str(path.relative_to(ROOT)))
    if loops:
        fail("发现持续后台循环（setInterval / requestAnimationFrame）：" + "、".join(loops))

    remote_fonts = [
        p.name
        for p in files
        if p.suffix.lower() in {".woff", ".woff2", ".ttf", ".otf"}
    ]
    if remote_fonts:
        fail("发现字体文件，首版应使用系统字体：" + "、".join(remote_fonts))

    print(f"OK: {args.dir} 资源随包、相对路径、无远程依赖与动态代码；存储模式 {mode.group(1)}；体积预算内")


if __name__ == "__main__":
    sys.exit(main())
