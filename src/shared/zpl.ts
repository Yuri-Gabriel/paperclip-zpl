/** Leitura e edição textual de ZPL: cada operação troca só o trecho necessário do código. */

export interface Command { name: string; from: number; argsFrom: number; to: number; args: string }
export interface Label { from: number; to: number; closed: boolean; commands: Command[] }
export type Kind = "text" | "barcode" | "box" | "graphic";
export interface Field { from: number; to: number; closed: boolean; kind: Kind; title: string; x: number; y: number; commands: Command[] }

const BARCODES: Record<string, string> = {
  B0: "Aztec", B1: "Code 11", B2: "Intercalado 2 de 5", B3: "Code 39", B4: "Code 49", B7: "PDF417", B8: "EAN-8", B9: "UPC-E", BA: "Code 93", BB: "CODABLOCK",
  BC: "Code 128", BD: "MaxiCode", BE: "EAN-13", BF: "MicroPDF417", BI: "2 de 5 industrial", BJ: "2 de 5 padrão", BK: "Codabar", BL: "LOGMARS", BM: "MSI",
  BO: "Aztec", BP: "Plessey", BQ: "QR Code", BR: "GS1 DataBar", BS: "UPC/EAN extensão", BT: "TLC39", BU: "UPC-A", BX: "Data Matrix", BZ: "POSTAL",
};
/** Posição do argumento de altura (ou ampliação, no QR) em cada código de barras. */
const HEIGHT_ARG: Record<string, number> = { B1: 2, B2: 1, B3: 2, B8: 1, B9: 1, BA: 1, BC: 1, BE: 1, BI: 1, BJ: 1, BK: 2, BL: 1, BM: 2, BQ: 2, BU: 1, BX: 1 };
const SHAPES = new Set(["GB", "GC", "GD", "GE"]);
const PRINTS = new Set(["FD", "FV", "SN", "FN", "GF", "GS", "XG", "IM", ...SHAPES]);
const IN_FIELD = new Set(["FO", "FT", "A", "FB", "TB", "FH", "FR", "FP", "FM", "SF", ...PRINTS, ...Object.keys(BARCODES)]);
/** Comandos que valem dali em diante e mudam o desenho dos campos seguintes. */
const STATE = new Set(["CI", "CF", "BY", "FW", "LH", "LT", "LS", "PO", "PM", "LR", "PA"]);

export function tokenize(src: string): Command[] {
  const out: Command[] = [];
  const start = /[\^~]/g;
  for (let m = start.exec(src); m; ) {
    const from = m.index;
    const font = src[from] === "^" && src[from + 1]?.toUpperCase() === "A";
    const argsFrom = Math.min(src.length, from + (font ? 2 : 3));
    const next = /\^|~(?=[A-Za-z]{2})/g;
    next.lastIndex = argsFrom;
    const to = next.exec(src)?.index ?? src.length;
    out.push({ name: src.slice(from + 1, argsFrom).toUpperCase(), from, argsFrom, to, args: src.slice(argsFrom, to) });
    start.lastIndex = to;
    m = start.exec(src);
  }
  return out;
}

/** Outros caracteres de controle ou outra unidade: só edição pelo código. */
export const visualBlocked = (src: string) => /[\^~]C[CDT]|\^MU[^D\s^]/i.test(src);

export function labels(src: string): Label[] {
  const out: Label[] = [];
  let open: Label | null = null;
  for (const c of tokenize(src)) {
    if (c.name === "XA" && src[c.from] === "^") {
      open = { from: c.from, to: c.to, closed: false, commands: [] };
      out.push(open);
    }
    if (!open) continue;
    open.commands.push(c);
    open.to = c.to;
    if (c.name === "XZ") { open.to = c.argsFrom; open.closed = true; open = null; }
  }
  return out;
}

