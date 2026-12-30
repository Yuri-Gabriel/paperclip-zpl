// Interface real em Chrome, worker real, host simulado. Uso: node test/browser.mjs <pasta-saida> <pagina|extras|reais> [arquivos reais...]
import http from "node:http"; import fs from "node:fs/promises"; import path from "node:path"; import os from "node:os"; import assert from "node:assert/strict"; import { execFileSync } from "node:child_process";
import esbuild from "esbuild"; import puppeteer from "puppeteer-core";
const out = process.argv[2], part = process.argv[3] ?? "pagina"; await fs.mkdir(out, { recursive: true });
const root = await fs.mkdtemp(path.join(os.tmpdir(), "pzp-ui-")); await fs.mkdir(path.join(root, "etiquetas"), { recursive: true }); execFileSync("git", ["init", "-q", root]);
const file = path.join(root, "etiquetas/uma.zpl");
const RAW = ["^XA^PR3", "^CI28", "^FO20,020^A0N30,30^FDCDEx2 AZ02^FS\\n", "^FO0,60^GB810,1,3^FS", "", "^FO100,180^BY3^BC,100,N,N,N^SNUMA_00000032495,0,Y^FS", "^FO500,380^A0N28,28^FD^FS", "^FO050,300^A0N35,35^FDInd\xfastria e Com^FS", "^XZ", "^XA^FO30,30^A0N,60,60^FDSegunda^FS^XZ", ""].join("\r\n");
await fs.writeFile(file, Buffer.from(RAW, "latin1"));
for (let i = 0; i < 230; i++) { await fs.writeFile(path.join(root, `etiquetas/lote-${i}.zpl`), "^XA^FO9,9^FDx^FS^XZ"); await fs.utimes(path.join(root, `etiquetas/lote-${i}.zpl`), 1000 + i, 1000 + i); }

const docs = new Map([["et", { id: "d", key: "et", title: "Etiqueta", format: "markdown", body: "# Etiqueta\n\n```zpl\n^XA\n^CI28\n^FO20,20^A0N,40,40^FDOlá^FS\n^XZ\n```\n", latestRevisionNumber: 1, lockedAt: null }]]);
const handlers = {};
const plugin = (await import(path.resolve("dist/worker.js"))).default;
await (plugin.definition ?? plugin).setup({
  actions: { register: (k, f) => { handlers[k] = f; } },
  projects: { list: async () => [{ id: "p1", name: "Projeto teste" }], getPrimaryWorkspace: async () => ({ path: root }) },
  issues: { documents: { list: async () => [...docs.values()], get: async (_i, k) => docs.get(k) ?? null,
    upsert: async (d) => { const n = { ...docs.get(d.key), ...d, latestRevisionNumber: (docs.get(d.key)?.latestRevisionNumber ?? 0) + 1 }; docs.set(d.key, n); return n; } } },
});

