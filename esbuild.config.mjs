import { copyFile } from "node:fs/promises";
import { createRequire } from "node:module";
import esbuild from "esbuild";
import { createPluginBundlerPresets } from "@paperclipai/plugin-sdk/bundlers";

const { esbuild: presets } = createPluginBundlerPresets({ uiEntry: "src/ui/index.tsx" });

await Promise.all([
  esbuild.build(presets.worker),
  esbuild.build(presets.manifest),
  // Sem minificar espaços: o host só reconhece os imports na forma ` from "react"`, com espaço.
  esbuild.build({ ...presets.ui, minifySyntax: true, minifyIdentifiers: true, sourcemap: false, legalComments: "none" }),
  // O desenho roda em um Web Worker próprio, com o renderizador em WebAssembly ao lado.
  esbuild.build({
    entryPoints: ["src/ui/renderer.worker.ts"], outfile: "dist/ui/renderer.js",
    bundle: true, format: "iife", platform: "browser", target: "es2022", minify: true, legalComments: "none", logLevel: "error",
  }),
]);
await copyFile(createRequire(import.meta.url).resolve("zpl-renderer-js/wasm"), "dist/ui/zebrash.wasm");
