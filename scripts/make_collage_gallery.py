"""Generate docs/案情拼贴板-全关设计.html from the shipped wall assets.

The gallery is a design deliverable: ten 1200x760 collage boards, their case
layout names and the decorative-only rule. It is intentionally self-contained
(inline SVG, no remote images, fonts or scripts) so the HTML can be previewed
on a phone or another computer through Cindy.
"""
import io
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "docs/案情拼贴板-全关设计.html"
WALL = ROOT / "src/assets"

levels = {
    l["id"]: l
    for l in json.load(io.open(ROOT / "data/levels.json", encoding="utf-8"))["levels"]
}
packs = {}
for name in ("02-04", "05-07", "08-10"):
    for p in json.load(
        io.open(ROOT / f"data/packs/{name}.json", encoding="utf-8")
    )["levels"]:
        packs[p["id"]] = p

LAYOUT = {
    1: ("INTAKE", "勘察台"),
    2: ("ACCESS", "门禁台"),
    3: ("LEDGER", "账页桌"),
    4: ("TAG", "标签架"),
    5: ("ROSTER", "值班墙"),
    6: ("TESTIMONY", "证词桌"),
    7: ("CODE", "刻度台"),
    8: ("DUAL", "双源桌"),
    9: ("CLEARANCE", "权限台"),
    10: ("ARCHIVE", "归档墙"),
}
DEFAULT_MAP = ["工位", "证据台", "核验台", "档案柜"]
ROOM = {
    1: "胡桃木桌 / 软木墙 / 顶灯",
    2: "钢桌 / 冷搪瓷墙 / 左上冷光",
    3: "橡木桌 / 绿呢墙 / 右侧台灯",
    4: "混凝土桌 / 喷涂孔板 / 中性顶光",
    5: "灰钢桌 / 钢柜墙 / 低蓝夜灯",
    6: "深木桌 / 石膏墙 / 右侧吊灯",
    7: "黑漆桌 / 橡胶板 / 红色安全灯",
    8: "混凝土桌 / 拼板墙 / 冷暖双源",
    9: "黑钢桌 / 安保白板 / 硬白顶光",
    10: "旧橡木桌 / 档案木墙 / 低暖服务灯",
}


def prefix_svg(svg: str, lid: int) -> str:
    for name in set(re.findall(r'id="([A-Za-z0-9_-]+)"', svg)):
        svg = svg.replace(f'id="{name}"', f'id="l{lid}-{name}"')
        svg = svg.replace(f"url(#{name})", f"url(#l{lid}-{name})")
    return svg


cards = []
for lid in range(1, 11):
    svg = prefix_svg((WALL / f"level-{lid:02d}-wall.svg").read_text(encoding="utf-8"), lid)
    labels = (packs.get(lid, {}).get("map") or {}).get("labels") or DEFAULT_MAP
    tag, name = LAYOUT[lid]
    extra = ' <span class="tag">页面另用入职测试证据图</span>' if lid == 1 else ""
    room = ROOM[lid]
    cards.append(
        f'''<article class="card" data-case="{lid}">
  <div class="card-head"><span>CASE {lid:02d} · {tag}</span><b>{levels[lid]["title"]}</b><small>{name} · {" · ".join(labels)} · {room}</small>{extra}</div>
  <button class="shot" type="button" data-open="{lid}" aria-label="放大第 {lid} 关案情拼贴板">
    {svg}
    <span class="zoom">↗</span>
  </button>
  <p class="card-foot">软木板 / 地图 / 拍立得 / 剪报 / 便签 / 棉线 · 每关布局、照片取样与房间环境不同 · 装饰不参与判定</p>
</article>'''
    )

