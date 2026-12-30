import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs/promises"; import os from "node:os"; import path from "node:path"; import { execFileSync } from "node:child_process";
import esbuild from "esbuild";
const tmp = await fs.mkdtemp(path.join(os.tmpdir(), "pzp-"));
test.after(() => fs.rm(tmp, { recursive: true, force: true }));
const mod = async (f) => { const outfile = path.join(tmp, path.basename(f) + ".mjs"); await esbuild.build({ entryPoints: [f], bundle: true, platform: "node", format: "esm", outfile, logLevel: "error" }); return import(outfile); };
const [md, z, t, files, cmds, tpl] = await Promise.all(["src/shared/markdown.ts", "src/shared/zpl.ts", "src/shared/text.ts", "src/worker/files.ts", "src/ui/commands.ts", "src/ui/templates.ts"].map(mod));
const only = (s, i = 0, l = 0) => z.fields(z.labels(s)[l])[i];
const wrap = (s) => `^XA\n${s}\n^XZ`;

test("lê etiquetas e campos", () => {
  const s = "^XA^LH60,06\n^FO15,030^A0N74,74^FDBYD^FS\\n\n^FO195,563^BY3^BCN,193,Y,N^FDU1^FS\n^FO0,47^GB810,1,3^FS\n^FO1,1^GB80,90,3^FS\n^FO2,2^GFA,8,8,1,FF^FS\n^FXnota^FS\n^XZ\n^XA^FDx^XZ";
  const l = z.labels(s); assert.equal(l.length, 2); assert.deepEqual(l.map((x) => x.closed), [true, true]);
  assert.deepEqual(z.fields(l[0]).map((f) => [f.title, f.x, f.y]), [["Texto", 15, 30], ["Code 128", 195, 563], ["Linha", 0, 47], ["Caixa", 1, 1], ["Imagem", 2, 2]]);
  assert.equal(z.fields(l[1])[0].closed, false);
});
test("move trocando só as coordenadas", () => {
  const s = wrap("^FO020,065,1^A0N55,100^FDa^FS");
  assert.equal(z.moveField(s, only(s), 20, 65), s);
  assert.equal(z.moveField(s, only(s), 30, 65), s.replace("020,065,1", "30,065,1"));
  assert.equal(z.moveField(s, only(s), -5, 65), s.replace("020", "0"));
  const n = wrap("^A0N,20,20^FDa^FS"); assert.equal(z.moveField(n, only(n), 5, 6), wrap("^FO5,6^A0N,20,20^FDa^FS"));
});
test("texto: vírgulas, controle, hexadecimal, sequencial e QR", () => {
  const s = wrap("^FO1,1^A0N,20,20^FDvelho^FS");
  assert.equal(z.setText(s, only(s), "a, b ç"), s.replace("velho", "a, b ç"));
  const c = z.setText(s, only(s), "10^2_~"); assert.equal(c, s.replace("^FDvelho", "^FH^FD10_5E2_5F_7E")); assert.equal(z.props(only(c)).text, "10^2_~");
  const h = wrap("^FO1,1^FH\\^FDa\\C3\\A7^FS"); assert.equal(z.props(only(h)).text, "aç");
  const bad = wrap("^FO1,1^FH^FDa_87^FS"); assert.equal(z.props(only(bad)).textLocked, true);
  const q = wrap("^FO1,1^BQN,2,6^FDQA,x,y^FS"); assert.equal(z.props(only(q)).text, "x,y"); assert.equal(z.setText(q, only(q), "novo"), q.replace("x,y", "novo"));
  const n = wrap("^FO1,1^BC,100,N,N,N^SNU_1,0,Y^FS"); assert.equal(z.props(only(n)).text, "U_1"); assert.equal(z.setText(n, only(n), "U_2"), n.replace("U_1", "U_2")); assert.throws(() => z.setText(n, only(n), "a,b"), /vírgula/);
});
test("medidas e rotação, com as grafias usadas pelos sistemas", () => {
  for (const [a, b] of [["^A0N30,40", "^A0N,50,40"], ["^A0N,30,40", "^A0N,50,40"], ["^A0,30,40", "^A0,50,40"], ["^A0N,30", "^A0N,50,"], ["^A@N,30,40,E:X.TTF", "^A@N,50,40,E:X.TTF"]]) {
    const s = wrap(`^FO1,1${a}^FDx^FS`); assert.equal(z.props(only(s)).fontHeight, 30, a); assert.equal(z.setNumber(s, only(s), "fontHeight", 50), wrap(`^FO1,1${b}^FDx^FS`));
  }
  const r = wrap("^FO1,1^A0,30,40^FDx^FS"); assert.match(z.setDirection(r, only(r), "R"), /\^A0R,30,40/);
  const b = wrap("^FO1,1^BY3,2^BC,100,N^FDx^FS"), p = z.props(only(b)); assert.deepEqual([p.barHeight, p.module, p.direction], [100, 3, "N"]);
  assert.match(z.setNumber(b, only(b), "barHeight", 80), /\^BC,80,N/); assert.match(z.setNumber(b, only(b), "module", 2), /\^BY2,2/); assert.match(z.setDirection(b, only(b), "B"), /\^BCB,100,N/);
  const g = wrap("^FO1,1^GB800,,3,B^FS"); assert.deepEqual([z.props(only(g)).width, z.props(only(g)).height], [800, 3]); assert.match(z.setNumber(g, only(g), "height", 9), /GB800,9,3,B/);
});
test("adiciona, duplica e remove", () => {
  const s = "^XA\n^FO1,1^FDa^FS\\n\n^FO2,2^FDb^FS^FO3,3^FDc^FS\n^XZ\n^XA^XZ";
  assert.equal(z.removeField(s, only(s, 0)), s.replace("^FO1,1^FDa^FS\\n\n", ""));
  assert.equal(z.removeField(s, only(s, 1)), s.replace("^FO2,2^FDb^FS", ""));
  const d = z.duplicateField(s, only(s, 1)); assert.deepEqual(z.fields(z.labels(d)[0]).map((f) => f.x), [1, 2, 22, 3]);
  for (const k of Object.keys(z.NEW_FIELDS)) { const n = z.addField(s, z.labels(s)[0], k); assert.equal(z.fields(z.labels(n)[0]).length, 4, k); assert.equal(z.labels(n).length, 2); }
  assert.ok(z.addField(s, z.labels(s)[1], "qr").endsWith("^XA\n^FO50,50^BQN,2,6^FDQA,123456789^FS\n^XZ"));
});
test("prévia: ^SN vira ^FD, modelos e imagens acompanham", () => {
  assert.equal(z.forRenderer("^XA^CI27^SNU_1,0,Y^FS^XZ"), "^XA^CI28^FDU_1^FS^XZ");
  const s = "~DGR:A.GRF,8,1,FF^XA^DFR:T.ZPL^FO1,1^FN1^FS^XZ^XA^XFR:T.ZPL^FN1^FDx^FS^XZ^XA^FO1,1^FDz^FS^XZ", l = z.labels(s);
  assert.match(z.labelSource(s, l, 1), /^~DGR:A\.GRF,8,1,FF\^XA\^DF.*\^XZ\^XA\^XF/); assert.doesNotMatch(z.labelSource(s, l, 2), /\^DF/);
});
test("área do campo: atalho e medida inteira", () => {
  const s = "^XA^LH10,5^FO20,30^A0N,40,40^FDa^FS^FO1,2^GB800,,3^FS^FO3,4^GFA,8,16,2,FF^FS^FO9,9^A0R,40,40^FDa^FS^XZ", l = z.labels(s), f = z.fields(l[0]);
  const a = z.areaPlan(s, l, 0, f[0]); assert.equal(a.zpl, "^XA^LH10,5^FO20,0^A0N,40,40^FDa^FS^XZ"); assert.equal(a.dy, 30); assert.equal(a.height, 81);
  assert.deepEqual(z.areaPlan(s, l, 0, f[1]).area, { x: 11, y: 7, w: 800, h: 3 }); assert.deepEqual(z.areaPlan(s, l, 0, f[2]).area, { x: 13, y: 9, w: 16, h: 8 }); assert.equal(z.areaPlan(s, l, 0, f[3]).height, null);
});
test("verificação", () => {
  const bad = (s) => z.lint(s, cmds.isKnown).map((i) => i.severity[0] + ":" + i.message.slice(0, 12));
  assert.deepEqual(bad("oi"), ["e:Falta ^XA, q"]); assert.deepEqual(bad("^XA^FO1,1^FDx^FS"), ["e:Esta etiquet"]);
  assert.deepEqual(bad("^XA^FO1,1^FDx^FO2,2^FDy^FS^XZ"), ["w:Falta ^FS pa"]); assert.deepEqual(bad("^XA^QQ9^XZ"), ["w:Comando não "]);
  for (const x of tpl.TEMPLATES) assert.deepEqual(bad(x.source), [], x.name);
  assert.equal(z.visualBlocked("^XA^CC+"), true); assert.equal(z.visualBlocked("^XA^MUM^XZ"), true); assert.equal(z.visualBlocked("^XA^MUD^XZ"), false);
});
test("markdown: troca só o bloco zpl", () => {
  const body = "# T\r\n```zpl\r\n^XA\r\n^XZ\r\n```\r\nfim"; const b = md.extractBlocks(body);
  assert.deepEqual(b.map((x) => [x.heading, x.source]), [["T", "^XA\n^XZ"]]); assert.equal(md.replaceBlock(body, 0, b[0].source), body);
});
test("quebras de linha: só a parte editada muda", () => {
  assert.equal(t.restoreEol("a\r\nb\nc\r\nd", "a\nX\nY\nc\nd"), "a\r\nX\r\nY\r\nc\r\nd"); assert.equal(t.restoreEol("a\r\nb\nc\r\n", "Z\nb\nc\n"), "Z\r\nb\nc\r\n"); assert.equal(t.restoreEol("a\r\n", "a"), "a"); assert.equal(t.restoreEol("", "a\nb"), "a\nb");
});
test("arquivos: Latin-1, CRLF, conflito, conversão, busca e criação", async () => {
  const root = path.join(tmp, "proj"); await fs.mkdir(path.join(root, "gerado"), { recursive: true }); await fs.mkdir(path.join(root, "vendor")); execFileSync("git", ["init", "-q", root]);
  await fs.writeFile(path.join(root, ".gitignore"), "gerado\nvendor\n"); await fs.writeFile(path.join(root, "vendor/x.zpl"), "^XA"); await fs.writeFile(path.join(root, "nota.txt"), "^XA");
  const f = path.join(root, "gerado/UMA_1.ZPL"), raw = Buffer.from("^XA\r\n^FDInd\xfastria^FS\r\n^XZ", "latin1"); await fs.writeFile(f, raw);
  await fs.writeFile(path.join(root, "b.zpl"), "^XA^XZ"); await fs.utimes(path.join(root, "b.zpl"), 1, 1);
  const l = await files.listLabels(root, "p", "", false); assert.deepEqual(l.items.map((i) => i.container), ["gerado/UMA_1.ZPL", "b.zpl"]); assert.equal((await files.listLabels(root, "p", "uma gerado", false)).total, 1);
  const d = await files.loadFile(root, "gerado/UMA_1.ZPL"); assert.equal(d.encoding, "windows-1252"); assert.equal(d.source, "^XA\n^FDIndústria^FS\n^XZ");
  assert.equal((await files.saveFile(root, "gerado/UMA_1.ZPL", d.source, d.version)).version, d.version); assert.deepEqual(await fs.readFile(f), raw);
  await assert.rejects(files.saveFile(root, "gerado/UMA_1.ZPL", d.source + "漢", d.version), /Latin-1/); assert.deepEqual(await fs.readFile(f), raw);
  const s = await files.saveFile(root, "gerado/UMA_1.ZPL", d.source.replace("Ind", "IND"), d.version); assert.equal((await fs.readFile(f)).toString("latin1"), "^XA\r\n^FDIND\xfastria^FS\r\n^XZ");
  assert.equal((await files.saveFile(root, "gerado/UMA_1.ZPL", "x", d.version)).status, "conflict");
  assert.equal((await files.saveFile(root, "gerado/UMA_1.ZPL", d.source, s.version, "utf-8")).encoding, "utf-8"); assert.equal(await fs.readFile(f, "utf8"), "^XA\r\n^FDIndústria^FS\r\n^XZ");
  await files.createFile(root, "etiquetas/n.zpl", "^XA^XZ"); assert.equal((await files.listLabels(root, "p", "", false)).total, 3); await assert.rejects(files.createFile(root, "etiquetas/n.zpl", "x"), /Já existe/);
});
test("arquivos: não sai da pasta do projeto", async () => {
  const root = path.join(tmp, "p2"), out = path.join(tmp, "fora"); await fs.mkdir(root); await fs.mkdir(out);
  await fs.writeFile(path.join(out, "s.zpl"), "segredo"); await fs.writeFile(path.join(root, ".env"), "s"); await fs.symlink(out, path.join(root, "link")); await fs.symlink(path.join(root, ".env"), path.join(root, "e.zpl"));
  for (const p of ["../fora/s.zpl", "/etc/x.zpl", "link/s.zpl", ".git/x.zpl", "a/../../fora/s.zpl", ".env", "e.zpl"]) await assert.rejects(files.loadFile(root, p), undefined, p);
  await assert.rejects(files.createFile(root, "link/n.zpl", "x"), /fora da pasta/); await assert.rejects(files.createFile(root, "package.json", "x"), /\.zpl/); assert.deepEqual(await fs.readdir(out), ["s.zpl"]);
});
