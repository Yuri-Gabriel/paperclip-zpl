import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { constants } from "node:fs";
import * as fs from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { decode, encode, restoreEol, toLf } from "../shared/text.js";
import type { Encoding, LabelList, LoadedLabel, SaveResult } from "../shared/types.js";

const run = promisify(execFile);
const MAX_BYTES = 2_000_000;
const MAX_FILES = 100_000;
const PAGE = 200;
const LABEL = /\.zpl$/i;
const SKIP = /(^|\/)(node_modules|vendor|\.git)(\/|$)/;

const hash = (data: Uint8Array) => createHash("sha256").update(data).digest("hex");

/** Caminho real de um arquivo do projeto. Recusa sair da pasta, inclusive por link simbólico. */
async function resolveInside(root: string, rel: string, creating = false): Promise<string> {
  if (!rel || rel.includes("\0") || path.isAbsolute(rel)) throw new Error("Caminho inválido.");
  const parts = rel.split(/[\\/]/);
  if (parts.some((p) => p === ".." || p.toLowerCase() === ".git")) throw new Error("Caminho inválido.");
  if (!LABEL.test(rel)) throw new Error("Use um arquivo .zpl.");
  const base = await fs.realpath(root);
  const target = path.join(base, ...parts);
  let probe = target;
  if (creating) {
    probe = path.dirname(target);
    while (!(await fs.lstat(probe).catch(() => null))) probe = path.dirname(probe);
  }
  const real = await fs.realpath(probe);
  if (real !== base && !real.startsWith(base + path.sep)) throw new Error("O arquivo fica fora da pasta do projeto.");
  if (!creating && !LABEL.test(real)) throw new Error("Use um arquivo .zpl.");
  return creating ? target : real;
}

async function candidates(root: string): Promise<string[]> {
  const git = async (flags: string) => {
    const { stdout } = await run("git", ["-c", "safe.directory=*", "-C", root, "ls-files", "-z", flags, "--exclude-standard", "--", ":(icase)*.zpl"], {
      maxBuffer: 64_000_000, timeout: 20_000, env: { ...process.env, GIT_OPTIONAL_LOCKS: "0" },
    });
    return stdout.split("\0").filter(Boolean);
  };
  try {
    // Etiquetas geradas pelos sistemas costumam estar no .gitignore: entram também.
    const found = await Promise.all([git("-co"), git("-oi")]);
    return [...new Set(found.flat())].filter((p) => !SKIP.test(p));
  } catch {
    const out: string[] = [], queue = [""];
    for (let dir = queue.shift(); dir !== undefined && out.length < MAX_FILES; dir = queue.shift()) {
      for (const e of await fs.readdir(path.join(root, dir), { withFileTypes: true }).catch(() => [])) {
        const rel = dir ? `${dir}/${e.name}` : e.name;
        if (e.isDirectory() && !SKIP.test(rel)) queue.push(rel);
        else if (e.isFile() && LABEL.test(e.name)) out.push(rel);
      }
    }
    return out;
  }
}

interface Entry { path: string; mtime: number }
const cache = new Map<string, { at: number; entries: Promise<Entry[]> }>();
async function scan(root: string): Promise<Entry[]> {
  const files = await candidates(root);
  const out: Entry[] = [];
  for (let i = 0; i < files.length; i += 256) {
    const stats = await Promise.all(files.slice(i, i + 256).map((p) => fs.stat(path.join(root, p)).then((s) => (s.isFile() ? { path: p, mtime: s.mtimeMs } : null), () => null)));
    for (const s of stats) if (s) out.push(s);
  }
  return out.sort((a, b) => b.mtime - a.mtime || a.path.localeCompare(b.path));
}
function entriesOf(root: string, fresh: boolean): Promise<Entry[]> {
  const hit = cache.get(root);
  if (hit && !fresh && Date.now() - hit.at < 60_000) return hit.entries;
  const entries = scan(root);
  cache.set(root, { at: Date.now(), entries });
  entries.catch(() => cache.delete(root));
  return entries;
}

const writable = (file: string) => fs.access(file, constants.W_OK).then(() => true, () => false);

/** Mais recentes primeiro. Cada palavra do filtro precisa aparecer no caminho. */
export async function listLabels(root: string, projectId: string, query: string, fresh: boolean): Promise<LabelList> {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const hits = (await entriesOf(root, fresh)).filter((e) => { const p = e.path.toLowerCase(); return words.every((w) => p.includes(w)); });
  const items = await Promise.all(hits.slice(0, PAGE).map(async (e) => ({
    ref: { kind: "file" as const, projectId, path: e.path }, title: path.basename(e.path), container: e.path, readOnly: !(await writable(path.join(root, e.path))),
  })));
  return { items, total: hits.length, suggestedFolder: "etiquetas" };
}

async function read(file: string) {
  if ((await fs.stat(file)).size > MAX_BYTES) throw new Error("O arquivo passa de 2 MB, o limite desta tela.");
  const bytes = await fs.readFile(file);
  return { bytes, ...decode(bytes) };
}

export async function loadFile(root: string, rel: string): Promise<LoadedLabel> {
  const file = await resolveInside(root, rel);
  const { bytes, text, encoding } = await read(file);
  const readOnly = !(await writable(file));
  return { source: toLf(text), version: hash(bytes), encoding, readOnly, readOnlyReason: readOnly ? "O arquivo pertence a outro usuário do sistema e não aceita escrita." : null };
}

export async function saveFile(root: string, rel: string, source: string, version: string, convert?: Encoding): Promise<SaveResult> {
  const file = await resolveInside(root, rel);
  const old = await read(file);
  if (hash(old.bytes) !== version) return { status: "conflict" };
  const encoding = convert ?? old.encoding;
  const next = encode(restoreEol(old.text, toLf(source)), encoding);
  if (hash(next) !== version) await fs.writeFile(file, next);
  // Só ASCII é igual nas duas codificações e volta a ser lido como UTF-8.
  return { status: "saved", version: hash(next), encoding: decode(next).encoding };
}

export async function createFile(root: string, rel: string, source: string): Promise<void> {
  const file = await resolveInside(root, rel, true);
  await fs.mkdir(path.dirname(file), { recursive: true });
  try {
    await fs.writeFile(file, source.replace(/\n*$/, "\n"), { encoding: "utf8", flag: "wx" });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EEXIST") throw new Error("Já existe um arquivo com esse nome.");
    throw error;
  }
  cache.delete(root);
}
