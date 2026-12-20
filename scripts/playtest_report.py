"""汇总真人试玩数据，对照 07/14 的判定线；空数据明确显示未开始。"""

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data/playtest_human.json"


def median(values):
    values = sorted(values)
    return values[len(values) // 2] if values else None


def main():
    data = json.loads(DATA.read_text(encoding="utf-8"))
    runs = data.get("runs") or []
    print(f"真人试玩：{len(runs)} 名玩家")
    if not runs:
        print("状态：未开始（0 名玩家）。判定线未验证，不生成任何通过结论。")
        print("D 曲线与真人用时对照：无真人数据，跳过。")
        proxy_path = ROOT / "data/playtest_proxy.json"
        if proxy_path.exists():
            proxy = json.loads(proxy_path.read_text(encoding="utf-8"))
            print(f"参考：LLM 代理盲测 {len(proxy['runs'])} 轮，只用于回归，不代表人类用时。")
            for run in proxy["runs"]:
                total = sum(run["minutes"].values())
                print(f"  {run['agent']}：十关合计 {total} 分钟，答对 {len(run['correct'])}/10")
        return

    levels = sorted({r["level"] for run in runs for r in run["results"]})
    for lid in levels:
        hits = [r for run in runs for r in run["results"] if r["level"] == lid]
        times = [r["minutes"] for r in hits]
        first = sum(1 for r in hits if r["first_try"])
        hints = [r["hints"] for r in hits]
        recall = [r for r in hits if r.get("rule_recall")]
        guess = sum(1 for r in hits if r.get("guess_only"))
        print(
            f"L{lid:02d} 样本 {len(hits)}｜中位 {median(times)} 分钟｜首交通过 {first}/{len(hits)}"
            f"｜H1 内完成 {sum(1 for r in hits if r['hints'] <= 1)}/{len(hits)}"
            f"｜规则复述 {len(recall)}/{len(hits)}｜提示最高 {max(hints) if hints else 0}｜纯穷举 {guess}"
        )
        if lid == 1 and len(hits) >= 8:
            rate = len(recall) / len(hits)
            print(f"  第 1 关规则复述率 {rate:.0%}（判定线 80%）")
        blockers = [r.get("blocker", "") for r in hits if r.get("blocker")]
        if blockers:
            print("  卡点：" + "；".join(blockers))

    full = [run for run in runs if len(run["results"]) == 10]
    for run in full:
        total = sum(r["minutes"] for r in run["results"])
        print(f"{run['id']} 十关总用时 {total} 分钟（目标 45—70）")


if __name__ == "__main__":
    main()
