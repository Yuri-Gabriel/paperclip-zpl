import type { Encoding } from "./types.js";

const table = new Map<string, number>();
const cp1252 = new TextDecoder("windows-1252");
for (let i = 0; i < 256; i++) table.set(cp1252.decode(new Uint8Array([i])), i);

export function decode(bytes: Uint8Array): { text: string; encoding: Encoding } {
  try {
    return { text: new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes), encoding: "utf-8" };
  } catch {
    return { text: cp1252.decode(bytes), encoding: "windows-1252" };
  }
}

export function encode(text: string, encoding: Encoding): Uint8Array {
  if (encoding === "utf-8") return new TextEncoder().encode(text);
  return Uint8Array.from([...text], (c) => {
    const b = table.get(c);
    if (b === undefined) throw new Error(`O caractere "${c}" não existe em Latin-1, a codificação deste arquivo. Troque o caractere ou grave em UTF-8.`);
    return b;
  });
}

/** O editor trabalha só com \n; as quebras originais voltam em `restoreEol`. */
export const toLf = (text: string) => text.replace(/\r\n?/g, "\n");

/** Linhas intactas no começo e no fim mantêm a própria quebra; as novas usam a mais comum do arquivo. */
export function restoreEol(original: string, next: string): string {
  const old = original.split(/(\r\n|\r|\n)/);
  const lines = old.filter((_, i) => i % 2 === 0), eols = old.filter((_, i) => i % 2 === 1);
  const count = (e: string) => eols.filter((x) => x === e).length;
  const main = eols.length ? ["\r\n", "\n", "\r"].reduce((a, b) => (count(b) > count(a) ? b : a)) : "\n";
  const out = next.split("\n");
  let a = 0;
  while (a < lines.length && a < out.length && lines[a] === out[a]) a++;
  let b = 0;
  while (b < lines.length - a && b < out.length - a && lines[lines.length - 1 - b] === out[out.length - 1 - b]) b++;
  return out.map((line, i) => {
    if (i === out.length - 1) return line;
    const tail = i >= out.length - b ? lines.length - (out.length - i) : -1;
    return line + ((i < a ? eols[i] : eols[tail]) ?? main);
  }).join("");
}