function titleOf(cmds: Command[]): { kind: Kind; title: string } {
  const names = cmds.map((c) => c.name);
  const bar = names.find((n) => n in BARCODES);
  if (bar) return { kind: "barcode", title: BARCODES[bar] };
  const shape = cmds.find((c) => SHAPES.has(c.name));
  if (shape) {
    const [w, h, t] = numbers(shape), th = t || 1;
    return { kind: "box", title: { GB: (w || th) <= th || (h || th) <= th ? "Linha" : "Caixa", GC: "Círculo", GD: "Diagonal", GE: "Elipse" }[shape.name]! };
  }
  if (names.some((n) => n === "GF" || n === "XG" || n === "IM")) return { kind: "graphic", title: "Imagem" };
  return { kind: "text", title: names.includes("GS") ? "Símbolo" : "Texto" };
}

export function fields(label: Label): Field[] {
  const out: Field[] = [];
  let cur: Command[] = [];
  const flush = (closed: boolean) => {
    if (cur.some((c) => PRINTS.has(c.name))) {
      const pos = cur.find((c) => c.name === "FO" || c.name === "FT");
      const [x, y] = pos ? numbers(pos) : [0, 0];
      const last = cur[cur.length - 1];
      out.push({ from: cur[0].from, to: closed ? last.argsFrom : last.argsFrom + last.args.trimEnd().length, closed, ...titleOf(cur), x: x || 0, y: y || 0, commands: cur });
    }
    cur = [];
  };
  for (const c of label.commands) {
    if (c.name === "XZ") break;
    if (c.name === "FS") { if (cur.length) { cur.push(c); flush(true); } continue; }
    if (cur.length || IN_FIELD.has(c.name)) cur.push(c);
  }
  flush(false);
  return out;
}

// ---- desenho ----

const slice = (src: string, c: Command) => src.slice(c.from, c.to);

/** O renderizador ignora ^SN e ^CI27: equivalentes que imprimem o mesmo na primeira cópia. */
export function forRenderer(src: string): string {
  let out = "", at = 0;
  for (const c of tokenize(src)) {
    let text: string | null = null;
    if (c.name === "SN") text = `^FD${c.args.split(",")[0].replace(/[\r\n]+$/, "")}`;
    else if (c.name === "SF") text = "";
    else if (c.name === "CI" && parseInt(c.args, 10) === 27) text = "^CI28";
    if (text !== null) { out += src.slice(at, c.from) + text; at = c.to; }
  }
  return out + src.slice(at);
}

/** Imagens baixadas (~DG, ~DY) e modelos (^DF) definidos antes, de que a etiqueta pode depender. */
function resources(src: string, all: Label[], index: number): string {
  const until = all[index].from;
  const downloads = tokenize(src).filter((c) => c.from < until && src[c.from] === "~" && (c.name === "DG" || c.name === "DY")).map((c) => slice(src, c));
  const uses = all[index].commands.some((c) => c.name === "XF");
  const formats = uses ? all.slice(0, index).filter((l) => l.commands.some((c) => c.name === "DF")).map((l) => src.slice(l.from, l.to) + (l.closed ? "" : "^XZ")) : [];
  return downloads.join("") + formats.join("");
}
export function labelSource(src: string, all: Label[], index: number): string {
  const l = all[index];
  return forRenderer(resources(src, all, index) + src.slice(l.from, l.to) + (l.closed ? "" : "^XZ"));
}
/** Um campo sozinho, com o estado que ele herda, para medir onde ele aparece. */
export function fieldSource(src: string, all: Label[], index: number, f: Field): string {
  const state = all[index].commands.filter((c) => c.from < f.from && STATE.has(c.name)).map((c) => slice(src, c)).join("");
  const res = f.commands.some((c) => c.name === "XG" || c.name === "IM") ? resources(src, all, index) : "";
  // Invertido (^FR) sozinho no branco continua preto; não muda a área.
  return forRenderer(`${res}^XA${state}${src.slice(f.from, f.to)}${f.closed ? "" : "^FS"}^XZ`);
}
export const homeOf = (label: Label): [number, number] => {
  const c = label.commands.filter((x) => x.name === "LH").at(-1);
  const [x, y] = c ? numbers(c) : [0, 0];
  return [x || 0, y || 0];
};
export interface Area { x: number; y: number; w: number; h: number }
/**
 * Como achar a área de um campo com o menor trabalho: pronta, quando o código já diz a medida;
 * em uma faixa baixa no topo (`height`), somando `dy` depois; ou na etiqueta inteira.
 */