const vendor = async (contents) => (await esbuild.build({ stdin: { contents, resolveDir: process.cwd() }, bundle: true, format: "esm", write: false, define: { "process.env.NODE_ENV": '"production"' } })).outputFiles[0].text;
const reactAll = await vendor(`import * as R from "react"; import * as J from "react/jsx-runtime"; import * as D from "react-dom/client"; globalThis.__R=R.default??R; globalThis.__J=J; globalThis.__D=D;`);
const css = await fs.readFile("/home/storage/var/www/html/paperclip/ui/src/index.css", "utf8");
const block = (sel) => [...css.matchAll(new RegExp(`^${sel} \\{([^}]*)\\}`, "gm"))].map((m) => `${sel}{${m[1]}}`).join("\n");
const page = `<!doctype html><html><head><style>${block(":root")}${block("\\.dark").replaceAll("\\.", ".")} body{margin:16px;background:var(--background);font-family:sans-serif}</style></head><body><div id="r"></div><script type="module">
import "/vendor.js";
const {createElement:h,useState,useEffect}=__R; const names=(o)=>Object.keys(o).filter(k=>k!=="default");
const blob=(s)=>URL.createObjectURL(new Blob([s],{type:"text/javascript"}));
globalThis.toasts=[];
const loc=()=>({pathname:location.pathname,search:location.search,hash:""});
globalThis.__SDK={usePluginAction:(k)=>async(p)=>{const r=await fetch("/action/"+k,{method:"POST",body:JSON.stringify(p)});const j=await r.json();if(j.error)throw new Error(j.error);return j.data},
 usePluginToast:()=>(t)=>{toasts.push(t)},useHostNavigation:()=>({navigate:(to)=>{history.replaceState(null,"",to);dispatchEvent(new Event("nav"))},linkProps:(to)=>({href:to})}),
 useHostLocation:()=>{const[l,s]=useState(loc);useEffect(()=>{const f=()=>s(loc());addEventListener("nav",f);return()=>removeEventListener("nav",f)},[]);return l}};
const shim=(g,extra="")=>blob(extra+"export const {"+names(globalThis[g]).join(",")+"}=globalThis."+g+";");
const map={'"react"':shim("__R","export default globalThis.__R;"),'"react/jsx-runtime"':shim("__J"),'"@paperclipai/plugin-sdk/ui"':shim("__SDK")};
let src=await(await fetch("/_plugins/paperclip-zpl/ui/index.js")).text();
for(const[k,v]of Object.entries(map))src=src.replaceAll(" from "+k,' from "'+v+'"').replaceAll("import "+k,'import "'+v+'"');
const m=await import(blob(src)); if(new URLSearchParams(location.search).has("dark"))document.documentElement.classList.add("dark");
const tab=location.pathname==="/tab"; __D.createRoot(document.getElementById("r")).render(h(tab?m.IssueLabelsTab:m.LabelsPage,{context:{companyId:"c",entityId:"i",entityType:"issue"}}));
</script></body></html>`;
const server = http.createServer(async (q, r) => {
  const u = new URL(q.url, "http://x");
  if (u.pathname === "/vendor.js") { r.setHeader("content-type", "text/javascript"); return r.end(reactAll); }
  if (u.pathname.startsWith("/_plugins/")) { if (u.pathname.endsWith(".js")) r.setHeader("content-type", "text/javascript"); return r.end(await fs.readFile("dist/ui/" + path.basename(u.pathname))); }
  if (u.pathname.startsWith("/action/")) { let b = ""; for await (const c of q) b += c;
    const res = await handlers[u.pathname.slice(8)](JSON.parse(b), { companyId: "c", actor: { type: "user" } }).then((data) => ({ data }), (e) => ({ error: e.message })); return r.end(JSON.stringify(res)); }
  r.setHeader("content-type", "text/html; charset=utf-8"); r.end(page);
}).listen(0);
const base = `http://localhost:${server.address().port}`;
const browser = await puppeteer.launch({ executablePath: "/usr/bin/google-chrome", headless: true, args: ["--no-sandbox"], defaultViewport: { width: 1400, height: 900 } });
const step = (s) => console.log("ok -", s);
let p;
try {
  p = await browser.newPage(); const errors = []; p.on("pageerror", (e) => errors.push(String(e))); p.on("console", (m) => { if (m.type() === "error" && !/favicon/.test(m.location().url ?? "")) errors.push(m.text()); });
  p.setDefaultTimeout(12000);
  const click = (t, sel = "button") => p.evaluate((t, sel) => { const e = [...document.querySelectorAll(sel)].find((x) => x.textContent.includes(t)); if (!e) throw new Error("sem botão " + t); e.click(); }, t, sel);
  const settle = async (ms = 200) => { await new Promise((r) => setTimeout(r, Math.max(ms, 150))); await p.waitForFunction(() => document.querySelector('.pzp-preview')?.getAttribute('aria-busy') !== 'true'); await new Promise((r) => setTimeout(r, 60)); };
  const ink = () => p.evaluate(async () => { const i = document.querySelector('.pzp-canvas img'); return [...new Uint8Array(await crypto.subtle.digest('SHA-1', await (await fetch(i.src)).arrayBuffer()))].join(); });
  const code = () => p.$eval(".cm-content", (e) => e.innerText);
  const keys = async (mod, key) => { await p.keyboard.down(mod); await p.keyboard.press(key); await p.keyboard.up(mod); };
  // Ponto de tela de uma posição da etiqueta, em pontos da impressora.
  const at = (x, y) => p.evaluate((x, y) => { const i = document.querySelector(".pzp-canvas img"), r = i.getBoundingClientRect(), k = r.width / i.width; return { x: r.x + x * k, y: r.y + y * k, k }; }, x, y);
  const drawn = () => p.waitForFunction(() => document.querySelector(".pzp-canvas img")?.complete && document.querySelector(".pzp-canvas img").naturalWidth > 0);
  const pick = async (x, y) => { const q = await at(x, y); await p.mouse.click(q.x, q.y); await settle(150); return q; };
  const title = () => p.$eval(".pzp-visual:not(.size) strong", (e) => e.textContent).catch(() => null);
  if (part === "pagina") {
  await p.goto(base + "/etiquetas"); await p.waitForSelector(".pzp-item"); assert.match(await p.$eval(".pzp-list", (e) => e.innerText), /200 mais recentes de 231/); step("lista os 200 mais recentes e avisa o total");
  await p.type(".pzp-side input", "lote-7.zpl"); await p.waitForFunction(() => document.querySelectorAll(".pzp-item").length === 1); await p.$eval(".pzp-side input", (e) => e.select()); await p.type(".pzp-side input", "uma"); await p.waitForFunction(() => document.querySelector(".pzp-item")?.textContent === "uma.zpl"); step("busca no servidor");
  await click("uma.zpl", ".pzp-item"); await drawn(); await settle(900); await p.screenshot({ path: out + "/1-claro.png" });
  assert.match(await p.$eval(".pzp-editor", (e) => e.innerText), /Os acentos podem sair errados/); assert.match(await p.$eval(".pzp-visual.size", (e) => e.innerText), /Etiqueta 1 de 2/); step("abre, desenha, avisa Latin-1 com ^CI28 e conta as etiquetas");
  await pick(60, 34); assert.equal(await title(), "Texto"); await pick(300, 230); assert.equal(await title(), "Code 128"); assert.equal(await p.$eval(".pzp-text", (e) => e.value), "UMA_00000032495"); step("seleciona pelo desenho; código de barras do ^SN é desenhado inteiro");
  const before = await ink(); const a = await at(120, 320); await p.mouse.move(a.x, a.y); await p.mouse.down(); await p.mouse.move(a.x + 20 * a.k, a.y + 10 * a.k, { steps: 4 }); await p.mouse.move(a.x + 60 * a.k, a.y + 40 * a.k, { steps: 4 }); await p.screenshot({ path: out + "/2-arrastando.png" }); await p.mouse.up(); await settle();
  const m = /\^FO(\d+),(\d+)\^A0N35/.exec(await code()); assert.ok(Math.abs(m[1] - 110) <= 2 && Math.abs(m[2] - 340) <= 2, m[0]); assert.notEqual(await ink(), before); step("arrastar move o campo e redesenha: " + m[0]);
  await p.focus(".pzp-preview"); for (let i = 0; i < 5; i++) await p.keyboard.press("ArrowRight"); await keys("Shift", "ArrowUp"); await settle(); const n = /\^FO(\d+),(\d+)\^A0N35/.exec(await code()); assert.equal(n[1] - m[1], 5); assert.equal(m[2] - n[2], 10); step("setas ajustam de ponto em ponto");
  const c2 = await at(150, 345); await p.mouse.click(c2.x, c2.y, { count: 2 }); await settle(200); const b4 = await ink(); await p.keyboard.type("Indústria nova"); const t0 = Date.now(); await settle(); assert.notEqual(await ink(), b4); console.log("redesenho após digitar:", Date.now() - t0, "ms"); assert.match(await code(), /\^FDIndústria nova\^FS/); step("clique duplo edita o texto");
  const num = async (label, v) => { const h = await p.evaluateHandle((l) => [...document.querySelectorAll(".pzp-visual:not(.size) .pzp-num")].find((x) => x.textContent.startsWith(l)).querySelector("input"), label); await h.click({ count: 3 }); await p.keyboard.type(v); await settle(); };
  await num("Altura", "48"); assert.match(await code(), /\^A0N,48,35\^FDInd/); await p.select('.pzp-visual [aria-label="Rotação"]', "I"); await settle(); assert.match(await code(), /\^A0I,48,35/); await p.select('.pzp-visual [aria-label="Rotação"]', "N"); step("altura e rotação");
  await p.select('[aria-label="Adicionar campo"]', "qr"); await settle(); assert.equal(await title(), "QR Code"); await click("Duplicar"); await settle(); assert.equal((await code()).match(/\^BQN/g).length, 2); await click("Remover"); await settle(); assert.equal((await code()).match(/\^BQN/g).length, 1); step("adiciona, duplica e remove"); await p.screenshot({ path: out + "/3-edicao.png" });
  await p.focus(".cm-content"); await keys("Control", "z"); await settle(200); assert.equal((await code()).match(/\^BQN/g).length, 2); await keys("Control", "y"); await settle(200); step("Ctrl+Z desfaz edição do desenho");
  await keys("Control", "s"); await settle(); const disk = await fs.readFile(file); const latin = disk.toString("latin1"); assert.match(latin, /\^A0N,48,35\^FDInd\xfastria nova\^FS\r\n/); assert.match(latin, /^\^XA\^PR3\r\n\^CI28\r\n\^FO20,020\^A0N30,30\^FDCDEx2 AZ02\^FS\\n\r\n/); assert.ok(!/[^\r]\n/.test(latin)); step("Ctrl+S grava em Latin-1 com CRLF");
  await click("Gravar em UTF-8"); await settle(); assert.match(await fs.readFile(file, "utf8"), /Indústria nova\^FS\r\n/); assert.doesNotMatch(await p.$eval(".pzp-editor", (e) => e.innerText), /acentos podem sair/); step("converte para UTF-8 a pedido");
  await p.focus(".cm-content"); await keys("Control", "End"); await p.keyboard.type("^XA^FO1,1^FDaberta"); await settle(); assert.match(await p.$eval(".pzp-problem", (e) => e.innerText), /não tem \^XZ/); await p.reload(); await p.waitForSelector(".pzp-notice"); assert.match(await p.$eval(".pzp-editor", (e) => e.innerText), /Recuperamos/); step("aponta erro; o link reabre com o rascunho");
  await fs.appendFile(file, "^FX outro\r\n"); await click("Salvar"); await settle(); assert.match(await p.$eval(".pzp-editor", (e) => e.innerText), /mudou depois que você abriu/); assert.match(await fs.readFile(file, "utf8"), /FX outro/); await click("Usar a versão atual"); await settle(); assert.match(await code(), /FX outro/); step("conflito não sobrescreve");
  } else if (part === "reais") {
  const list = process.argv.slice(4); for (const [i, f] of list.entries()) await fs.copyFile(f, path.join(root, `etiquetas/real-${i}.zpl`));
  for (const i of list.keys()) { const t = Date.now(); await p.goto(base + "/etiquetas?projeto=p1&etiqueta=" + encodeURIComponent(`file:p1:etiquetas/real-${i}.zpl`)); await drawn(); await settle(); assert.equal(await p.$(".pzp-problem"), null);
    const ms = Date.now() - t; const hits = await p.evaluate(async () => { const r = document.querySelector(".pzp-preview").getBoundingClientRect(), seen = new Set(); for (let y = r.top + 5; y < r.bottom; y += 13) for (let x = r.left + 5; x < r.right; x += 70) { document.querySelector(".pzp-preview").dispatchEvent(new PointerEvent("pointermove", { clientX: x, clientY: y, bubbles: true })); await new Promise((r) => setTimeout(r, 0)); const f = document.querySelector(".pzp-frame.hover"); if (f) seen.add(f.style.left + f.style.top); } return seen.size; });
    console.log(path.basename(list[i]), "campos alcançáveis:", hits, "abrir página e medir:", ms, "ms"); await p.screenshot({ path: `${out}/real-${i}.png` }); }
  } else {
  await p.goto(base + "/etiquetas?projeto=p1&etiqueta=" + encodeURIComponent("file:p1:etiquetas/lote-3.zpl")); await drawn(); step("link abre arquivo fora dos 200 listados");
  await click("Colar ZPL"); await p.waitForSelector(".pzp-hint"); await p.click(".cm-content"); await p.evaluate(() => { const d = new DataTransfer(); d.setData("text/plain", "^XA^PW400^LL200^FO20,20^A0N,40,40^FDcolado^FS^XZ"); document.querySelector(".cm-content").dispatchEvent(new ClipboardEvent("paste", { clipboardData: d, bubbles: true, cancelable: true })); }); await drawn(); await settle();
  assert.deepEqual(await p.$eval(".pzp-canvas img", (i) => [i.naturalWidth, i.naturalHeight]), [400, 200]); step("cola texto e respeita ^PW e ^LL");
  await p.select('[aria-label="Tamanho da etiqueta"]', "50x30"); await settle(); assert.deepEqual(await p.$eval(".pzp-canvas img", (i) => [i.naturalWidth, i.naturalHeight]), [400, 240]); await p.select('[aria-label="Resolução da impressora"]', "12"); await settle(1200); assert.deepEqual(await p.$eval(".pzp-canvas img", (i) => [i.naturalWidth, i.naturalHeight]), [600, 360]); await p.select('[aria-label="Resolução da impressora"]', "8"); await p.select('[aria-label="Tamanho da etiqueta"]', "auto"); step("tamanho e resolução escolhidos");
  await click("Salvar como"); await p.waitForSelector("#pzp-new-name"); await p.type("#pzp-new-name", "colada"); await click("Criar"); await p.waitForFunction(() => document.querySelector(".pzp-name strong")?.textContent === "colada.zpl"); assert.match(await fs.readFile(path.join(root, "etiquetas/colada.zpl"), "utf8"), /colado/); await click("Colar ZPL"); await p.waitForSelector(".pzp-hint"); step("salva o texto colado no projeto e limpa o rascunho");
  await p.click(".cm-content"); await p.keyboard.type("^F"); await p.waitForSelector(".cm-tooltip-autocomplete"); assert.match(await p.$eval(".cm-tooltip-autocomplete", (e) => e.innerText), /\^FO/); await p.keyboard.press("Escape"); step("sugere comandos ao digitar ^");
  for (let i = 0; i < 4; i++) { await click("Nova etiqueta"); await p.waitForSelector("#pzp-new-tpl"); await p.type("#pzp-new-name", "m" + i); await p.select("#pzp-new-tpl", String(i)); await click("Criar"); await p.waitForFunction((i) => document.querySelector(".pzp-name strong")?.textContent === `m${i}.zpl`, {}, i); await drawn(); await settle(500); assert.equal(await p.$(".pzp-problem"), null); await (await p.$(".pzp-canvas")).screenshot({ path: `${out}/modelo-${i}.png` }); } step("os 4 modelos são criados e desenhados");
  const cdp = await p.createCDPSession(); await cdp.send("Browser.setDownloadBehavior", { behavior: "allow", downloadPath: out }); await click("PNG"); await settle(1200); assert.equal((await fs.readFile(out + "/m3.png")).subarray(1, 4).toString(), "PNG"); step("exporta PNG");
  await p.goto(base + "/tab?dark"); await p.waitForSelector(".pzp-item"); await click("Etiqueta", ".pzp-item"); await drawn(); await settle(); await p.screenshot({ path: out + "/4-tarefa-escuro.png" });
  await pick(40, 40); await p.$eval(".pzp-text", (e) => e.select()); await p.type(".pzp-text", "Olá mundo"); await settle(); await click("Salvar"); await settle(); assert.equal(docs.get("et").body, "# Etiqueta\n\n```zpl\n^XA\n^CI28\n^FO20,20^A0N,40,40^FDOlá mundo^FS\n^XZ\n```\n"); assert.equal(docs.get("et").latestRevisionNumber, 2); step("aba da tarefa salva nova revisão do documento");
  await click("Nova etiqueta"); await p.type("#pzp-new-name", "Etiqueta de Saída"); await click("Criar"); await drawn(); assert.ok(docs.has("etiqueta-etiqueta-de-saida")); step("cria documento na tarefa");
  }
  assert.deepEqual(errors, []); step("sem erros no console");
} catch (e) { await p?.screenshot({ path: `${out}/falha-${part}.png` }); console.log("FALHOU", e.message, await p?.evaluate(() => document.body.innerText.slice(0, 600))); process.exitCode = 1; }
finally { await browser.close(); server.close(); await fs.rm(root, { recursive: true, force: true }); }
process.exit();
