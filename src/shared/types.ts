export const PLUGIN_ID = "paperclip-zpl";
export const PLUGIN_VERSION = "0.1.0";
export const PAGE_ROUTE = "etiquetas";

export const ACTIONS = {
  projects: "projects", listProject: "list-project", listIssue: "list-issue", load: "load", save: "save", create: "create",
} as const;

export interface ProjectInfo { id: string; name: string; hasFolder: boolean }

/** Onde uma etiqueta mora. `scratch` é o texto colado, que só existe neste navegador. */
export type LabelRef =
  | { kind: "file"; projectId: string; path: string }
  | { kind: "document"; issueId: string; key: string; block: number }
  | { kind: "scratch" };

export interface LabelItem { ref: LabelRef; title: string; container: string; readOnly: boolean }
/** `total` conta tudo o que casou com o filtro; `items` traz só os mais recentes. */
export interface LabelList { items: LabelItem[]; total: number; suggestedFolder?: string }

export type Encoding = "utf-8" | "windows-1252";
export interface LoadedLabel {
  source: string;
  /** Versão do arquivo ou documento inteiro; o salvamento falha se ela mudou. */
  version: string;
  encoding: Encoding;
  readOnly: boolean;
  readOnlyReason: string | null;
}
/** Conflito volta como resultado, não como erro, para a tela oferecer uma saída. */
export type SaveResult = { status: "saved"; version: string; encoding: Encoding } | { status: "conflict" };

export function refId(ref: LabelRef): string {
  if (ref.kind === "scratch") return "colado";
  return ref.kind === "file" ? `file:${ref.projectId}:${ref.path}` : `document:${ref.issueId}:${ref.key}#${ref.block}`;
}
