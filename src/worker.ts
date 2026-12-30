import { definePlugin, runWorker, type PluginPerformActionContext } from "@paperclipai/plugin-sdk";
import { extractBlocks, replaceBlock } from "./shared/markdown.js";
import { ACTIONS, type LabelItem, type LabelList, type LabelRef, type LoadedLabel, type ProjectInfo, type SaveResult } from "./shared/types.js";
import { createFile, listLabels, loadFile, saveFile } from "./worker/files.js";

const MAX_SOURCE = 1_000_000;

function text(value: unknown, name: string): string {
  if (typeof value !== "string" || !value.trim()) throw new Error(`Parâmetro ausente: ${name}.`);
  return value;
}
function sourceOf(value: unknown): string {
  const s = text(value, "source");
  if (s.length > MAX_SOURCE) throw new Error("A etiqueta passou do tamanho máximo de 1 milhão de caracteres.");
  return s;
}
/** A empresa vem do host, já autorizada, nunca dos parâmetros da tela. */
function company(context: PluginPerformActionContext): string {
  if (!context.companyId) throw new Error("Abra o plugin dentro de uma empresa.");
  return context.companyId;
}
function person(context: PluginPerformActionContext): string {
  if (context.actor.type === "agent") throw new Error("Só pessoas salvam por esta tela. Agentes editam o arquivo ou o documento diretamente.");
  return company(context);
}
function refOf(value: unknown): Exclude<LabelRef, { kind: "scratch" }> {
  const r = (value ?? {}) as Record<string, unknown>;
  if (r.kind === "file") return { kind: "file", projectId: text(r.projectId, "projectId"), path: text(r.path, "path") };
  if (r.kind === "document") {
    const block = Number(r.block ?? 0);
    if (!Number.isInteger(block) || block < 0) throw new Error("Bloco inválido.");
    return { kind: "document", issueId: text(r.issueId, "issueId"), key: text(r.key, "key"), block };
  }
  throw new Error("Referência de etiqueta inválida.");
}
function slug(title: string): string {
  return title.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 45) || "etiqueta";
}

const plugin = definePlugin({
  async setup(ctx) {
    const folder = async (projectId: string, companyId: string) => {
      const ws = await ctx.projects.getPrimaryWorkspace(projectId, companyId);
      if (!ws?.path) throw new Error("Este projeto não tem uma pasta configurada no Paperclip.");
      return ws.path;
    };
    const documentOf = async (issueId: string, key: string, companyId: string) => {
      const doc = await ctx.issues.documents.get(issueId, key, companyId);
      if (!doc) throw new Error("O documento não existe mais nesta tarefa.");
      return doc;
    };

    ctx.actions.register(ACTIONS.projects, async (_params, context): Promise<ProjectInfo[]> => {
      const companyId = company(context);
      const projects = await ctx.projects.list({ companyId, limit: 200 });
      const out = await Promise.all(projects.filter((p) => !p.archivedAt).map(async (p) => ({
        id: p.id, name: p.name, hasFolder: !!(await ctx.projects.getPrimaryWorkspace(p.id, companyId))?.path,
      })));
      return out.sort((a, b) => a.name.localeCompare(b.name));
    });

    ctx.actions.register(ACTIONS.listProject, async (params, context): Promise<LabelList> => {
      const projectId = text(params.projectId, "projectId");
      const query = typeof params.query === "string" ? params.query.slice(0, 200) : "";
      return listLabels(await folder(projectId, company(context)), projectId, query, params.fresh === true);
    });

    ctx.actions.register(ACTIONS.listIssue, async (params, context): Promise<LabelList> => {
      const companyId = company(context), issueId = text(params.issueId, "issueId");
      const items: LabelItem[] = [];
      for (const summary of await ctx.issues.documents.list(issueId, companyId)) {
        const doc = await ctx.issues.documents.get(issueId, summary.key, companyId);
        if (!doc) continue;
        const container = doc.title ?? doc.key;
        for (const b of extractBlocks(doc.body)) items.push({
          ref: { kind: "document", issueId, key: doc.key, block: b.index }, container,
          title: b.heading ?? container, readOnly: !!doc.lockedAt,
        });
      }
      return { items, total: items.length };
    });

    ctx.actions.register(ACTIONS.load, async (params, context): Promise<LoadedLabel> => {
      const companyId = company(context), ref = refOf(params.ref);
      if (ref.kind === "file") return loadFile(await folder(ref.projectId, companyId), ref.path);
      const doc = await documentOf(ref.issueId, ref.key, companyId);
      const block = extractBlocks(doc.body)[ref.block];
      if (!block) throw new Error("O bloco da etiqueta não existe mais neste documento.");
      return { source: block.source, version: String(doc.latestRevisionNumber), encoding: "utf-8", readOnly: !!doc.lockedAt, readOnlyReason: doc.lockedAt ? "O documento está bloqueado para edição." : null };
    });

    ctx.actions.register(ACTIONS.save, async (params, context): Promise<SaveResult> => {
      const companyId = person(context), ref = refOf(params.ref);
      const source = sourceOf(params.source), version = text(params.version, "version");
      if (ref.kind === "file") return saveFile(await folder(ref.projectId, companyId), ref.path, source, version, params.convert === "utf-8" ? "utf-8" : undefined);
      const doc = await documentOf(ref.issueId, ref.key, companyId);
      if (String(doc.latestRevisionNumber) !== version) return { status: "conflict" };
      const saved = await ctx.issues.documents.upsert({
        issueId: ref.issueId, key: ref.key, companyId, body: replaceBlock(doc.body, ref.block, source),
        title: doc.title ?? undefined, format: doc.format, changeSummary: "Etiqueta editada no plugin Etiquetas ZPL",
      });
      return { status: "saved", version: String(saved.latestRevisionNumber), encoding: "utf-8" };
    });

    ctx.actions.register(ACTIONS.create, async (params, context): Promise<LabelRef> => {
      const companyId = person(context), source = sourceOf(params.source);
      if (params.projectId) {
        const projectId = text(params.projectId, "projectId"), path = text(params.path, "path").trim();
        await createFile(await folder(projectId, companyId), path, source);
        return { kind: "file", projectId, path };
      }
      const issueId = text(params.issueId, "issueId"), title = text(params.title, "title").trim();
      const used = new Set((await ctx.issues.documents.list(issueId, companyId)).map((d) => d.key));
      const base = `etiqueta-${slug(title)}`;
      let key = base;
      for (let n = 2; used.has(key); n++) key = `${base}-${n}`;
      await ctx.issues.documents.upsert({
        issueId, key, companyId, title, format: "markdown",
        body: `# ${title}\n\n\`\`\`zpl\n${source.trim()}\n\`\`\`\n`, changeSummary: "Criado no plugin Etiquetas ZPL",
      });
      return { kind: "document", issueId, key, block: 0 };
    });
  },
});

export default plugin;
runWorker(plugin, import.meta.url);