export function areaPlan(src: string, all: Label[], index: number, f: Field): { area: Area } | { zpl: string; height: number | null; dy: number } {
  const whole = { zpl: fieldSource(src, all, index, f), height: null, dy: 0 };
  const pos = find(f, "FO");
  if (!pos || numbers(pos)[2] || find(f, "FT", "TB", "FM") || all[index].commands.some((c) => ["PO", "PM", "LT", "LS", "FW"].includes(c.name))) return whole;
  const [hx, hy] = homeOf(all[index]);
  const p = props(f), at = { x: f.x + hx, y: f.y + hy };
  if (p.width !== undefined) return { area: { ...at, w: Math.max(p.width, p.thickness!), h: Math.max(p.height!, p.thickness!) } };
  const image = find(f, "GF");
  if (image) {
    const [, , total, row] = numbers(image);
    return total && row ? { area: { ...at, w: row * 8, h: Math.ceil(total / row) } } : whole;
  }
  let height = 0;
  if (f.kind === "text" && p.fontHeight && p.direction === "N") height = p.fontHeight * 1.5 * (find(f, "FB") ? (numbers(find(f, "FB")!)[1] || 1) + 0.5 : 1);
  else if (f.kind === "barcode" && p.barHeight && p.direction === "N") height = p.barHeight + 60;
  if (!height) return whole;
  const top = moveField(src.slice(f.from, f.to), fields({ from: 0, to: 0, closed: false, commands: tokenize(src.slice(f.from, f.to)) })[0], f.x, 0);
  const state = all[index].commands.filter((c) => c.from < f.from && STATE.has(c.name)).map((c) => slice(src, c)).join("");
  return { zpl: forRenderer(`^XA${state}${top}${f.closed ? "" : "^FS"}^XZ`), height: Math.ceil(hy + height + 16), dy: f.y };
}
export function declaredSize(label: Label): { width: number | null; height: number | null } {
  const last = (n: string) => { const c = label.commands.filter((x) => x.name === n).at(-1); return (c && numbers(c)[0]) || null; };
  return { width: last("PW"), height: last("LL") };
}
export const isTemplate = (label: Label) => label.commands.some((c) => c.name === "DF");

// ---- edição ----

function numbers(c: Command): number[] { return c.args.split(",").map((p) => parseInt(p, 10)); }
interface Change { from: number; to: number; text: string }
function apply(src: string, changes: Change[]): string {
  return changes.sort((a, b) => b.from - a.from).reduce((s, c) => s.slice(0, c.from) + c.text + s.slice(c.to), src);
}
function withArgs(c: Command, args: string): Change {
  return { from: c.argsFrom, to: c.argsFrom + c.args.trimEnd().length, text: args };
}
function setArg(c: Command, values: Record<number, string | number>): Change {
  const parts = c.args.trimEnd().split(",");
  for (const [i, v] of Object.entries(values)) { while (parts.length <= Number(i)) parts.push(""); parts[Number(i)] = String(v); }
  return withArgs(c, parts.join(","));
}
const coord = (n: number) => Math.min(32000, Math.max(0, Math.round(n)));
const find = (f: Field, ...names: string[]) => f.commands.find((c) => names.includes(c.name));

export function moveField(src: string, f: Field, x: number, y: number): string {
  const pos = find(f, "FO", "FT");
  if (!pos) return apply(src, [{ from: f.from, to: f.from, text: `^FO${coord(x)},${coord(y)}` }]);
  const next: Record<number, number> = {};
  if (coord(x) !== f.x) next[0] = coord(x);
  if (coord(y) !== f.y) next[1] = coord(y);
  return apply(src, [setArg(pos, next)]);
}
export function removeField(src: string, f: Field): string {
  // Leva junto a linha, quando o campo ocupa a linha inteira (inclusive o "\n" literal que alguns geradores deixam).
  let from = f.from, to = f.to;
  while (from > 0 && /[ \t]/.test(src[from - 1])) from--;
  const rest = /^(?:\\n)?[ \t]*(\n|$)/.exec(src.slice(to));
  if ((from === 0 || src[from - 1] === "\n") && rest) to += rest[0].length; else from = f.from;
  return src.slice(0, from) + src.slice(to);
}
export function duplicateField(src: string, f: Field): string {
  const copy = src.slice(f.from, f.to) + (f.closed ? "" : "^FS");
  const one = fields({ from: 0, to: copy.length, closed: false, commands: tokenize(copy) })[0];
  return apply(src, [{ from: f.to, to: f.to, text: `${f.closed ? "" : "^FS"}\n${moveField(copy, one, f.x + 20, f.y + 20)}` }]);
}

