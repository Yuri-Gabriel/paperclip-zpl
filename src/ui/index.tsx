import { useCallback, useEffect, useState } from "react";
import { useHostLocation, useHostNavigation, usePluginAction, type PluginDetailTabProps, type PluginPageProps, type PluginSidebarProps } from "@paperclipai/plugin-sdk/ui";
import { ACTIONS, PAGE_ROUTE, type LabelList, type LabelRef, type ProjectInfo } from "../shared/types.js";
import { Browser } from "./Browser.js";
import { message, useStyles } from "./util.js";

const LAST_PROJECT = "paperclip-zpl:projeto";

export function LabelsPage({ context }: PluginPageProps) {
  useStyles();
  const getProjects = usePluginAction(ACTIONS.projects), listProject = usePluginAction(ACTIONS.listProject), create = usePluginAction(ACTIONS.create);
  const nav = useHostNavigation();
  const { search } = useHostLocation();
  const params = new URLSearchParams(search);
  const [projects, setProjects] = useState<ProjectInfo[] | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const companyId = context.companyId;

  useEffect(() => {
    let live = true;
    setProjects(null); setFailure(null);
    getProjects({ companyId }).then((p) => { if (live) setProjects(p as ProjectInfo[]); }, (e) => { if (live) setFailure(message(e)); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companyId]);

  const usable = projects?.filter((p) => p.hasFolder) ?? [];
  const wanted = params.get("projeto") ?? localStorage.getItem(LAST_PROJECT);
  const projectId = (usable.find((p) => p.id === wanted) ?? usable[0])?.id ?? null;
  // O endereço guarda o projeto e a etiqueta abertos: dá para copiar e mandar o link.
  const go = (project: string, label: string | null) => {
    localStorage.setItem(LAST_PROJECT, project);
    const q = new URLSearchParams({ projeto: project });
    if (label) q.set("etiqueta", label);
    nav.navigate(`/${PAGE_ROUTE}?${q}`, { replace: true });
  };
  const list = useCallback(async (query: string, fresh: boolean) => (await listProject({ companyId, projectId, query, fresh })) as LabelList,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [companyId, projectId]);

  if (failure) return <div className="pzp-root"><p className="pzp-error">{failure}</p></div>;
  if (!projects) return <div className="pzp-root"><p className="pzp-muted">Carregando projetos…</p></div>;
  if (!projectId) return <div className="pzp-root"><p className="pzp-muted">Nenhum projeto desta empresa tem uma pasta configurada.</p></div>;
  return (
    <div className="pzp-root page">
      <Browser key={projectId} list={list} projectId={projectId} sizeKey={projectId} selected={params.get("etiqueta")} onSelected={(id) => go(projectId, id)}
        emptyText="Este projeto ainda não tem arquivos .zpl."
        create={async (path, source) => (await create({ companyId, projectId, path, source })) as LabelRef}
        header={<select className="pzp-input" aria-label="Projeto" value={projectId} onChange={(e) => go(e.target.value, null)}>
          {usable.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>} />
    </div>
  );
}

export function IssueLabelsTab({ context }: PluginDetailTabProps) {
  useStyles();
  const listIssue = usePluginAction(ACTIONS.listIssue), create = usePluginAction(ACTIONS.create);
  const [selected, setSelected] = useState<string | null>(null);
  const { companyId, entityId: issueId } = context;
  const list = useCallback(async (query: string) => {
      const all = (await listIssue({ companyId, issueId })) as LabelList;
      const items = all.items.filter((i) => `${i.title} ${i.container}`.toLowerCase().includes(query.toLowerCase()));
      return { items, total: items.length };
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [companyId, issueId]);
  return (
    <div className="pzp-root tab">
      <Browser list={list} sizeKey="tarefas" selected={selected} onSelected={setSelected} emptyText="Os documentos desta tarefa ainda não têm blocos zpl."
        create={async (title, source) => (await create({ companyId, issueId, title, source })) as LabelRef} />
    </div>
  );
}

export function SidebarLink(_props: PluginSidebarProps) {
  useStyles();
  const nav = useHostNavigation();
  return (
    <a {...nav.linkProps(`/${PAGE_ROUTE}`)} className="pzp-link">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="3" y="5" width="18" height="14" rx="2" /><path d="M7 9v6M10 9v6M13 9v6M17 9v6" />
      </svg>
      <span>Etiquetas ZPL</span>
    </a>
  );
}
