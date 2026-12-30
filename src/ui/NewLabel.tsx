import { useState } from "react";
import { TEMPLATES } from "./templates.js";
import { message } from "./util.js";

export function NewLabel({ target, folder, source, onCreate, onCancel }: {
  target: "file" | "document"; folder: string; source: string | null; onCreate: (name: string, source: string) => Promise<void>; onCancel: () => void;
}) {
  const [name, setName] = useState(target === "file" ? `${folder}/` : "");
  const [template, setTemplate] = useState(0);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const path = name.trim();
  const valid = !!path && !(target === "file" && path.endsWith("/"));
  return (
    <form className="pzp-new" onSubmit={async (e) => {
      e.preventDefault();
      setBusy(true); setFailure(null);
      try { await onCreate(target === "file" && !/\.zpl$/i.test(path) ? `${path}.zpl` : path, source ?? TEMPLATES[template].source); }
      catch (err) { setFailure(message(err)); setBusy(false); }
    }}>
      <h2>{source === null ? "Nova etiqueta" : "Salvar o texto colado"}</h2>
      <label htmlFor="pzp-new-name">{target === "file" ? "Arquivo no projeto" : "Título do documento"}</label>
      <input id="pzp-new-name" className="pzp-input" autoFocus value={name} onChange={(e) => setName(e.target.value)} />
      <span className="pzp-muted">{target === "file" ? "A extensão .zpl é incluída se faltar." : "Vira um documento desta tarefa."}</span>
      {source === null && <>
        <label htmlFor="pzp-new-tpl">Começar com</label>
        <select id="pzp-new-tpl" className="pzp-input" value={template} onChange={(e) => setTemplate(Number(e.target.value))}>
          {TEMPLATES.map((t, i) => <option key={t.name} value={i}>{t.name}</option>)}
        </select>
      </>}
      {failure && <p className="pzp-error">{failure}</p>}
      <div className="pzp-row end">
        <button type="button" className="pzp-btn" onClick={onCancel}>Cancelar</button>
        <button type="submit" className="pzp-btn primary" disabled={!valid || busy}>{busy ? "Criando…" : "Criar"}</button>
      </div>
    </form>
  );
}