const fontArgs = /^(.)([NRIB]?),?([\s\S]*)$/i;
function font(c: Command) {
  const m = fontArgs.exec(c.args.trimEnd());
  const rest = (m?.[3] ?? "").split(",");
  return { name: m?.[1] ?? "0", dir: (m?.[2] ?? "").toUpperCase(), rest, height: parseInt(rest[0], 10) || null, width: parseInt(rest[1], 10) || null };
}

export interface Props {
  text: string | null; textLocked: boolean;
  fontHeight?: number | null; fontWidth?: number | null;
  barHeight?: number | null; barHeightLabel?: string; module?: number | null;
  width?: number; height?: number; thickness?: number;
  direction?: string;
}
const QR = /^[HQML]?[AM],/i;
function hexIndicator(f: Field): string | null {
  const fh = find(f, "FH");
  return fh ? fh.args.trim()[0] ?? "_" : null;
}
function unhex(text: string, mark: string): string | null {
  const esc = mark.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&");
  let ok = true;
  const out = text.replace(new RegExp(`(?:${esc}[0-9a-f]{2})+`, "gi"), (run) => {
    const bytes = Uint8Array.from(run.split(mark).slice(1), (h) => parseInt(h, 16));
    try { return new TextDecoder("utf-8", { fatal: true }).decode(bytes); } catch { ok = false; return run; }
  });
  return ok ? out : null;
}

export function props(f: Field): Props {
  const p: Props = { text: null, textLocked: false };
  const data = find(f, "FD", "FV", "SN");
  if (data) {
    let raw = data.args.replace(/[\r\n]+$/, "");
    if (data.name === "SN") raw = raw.split(",")[0];
    const mark = hexIndicator(f);
    const text = mark ? unhex(raw, mark) : raw;
    p.text = text === null ? raw : find(f, "BQ") ? text.replace(QR, "") : text;
    p.textLocked = text === null;
  }
  const a = find(f, "A");
  if (f.kind === "text" && a) { const x = font(a); p.fontHeight = x.height; p.fontWidth = x.width; p.direction = x.dir || "N"; }
  if (f.kind === "barcode") {
    const b = f.commands.find((c) => c.name in BARCODES)!;
    const at = HEIGHT_ARG[b.name];
    if (at !== undefined) { p.barHeight = numbers(b)[at] || null; p.barHeightLabel = b.name === "BQ" ? "Ampliação" : b.name === "BX" ? "Módulo" : "Altura"; }
    const by = find(f, "BY");
    if (by && b.name !== "BQ" && b.name !== "BX") p.module = numbers(by)[0] || null;
    if (b.name !== "BQ" && b.name !== "BD") p.direction = /^[NRIB]/i.exec(b.args)?.[0].toUpperCase() ?? "N";
  }
  const shape = find(f, "GB");
  if (shape) { const [w, h, t] = numbers(shape); p.thickness = t || 1; p.width = w || p.thickness; p.height = h || p.thickness; }
  return p;
}

export function setText(src: string, f: Field, value: string): string {
  const data = find(f, "FD", "FV", "SN");
  if (!data) return src;
  const mark = hexIndicator(f) ?? (/[\^~]/.test(value) ? "_" : null);
  let raw = value.replace(/[\r\n]+/g, " ");
  if (mark) raw = [...raw].map((c) => (c === "^" || c === "~" || c === mark ? mark + c.charCodeAt(0).toString(16).toUpperCase().padStart(2, "0") : c)).join("");
  const changes: Change[] = [];
  const old = data.args.replace(/[\r\n]+$/, "");
  if (data.name === "SN") {
    if (raw.includes(",")) throw new Error("O texto de um campo sequencial (^SN) não pode ter vírgula.");
    changes.push({ from: data.argsFrom, to: data.argsFrom + old.split(",")[0].length, text: raw });
  } else {
    const prefix = find(f, "BQ") ? QR.exec(old)?.[0] ?? "" : "";
    changes.push({ from: data.argsFrom, to: data.argsFrom + old.length, text: prefix + raw });
  }
  if (mark && !find(f, "FH")) changes.push({ from: data.from, to: data.from, text: "^FH" });
  return apply(src, changes);
}

