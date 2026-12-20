"""已废弃入口：旧的第三份文档生成器会写入过期答案。

现在 docs/03 由 scripts/derive_design.py → scripts/render_docs.py 生成；
保留此文件只为兼容旧命令，运行它等于跑完整的派生链。
"""

from derive_design import main

if __name__ == "__main__":
    main()
