export interface ZplBlock { index: number; heading: string | null; source: string; first: number; last: number; indent: string }

/** Blocos ```zpl de um Markdown. `first`/`last` são as linhas de conteúdo (last exclusivo). */
export function extractBlocks(body: string): ZplBlock[] {
  const lines = body.split("\n");
  const blocks: ZplBlock[] = [];
  let heading: string | null = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].replace(/\r$/, "");
    const open = /^([ \t]*)(`{3,}|~{3,})\s*([^\s`]*)/.exec(line);
    if (!open) {
      const h = /^#{1,6}\s+(.+?)\s*#*$/.exec(line);
      if (h) heading = h[1].replace(/[*_`]/g, "");
      continue;
    }
    const [, indent, fence, lang] = open;
    const isClose = (l: string) => {
      const t = l.trim();
      return t.length >= fence.length && [...t].every((c) => c === fence[0]);
    };
    let end = i + 1;
    while (end < lines.length && !isClose(lines[end])) end++;
    if (lang.toLowerCase() === "zpl" && end < lines.length) {
      const source = lines.slice(i + 1, end)
        .map((l) => l.replace(/\r$/, ""))
        .map((l) => (l.startsWith(indent) ? l.slice(indent.length) : l.trimStart()))
        .join("\n");
      blocks.push({ index: blocks.length, heading, source, first: i + 1, last: end, indent });
    }
    i = end;
  }
  return blocks;
}

/** Troca só o conteúdo do bloco; o resto do Markdown fica byte a byte igual. */
export function replaceBlock(body: string, index: number, source: string): string {
  const block = extractBlocks(body)[index];
  if (!block) throw new Error("O bloco da etiqueta não existe mais neste documento.");
  if (/^[ \t]*(`{3,}|~{3,})\s*$/m.test(source)) throw new Error("O código da etiqueta não pode conter uma linha só com ``` ou ~~~.");
  const lines = body.split("\n");
  const cr = lines[block.first - 1].endsWith("\r") ? "\r" : "";
  const content = source.replace(/\r/g, "").replace(/\n+$/, "").split("\n").map((l) => (l ? block.indent + l : l) + cr);
  lines.splice(block.first, block.last - block.first, ...content);
  return lines.join("\n");
}