html = f'''<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#07080b">
<title>第七码 · 全关案情拼贴板</title>
<style>
[hidden]{{display:none!important}}
*{{box-sizing:border-box}}
:root{{
  --void:#06070a;--panel:#101319;--paper:#ded7c5;--ink:#eef3f7;--muted:#9ba6b8;
  --blood:#b92d41;--lit:#e85566;--line:#2b3240;--cork:#2a1e14;
  color-scheme:dark;background:var(--void);color:var(--ink);
  font-family:"PingFang SC","Microsoft YaHei",system-ui,sans-serif;
}}
html,body{{margin:0;min-width:0}}
body{{background:radial-gradient(ellipse at 50% -10%,#1b2233 0,#0b0d13 46%,#06070a 100%);min-height:100vh}}
button{{font:inherit;color:inherit;cursor:pointer}}
button:focus-visible{{outline:2px solid var(--lit);outline-offset:3px}}
h1,h2,h3,p,figure{{margin:0}}
.grain{{position:fixed;inset:-40%;width:180%;height:180%;pointer-events:none;z-index:30;opacity:.05;
  background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='150' height='150'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='2'/%3E%3C/filter%3E%3Crect width='150' height='150' filter='url(%23n)'/%3E%3C/svg%3E")}}
.vignette{{position:fixed;inset:0;pointer-events:none;z-index:29;background:radial-gradient(ellipse at 50% 22%,transparent 48%,#03040799 84%,#010205cc 100%)}}
.shell{{position:relative;z-index:2;max-width:1500px;margin:0 auto;padding:48px 28px 60px}}
.eyebrow{{font:10px/1.4 ui-monospace,Consolas,monospace;letter-spacing:.24em;color:#c7a6a4;opacity:.8}}
h1{{font-size:clamp(32px,4vw,54px);letter-spacing:.06em;margin:12px 0 10px;font-weight:600}}
h1 span{{display:block;margin-top:8px;font-size:14px;font-weight:400;letter-spacing:.18em;color:#b9c2d0}}
.lede{{max-width:780px;color:#b7c0cf;font-size:14px;line-height:1.9}}
.chips{{display:flex;flex-wrap:wrap;gap:8px;margin:22px 0 30px}}
.chip{{border:1px solid #3a2b33;background:#120e12;color:#e5c8cb;font-size:11px;letter-spacing:.08em;padding:7px 10px}}
.spec{{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin:0 0 32px}}
.spec div{{border:1px solid var(--line);background:#0c0f14;padding:12px 13px}}
.spec b{{display:block;font-size:11px;letter-spacing:.1em;color:#e9eef6;margin-bottom:4px}}
.spec small{{display:block;color:#8e99ab;font-size:10.5px;line-height:1.6}}
.grid{{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:22px}}
.card{{border:1px solid #2b241c;background:#0b0906;box-shadow:0 22px 42px -26px #000;padding:12px 12px 10px;position:relative}}
.card:before{{content:"";position:absolute;inset:0;pointer-events:none;box-shadow:inset 0 0 70px #000000b0}}
.card-head{{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap;position:relative;z-index:1;margin-bottom:8px}}
.card-head span{{font:10px ui-monospace,monospace;letter-spacing:.16em;color:#cba7a3}}
.card-head b{{font-size:14px;letter-spacing:.08em;color:#f0f3f8}}
.card-head small{{color:#8d97a8;font-size:10px;letter-spacing:.04em}}
.tag{{border:1px solid #5a3238;color:#d99aa2;font:9px/1.3 "PingFang SC",sans-serif;padding:2px 5px}}
.shot{{display:block;width:100%;border:0;padding:0;background:#120e0a;position:relative;overflow:hidden}}
.shot svg{{display:block;width:100%;height:auto}}
.shot:after{{content:"";position:absolute;inset:0;pointer-events:none;background:linear-gradient(180deg,transparent 62%,#00000052)}}
.shot .zoom{{position:absolute;right:10px;bottom:10px;z-index:2;width:26px;height:26px;display:grid;place-items:center;border:1px solid #ffffff2e;background:#0b0f16cc;font-size:13px}}
.card-foot{{color:#8d97a8;font-size:10px;line-height:1.7;margin-top:8px}}
.notes{{margin-top:40px;border:1px solid #2b3240;background:linear-gradient(170deg,#11161d,#090b10);padding:22px 24px;display:grid;grid-template-columns:1.1fr .9fr;gap:26px}}
.notes h2{{font-size:18px;letter-spacing:.1em;margin-bottom:12px}}
.notes p,.notes li{{color:#a9b4c4;font-size:12px;line-height:1.9}}
.notes ul{{margin:8px 0 0;padding-left:18px}}
.notes li+li{{margin-top:4px}}
.rule{{border-left:2px solid #7c1724;padding-left:16px;color:#d8c1c4;font-size:12px;line-height:1.9}}
footer{{margin-top:24px;color:#7d8798;font-size:10px;letter-spacing:.1em;display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap}}
dialog{{border:1px solid #4a3523;background:#080a0d;color:#eef3f7;padding:0;max-width:94vw;max-height:92vh;width:1200px}}
dialog::backdrop{{background:#020307dd;backdrop-filter:blur(3px)}}
.dialog-head{{display:flex;justify-content:space-between;align-items:center;gap:14px;padding:14px 16px;border-bottom:1px solid #2b3240;position:sticky;top:0;background:#0a0d12;z-index:3}}
.dialog-head b{{font-size:14px;letter-spacing:.07em}}
.dialog-head span{{color:#8e99ab;font-size:10px;letter-spacing:.12em}}
.dialog-head button{{border:1px solid #3b4453;background:#121821;color:#dfe6f1;padding:8px 12px;font-size:11px}}
.dialog-body{{overflow:auto;max-height:calc(92vh - 60px);padding:16px;background:#120e0a}}
.dialog-body svg{{display:block;width:100%;height:auto;min-width:720px}}
@media (max-width:900px){{
  .grid,.spec,.notes{{grid-template-columns:1fr}}
  .shell{{padding:34px 16px 48px}}
  dialog{{width:96vw}}
  .dialog-body svg{{min-width:0}}
}}
@media (max-width:520px){{
  .card{{padding:9px 9px 8px}}
  .card-head b{{font-size:13px}}
  .shot .zoom{{width:22px;height:22px}}
}}
</style>
</head>
<body>
<div class="grain"></div><div class="vignette"></div>
<main class="shell">
  <p class="eyebrow">QIDENG STATION / X-07 / CASE WALL SYSTEM</p>
  <h1>第七码 · 案情拼贴板<span>COLLAGE / EVIDENCE WALL · 十关差异化布局</span></h1>
  <p class="lede">十关不共用一张板。每关有自己的拼贴排布、专属现场照片取样、纸型组合和物证网格：第 2 关门禁副本偏左、第 3 关账页横铺、第 4 关标签架三列、第 5 关值班墙首卡通栏、第 6 关证词桌竖排时间线、第 7 关刻度台三列、第 8 关双源桌末卡通栏、第 9 关权限台单列首卡、第 10 关归档墙双列错位。地图地名、便签和剪报文字仍来自各自案卷。</p>
  <div class="chips">
    <span class="chip">软木板 / 木框</span><span class="chip">方位地图 / 图钉</span><span class="chip">拍立得 / 双取样</span><span class="chip">旧剪报 / 半调网点</span><span class="chip">黄色便签 / 手写</span><span class="chip">红色棉线 / 弯折路径</span>
  </div>
  <section class="spec" aria-label="设计规范">
    <div><b>底板</b><small>深胡桃软木、窄木框、颗粒、顶光与暗角；纸片有真实投影。</small></div>
    <div><b>布局</b><small>十种拼贴排布与物证网格：两列、三列、首张通栏、末张通栏。</small></div>
    <div><b>照片</b><small>每关从自己的现场照片取两块不同画面，拍立得里不是同一张图。</small></div>
    <div><b>卡片</b><small>打印卡、方格纸、打孔账页、账页、剪报、照片纸轮换；每关纸型序列不同。</small></div>
    <div><b>红线</b><small>按图钉真实坐标绘制，弯折穿过版面；只跟「存疑」联动。</small></div>
    <div><b>房间</b><small>十套桌面、墙面与光位：胡桃木/软木、钢桌/搪瓷、橡木/绿呢、混凝土/孔板、钢柜/夜灯等。</small></div>
    <div><b>手机</b><small>拼贴区横向滚动，不隐藏、不压缩；物证卡仍为单列。</small></div>
  </section>
  <section class="grid" aria-label="十关案情拼贴板">
    {''.join(cards)}
  </section>
  <section class="notes">
    <div>
      <h2>为什么每关都要变</h2>
      <p>如果十关都从同一张板开始，玩家在第三关之后就会把拼贴当成背景，不再读材料。现在每关先换摆法：地图可能靠右、照片可能叠在左下、剪报可能压住第二行；再看卡片：同样的「打孔账页」在门禁台是蓝色装订边，在权限台是红色装订边，在归档墙又变成文件夹顶边。</p>
      <ul>
        <li>十关的拼贴顺序、宽度、偏移、物证网格列数都不同。</li>
        <li>十关的纸型序列不同，卡片的纸纹、打孔、横线、半调网点随之变化。</li>
        <li>十关的桌面、墙面材质、环境光位与暗角色温都不同，不是同一间屋子。</li>
        <li>每关墙图里的两张拍立得来自该关现场照片的两个不同裁切。</li>
        <li>所有照片、图钉、红线、纸张位置都不是隐藏线索。</li>
      </ul>
    </div>
    <div class="rule">
      <h2>安全边界</h2>
      <p>页面上始终写明「所有条件文字完整可读」「图钉与红线不参与推理」。材料再密，也不能挡住条件卡正文；手机 320 px 下拼贴区可滑动，页面不横向溢出。</p>
      <p style="margin-top:12px;color:#e8b9bf">条件以下方物证卡为准。拼贴是气氛，不是题面。</p>
    </div>
  </section>
  <footer><span>第七码 / 异常档案室 · 案情拼贴板设计预览</span><span>CASE 01—10 / DIFFERENT ROOMS / DECORATIVE ONLY</span></footer>
</main>
<dialog id="zoom" aria-labelledby="zoom-title">
  <div class="dialog-head"><div><b id="zoom-title">案情拼贴板</b><span>1200 × 760 · 图钉、照片与红线不参与推理</span></div><button type="button" data-close>关闭</button></div>
  <div class="dialog-body" id="zoom-body"></div>
</dialog>
<script>
const box=document.getElementById('zoom'), body=document.getElementById('zoom-body');
document.querySelectorAll('[data-open]').forEach(btn=>btn.addEventListener('click',()=>{{
  const card=btn.closest('.card');
  const svg=btn.querySelector('svg').cloneNode(true);
  body.replaceChildren(svg);
  document.getElementById('zoom-title').textContent=card.querySelector('.card-head b').textContent+' · 案情拼贴板';
  box.showModal();
}}));
document.querySelector('[data-close]').addEventListener('click',()=>box.close());
box.addEventListener('click',e=>{{if(e.target===box)box.close();}});
document.addEventListener('keydown',e=>{{if(e.key==='Escape'&&box.open)box.close();}});
</script>
</body>
</html>'''

OUT.write_text(html, encoding="utf-8")
print("wrote", OUT, len(html.encode("utf-8")), "bytes")
