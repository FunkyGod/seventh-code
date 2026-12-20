import legacy from "@vitejs/plugin-legacy";
import { defineConfig } from "vite";

export default defineConfig(({ mode }) => ({
  base: "./",
  plugins: [
    // 小工具容器禁止 ESM/内联脚本：只产出经典脚本（nomodule），目标 Chrome 61 / ES2017
    legacy({
      targets: ["chrome 61"],
      renderModernChunks: false,
      polyfills: true,
    }),
    // 容器禁止联网：剥掉 legacy 注入的 modulepreload polyfill（含 fetch 预取）
    {
      name: "xhs-strip-preload-polyfill",
      enforce: "post",
      generateBundle(_options, bundle) {
        for (const chunk of Object.values(bundle)) {
          if (chunk.type !== "chunk") continue;
          chunk.code = chunk.code.replace(
            /\(function\(\)\{let e=document\.createElement\([`'"]link[`'"]\)\.relList;.*?\}\)\(\),?/,
            "",
          );
        }
      },
    },
  ],
  build: {
    target: ["es2017", "chrome61"],
    outDir: mode === "xhs" ? "dist-xhs" : mode === "tap" ? "dist-tap" : "dist",
  },
}));
