// Confere etiquetas reais sem gravar nada. Uso: node test/corpus.mjs <pasta> [parte/total]
import fs from "node:fs"; import path from "node:path"; import os from "node:os"; import { execFileSync } from "node:child_process"; import esbuild from "esbuild"; import { createRequire } from "node:module"; import * as zr from "zpl-renderer-js/external";
const [K, N] = (process.argv[3] ?? "0/1").split("/").map(Number);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "pzp-c-")); const mod = async (f) => { const outfile = path.join(tmp, path.basename(f) + ".mjs"); await esbuild.build({ entryPoints: [f], bundle: true, platform: "node", format: "esm", outfile }); return import(outfile); };
const [z, t, c] = await Promise.all(["src/shared/zpl.ts", "src/shared/text.ts", "src/ui/commands.ts"].map(mod)); fs.rmSync(tmp, { recursive: true });
const list = execFileSync("find", [process.argv[2], "-iname", "*.zpl", "-type", "f"], { maxBuffer: 1e8 }).toString().split("\n").filter(Boolean).filter((_, i) => i % N === K);
const bad = {}, titles = {}; const note = (k, f) => { (bad[k] ??= []).push(f); }; let nf = 0;
for (const f of list) {
  const raw = fs.readFileSync(f), { text, encoding } = t.decode(raw), src = t.toLf(text);
  if (!Buffer.from(t.encode(t.restoreEol(text, src), encoding)).equals(raw)) note("ida e volta", f);
  for (const i of z.lint(src, c.isKnown)) note("aviso: " + i.message, f);
  for (const l of z.labels(src)) for (const x of z.fields(l)) { nf++; titles[x.title] = (titles[x.title] ?? 0) + 1;
    if (z.moveField(src, x, x.x, x.y) !== src) note("mover parado", f);
    const p = z.props(x); if (p.text !== null && !p.textLocked && z.setText(src, x, p.text) !== src) note("texto igual", f);
    const m = z.moveField(src, x, x.x + 7, x.y); if (Math.abs(m.length - src.length) > 3) note("mover mudou demais", f); }
}
console.log({ arquivos: list.length, campos: nf, titles }); for (const [k, v] of Object.entries(bad)) console.log(k, v.length, v[0]);
await zr.init({ wasmBytes: fs.readFileSync(createRequire(import.meta.url).resolve("zpl-renderer-js/wasm")) });
const step = Math.max(1, Math.floor(list.length / Math.ceil(150 / N))); let ok = 0, tot = 0;
for (let i = 0; i < list.length; i += step) { const src = t.toLf(t.decode(fs.readFileSync(list[i])).text), l = z.labels(src); if (!l.length) continue; tot++; try { const r = await zr.zplToBase64MultipleAsync(z.labelSource(src, l, 0), 110, 90, 8); if (r.at(-1).length > 1500) ok++; else console.log("quase vazia", list[i]); } catch (e) { console.log("erro", list[i], String(e)); } }
console.log(`desenhadas ${ok}/${tot}`); process.exit();