export type NumericProp = "fontHeight" | "fontWidth" | "barHeight" | "module" | "width" | "height" | "thickness";
export function setNumber(src: string, f: Field, prop: NumericProp, value: number): string {
  const v = Math.min(32000, Math.max(1, Math.round(value)));
  if (prop === "fontHeight" || prop === "fontWidth") {
    const a = find(f, "A");
    if (!a) return src;
    const x = font(a);
    while (x.rest.length < 2) x.rest.push("");
    x.rest[prop === "fontHeight" ? 0 : 1] = String(v);
    return apply(src, [withArgs(a, `${x.name}${x.dir},${x.rest.join(",")}`)]);
  }
  if (prop === "barHeight") { const b = f.commands.find((c) => c.name in BARCODES)!; return apply(src, [setArg(b, { [HEIGHT_ARG[b.name]]: v })]); }
  if (prop === "module") return apply(src, [setArg(find(f, "BY")!, { 0: Math.min(10, v) })]);
  return apply(src, [setArg(find(f, "GB")!, { [{ width: 0, height: 1, thickness: 2 }[prop]]: v })]);
}
export function setDirection(src: string, f: Field, dir: string): string {
  const a = f.kind === "text" ? find(f, "A") : undefined;
  if (a) { const x = font(a); return apply(src, [withArgs(a, `${x.name}${dir},${x.rest.join(",")}`)]); }
  const b = f.commands.find((c) => c.name in BARCODES);
  return b ? apply(src, [setArg(b, { 0: dir })]) : src;
}

export const NEW_FIELDS = {
  text: { name: "Texto", code: "^FO50,50^A0N,40,40^FDTexto^FS" },
  barcode: { name: "Código de barras", code: "^FO50,50^BY2^BCN,100,Y,N,N^FD123456789^FS" },
  qr: { name: "QR Code", code: "^FO50,50^BQN,2,6^FDQA,123456789^FS" },
  line: { name: "Linha", code: "^FO50,50^GB400,1,3^FS" },
  box: { name: "Caixa", code: "^FO50,50^GB400,200,3^FS" },
} as const;
export type NewField = keyof typeof NEW_FIELDS;
export function addField(src: string, label: Label, kind: NewField): string {
  const end = label.closed ? label.to - 3 : label.to;
  const before = end > 0 && src[end - 1] !== "\n" ? "\n" : "";
  return src.slice(0, end) + before + NEW_FIELDS[kind].code + "\n" + src.slice(end);
}

// ---- verificação ----

export interface Issue { from: number; to: number; severity: "error" | "warning"; message: string }
export function lint(src: string, known: (name: string) => boolean): Issue[] {
  if (!src.trim()) return [];
  if (/[\^~]C[CDT]/i.test(src)) return [];
  const out: Issue[] = [];
  const all = labels(src);
  if (!all.length) return [{ from: 0, to: Math.min(3, src.length), severity: "error", message: "Falta ^XA, que inicia a etiqueta." }];
  for (const l of all) {
    if (!l.closed) out.push({ from: l.from, to: l.from + 3, severity: "error", message: "Esta etiqueta não tem ^XZ no fim; a impressora ficaria esperando." });
    for (const f of fields(l)) {
      const data = f.commands.filter((c) => c.name === "FD" || c.name === "FV" || c.name === "SN");
      if (!f.closed || data.length > 1 || f.commands.filter((c) => c.name === "FO" || c.name === "FT").length > 1)
        out.push({ from: f.from, to: Math.min(f.to, f.from + 3), severity: "warning", message: "Falta ^FS para fechar este campo." });
    }
  }
  for (const c of tokenize(src)) if (!known(c.name)) out.push({ from: c.from, to: c.argsFrom, severity: "warning", message: `Comando não reconhecido: ${src.slice(c.from, c.argsFrom)}.` });
  return out;
}
