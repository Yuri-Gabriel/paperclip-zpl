import { useCallback, useEffect, useRef, useState } from "react";
import { refId, type LabelItem, type LabelList, type LabelRef } from "../shared/types.js";
import { LabelEditor, hasDraft } from "./LabelEditor.js";
import { NewLabel } from "./NewLabel.js";
import { message, writeStore } from "./util.js";

const SCRATCH: LabelItem = { ref: { kind: "scratch" }, title: "Texto colado", container: "Fica só neste navegador até você salvar", readOnly: false };
const groupOf = (i: LabelItem) => (i.ref.kind === "file" ? i.container.split("/").slice(0, -1).join("/") || "raiz" : i.container);
/** O endereço pode apontar para um arquivo que não está entre os listados. */
function fromId(id: string, projectId?: string): LabelItem | null {
  const prefix = `file:${projectId}:`;
  if (!projectId || !id.startsWith(prefix)) return null;
  const path = id.slice(prefix.length);
  return { ref: { kind: "file", projectId, path }, title: path.split("/").at(-1)!, container: path, readOnly: false };
}

/** Lista à esquerda, editor à direita. Serve à página (projeto) e à aba da tarefa. */
export function Browser({ list, create, projectId, sizeKey, selected, onSelected, emptyText, header }: {
  list: (query: string, fresh: boolean) => Promise<LabelList>; create: (name: string, source: string) => Promise<LabelRef>;
  projectId?: string; sizeKey: string; selected: string | null; onSelected: (id: string | null) => void; emptyText: string; header?: React.ReactNode;
}) {
  const target = projectId ? "file" : "document";
  const [data, setData] = useState<LabelList | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [filter, setFilter] = useState("");
  const [creating, setCreating] = useState<{ source: string | null } | null>(null);
  const [, bump] = useState(0);
  const run = useRef(0);
  const query = filter.trim();

  const refresh = useCallback(async (q: string, fresh: boolean) => {
    const n = ++run.current;
    setFailure(null);
    try { const d = await list(q, fresh); if (n === run.current) setData(d); }
    catch (e) { if (n === run.current) setFailure(message(e)); }
  }, [list]);
  const first = useRef(true);
  useEffect(() => {
    const t = setTimeout(() => { first.current = false; void refresh(query, false); }, first.current ? 0 : 250);
    return () => clearTimeout(t);
  }, [refresh, query]);

  const items = data?.items ?? [];
  const groups = [...new Set(items.map(groupOf))];
  const active = selected === "colado" ? SCRATCH : selected ? items.find((i) => refId(i.ref) === selected) ?? fromId(selected, projectId) : null;
  const choose = (id: string) => { setCreating(null); onSelected(id); };

  return (
    <div className="pzp-layout">
      <aside className="pzp-side">
        {header}
        <div className="pzp-row">
          <input className="pzp-input grow" type="search" placeholder="Buscar pelo nome ou pasta" aria-label="Buscar etiquetas" value={filter} onChange={(e) => setFilter(e.target.value)} />
          <button type="button" className="pzp-btn" onClick={() => void refresh(query, true)}>Atualizar</button>
        </div>
        <div className="pzp-row">
          <button type="button" className="pzp-btn primary grow" onClick={() => setCreating({ source: null })}>Nova etiqueta</button>
          <button type="button" className="pzp-btn grow" aria-pressed={selected === "colado"} onClick={() => choose("colado")}>Colar ZPL</button>
        </div>
        <nav className="pzp-list" aria-label="Etiquetas">
          {failure && <p className="pzp-error">{failure}</p>}
          {!data && !failure && <p className="pzp-muted">Procurando etiquetas…</p>}
          {data && !items.length && <p className="pzp-muted">{query ? "Nenhuma etiqueta com essa busca." : emptyText}</p>}
          {data && data.total > items.length && <p className="pzp-muted">Mostrando as {items.length} mais recentes de {data.total.toLocaleString("pt-BR")}. Use a busca para achar as outras.</p>}
          {groups.map((g) => (
            <div key={g} className="pzp-group">
              <div className="pzp-path" title={g}>{g}</div>
              {items.filter((i) => groupOf(i) === g).map((i) => { const id = refId(i.ref); const meta = [i.readOnly && "somente leitura", hasDraft(id) && "não salvo"].filter(Boolean).join(" · "); return (
                <button key={id} type="button" className="pzp-item" aria-current={id === selected} onClick={() => choose(id)}>
                  <span className="t">{i.title}</span>{meta && <span className="m">{meta}</span>}
                </button>); })}
            </div>))}
        </nav>
      </aside>
      <section className="pzp-main">
        {creating ? <NewLabel target={target} folder={data?.suggestedFolder ?? "etiquetas"} source={creating.source} onCancel={() => setCreating(null)}
            onCreate={async (name, source) => {
              const ref = await create(name, source);
              if (creating.source !== null) writeStore("rascunho:colado", null);
              await refresh(query, true);
              choose(refId(ref));
            }} />
          : active ? <LabelEditor key={refId(active.ref)} item={active} sizeKey={sizeKey} onDraft={() => bump((n) => n + 1)} onSaveAs={(source) => setCreating({ source })} />
          : <div className="pzp-empty">{data && selected ? "Esta etiqueta não está mais na lista." : "Escolha uma etiqueta ao lado, crie uma nova ou cole um ZPL."}</div>}
      </section>
    </div>
  );
}
