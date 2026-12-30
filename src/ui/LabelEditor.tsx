import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePluginAction, usePluginToast } from "@paperclipai/plugin-sdk/ui";
import { decode, toLf } from "../shared/text.js";
import { ACTIONS, refId, type LabelItem, type LoadedLabel, type SaveResult } from "../shared/types.js";
import { areaPlan, declaredSize, fields, homeOf, isTemplate, labelSource, labels, lint, moveField, removeField, visualBlocked } from "../shared/zpl.js";
import { CodeEditor, type EditorHandle } from "./CodeEditor.js";
import { isKnown } from "./commands.js";
import { FieldBar } from "./FieldBar.js";
import { Preview, type Shape } from "./Preview.js";
import { measure, render } from "./renderer.js";
import { SizeBar, dots, useSize } from "./SizeBar.js";
import { download, message, readStore, writeStore } from "./util.js";

interface Draft { source: string; version: string }
const draftKey = (id: string) => `rascunho:${id}`;
export const hasDraft = (id: string) => readStore<Draft>(draftKey(id)) !== null;
const EMPTY: LoadedLabel = { source: "", version: "", encoding: "utf-8", readOnly: false, readOnlyReason: null };

type Mode = "split" | "view" | "code";
interface Drawing { url: string; blob: Blob; width: number; height: number }

export function LabelEditor({ item, sizeKey, onDraft, onSaveAs }: { item: LabelItem; sizeKey: string; onDraft: () => void; onSaveAs: (source: string) => void }) {
  const id = refId(item.ref), scratch = item.ref.kind === "scratch";
  const loadAction = usePluginAction(ACTIONS.load), saveAction = usePluginAction(ACTIONS.save);
  const toast = usePluginToast();
  const [loaded, setLoaded] = useState<LoadedLabel | null>(null);
  const [source, setSource] = useState("");
  const [failure, setFailure] = useState<string | null>(null);
  const [drawing, setDrawing] = useState<Drawing | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [notice, setNotice] = useState<"draft" | "conflict" | null>(null);
  const [saving, setSaving] = useState(false);
  const [mode, setMode] = useState<Mode>("split");
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [focusKey, setFocusKey] = useState(0);
  const [shapes, setShapes] = useState<(Shape | null)[]>([]);
  const [busy, setBusy] = useState(false);
  const [size, setSize] = useSize(sizeKey);
  const editor = useRef<EditorHandle | null>(null);
  const latest = useRef("");
  latest.current = source;

  const fetchLabel = useCallback(async () => (scratch ? EMPTY : ((await loadAction({ ref: item.ref })) as LoadedLabel)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [id]);
  const open = useCallback(async (useDraft: boolean) => {
    setFailure(null);
    try {
      const d = await fetchLabel();
      const draft = useDraft ? readStore<Draft>(draftKey(id)) : null;
      const restore = draft && draft.source !== d.source && !d.readOnly;
      if (!restore) writeStore(draftKey(id), null);
      setLoaded(restore ? { ...d, version: draft.version } : d);
      setSource(restore ? draft.source : d.source);
      setNotice(restore && !scratch ? (draft.version === d.version ? "draft" : "conflict") : null);
      setSelected(null);
      onDraft();
    } catch (e) { setFailure(message(e)); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetchLabel]);
  useEffect(() => { void open(true); }, [open]);

  const dirty = !!loaded && source !== loaded.source;
  useEffect(() => {
    if (!loaded || loaded.readOnly) return;
    const t = setTimeout(() => { writeStore(draftKey(id), dirty ? { source, version: loaded.version } : null); onDraft(); }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source, loaded, dirty, id]);

  const all = useMemo(() => labels(source), [source]);
  const index = Math.min(page, Math.max(0, all.length - 1));
  const label = all[index];
  const own = useMemo(() => (label ? fields(label) : []), [label]);
  const issues = useMemo(() => lint(source, isKnown), [source]);
  const firstError = issues.find((i) => i.severity === "error");

  // Um desenho por vez: enquanto um roda, só o pedido mais novo espera.
  const job = useRef<{ running: boolean; next: (() => Promise<void>) | null; token: number }>({ running: false, next: null, token: 0 });
  useEffect(() => {
    if (!loaded) return;
    const token = ++job.current.token, live = () => token === job.current.token;
    const work = async () => {
      if (!label) { setProblem(source.trim() ? firstError?.message ?? "Nada para desenhar." : null); if (!source.trim()) { setDrawing(null); setShapes([]); } return; }
      const { dpmm } = size, said = declaredSize(label), auto = size.mode === "auto";
      const width = auto ? said.width : dots(size.width, dpmm), height = auto ? said.height : dots(size.height, dpmm);
      try {
        const home = homeOf(label), maxWidth = 220 * dpmm, maxHeight = 300 * dpmm;
        // Palpite pequeno, que alcança o começo de todo campo; o renderizador amplia se o conteúdo encostar na borda.
        const guess = (axis: 0 | 1, base: number, max: number) => Math.min(max, Math.max(base * dpmm, ...own.map((f) => (axis ? f.y : f.x) + home[axis] + 10 * dpmm)));
        const out = await render({ zpl: labelSource(source, all, index), dpmm, width: width ?? guess(0, 112, maxWidth), height: height ?? guess(1, 85, maxHeight), ...(!width && { maxWidth }), ...(!height && { maxHeight }) });
        if (!live()) return;
        const url = URL.createObjectURL(out.blob!);
        // Decodifica antes de trocar, para não piscar.
        await Object.assign(new Image(), { src: url }).decode();
        if (!live()) { URL.revokeObjectURL(url); return; }
        setDrawing({ url, blob: out.blob!, width: out.width, height: out.height });
        setProblem(null);
        const next: (Shape | null)[] = [];
        for (const f of own) {
          const plan = areaPlan(source, all, index, f);
          let box = null;
          if ("area" in plan) box = plan.area;
          else {
            const top = plan.height !== null && plan.height < out.height ? plan.height : null;
            const found = await measure({ zpl: plan.zpl, dpmm, width: out.width, height: top ?? out.height, ...(top && { maxHeight: out.height }) });
            if (!live()) return;
            box = found && { ...found, y: found.y + plan.dy };
          }
          // Campo vazio ou fora da área: um quadradinho na posição dele, para dar para achar.
          next.push({ kind: f.kind, title: f.title, box: box ?? { x: f.x + home[0], y: f.y + home[1], w: 24, h: 24 } });
        }
        setShapes(next);
      } catch (e) { if (live()) setProblem(message(e)); }
    };
    const tracked = async () => { try { await work(); } finally { if (live()) setBusy(false); } };
    setBusy(true);
    const pump = async () => {
      if (job.current.running) return;
      job.current.running = true;
      try { while (job.current.next) { const n = job.current.next; job.current.next = null; await n(); } } finally { job.current.running = false; }
    };
    const t = setTimeout(() => { job.current.next = tracked; void pump(); }, drawing ? 80 : 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source, index, size, loaded]);
  useEffect(() => () => { job.current.token++; }, []);
  useEffect(() => () => { if (drawing) URL.revokeObjectURL(drawing.url); }, [drawing]);

  const doSave = async ({ force = false, convert = false } = {}) => {
    if (scratch) { if (source.trim()) onSaveAs(source); return; }
    if (!loaded || loaded.readOnly || saving || (!dirty && !force && !convert)) return;
    setSaving(true);
    const sent = source;
    try {
      const version = force ? (await fetchLabel()).version : loaded.version;
      const r = (await saveAction({ ref: item.ref, source: sent, version, ...(convert && { convert: "utf-8" }) })) as SaveResult;
      if (r.status === "conflict") { setNotice("conflict"); return; }
      setLoaded({ ...loaded, source: sent, version: r.version, encoding: r.encoding });
      setNotice(null);
      if (latest.current === sent) writeStore(draftKey(id), null);
      onDraft();
      toast({ title: "Etiqueta salva", body: item.container, tone: "success" });
    } catch (e) {
      toast({ title: "Não foi possível salvar", body: message(e), tone: "error" });
    } finally { setSaving(false); }
  };

  const select = (i: number | null) => {
    setSelected(i);
    const f = i === null ? null : own[i];
    if (f) editor.current?.select(f.from, f.to);
  };
  const apply = (change: () => { source: string; select: number | null }) => {
    try {
      const next = change();
      setSource(next.source);
      setSelected(next.select);
    } catch (e) { toast({ title: "Alteração não aplicada", body: message(e), tone: "warn" }); }
  };
  const move = (i: number, dx: number, dy: number) => {
    // Setas seguidas podem chegar antes do novo desenho: parte sempre do código mais recente.
    const l = labels(latest.current)[index], f = l && fields(l)[i];
    if (!f) return;
    const next = moveField(latest.current, f, f.x + dx, f.y + dy);
    latest.current = next;
    apply(() => ({ source: next, select: i }));
    setShapes((s) => s.map((x, n) => (n === i && x ? { ...x, box: { ...x.box, x: x.box.x + dx, y: x.box.y + dy } } : x)));
  };
  const follow = (offset: number) => {
    const list = labels(latest.current);
    const l = list.findIndex((x) => offset >= x.from && offset <= x.to);
    if (l < 0) return;
    setPage(l);
    const f = fields(list[l]).findIndex((x) => offset >= x.from && offset <= x.to);
    setSelected(f < 0 ? null : f);
  };

  if (failure) return <div className="pzp-empty"><p className="pzp-error">{failure}</p><button type="button" className="pzp-btn" onClick={() => void open(true)}>Tentar de novo</button></div>;
  if (!loaded) return <div className="pzp-empty">Abrindo a etiqueta…</div>;
  const blocked = visualBlocked(source);
  const visual = !loaded.readOnly && !blocked && !!label;
  const name = item.title.replace(/\.zpl$/i, "").replace(/[\\/:*?"<>|]+/g, "-").slice(0, 80);
  const garbled = loaded.encoding === "windows-1252" && /\^CI28/i.test(source);

  return (
    <div className="pzp-editor">
      <div className="pzp-toolbar">
        <div className="pzp-name"><strong>{item.title}</strong><span className="pzp-muted" title={item.container}>{item.container}</span></div>
        <div className="pzp-seg" role="group" aria-label="Modo de exibição">
          {([["split", "Dividido"], ["view", "Desenho"], ["code", "Código"]] as const).map(([m, text]) =>
            <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)}>{text}</button>)}
        </div>
        {scratch && <label className="pzp-btn file">Abrir arquivo<input type="file" accept=".zpl,.txt,.prn,.lbl" onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file && (!source.trim() || confirm("Trocar o texto atual pelo conteúdo do arquivo?"))) { setPage(0); setSelected(null); setSource(toLf(decode(new Uint8Array(await file.arrayBuffer())).text)); }
        }} /></label>}
        {scratch && <button type="button" className="pzp-btn" disabled={!source.trim()} onClick={() => download("etiqueta.zpl", new Blob([source], { type: "text/plain" }))}>Baixar .zpl</button>}
        <button type="button" className="pzp-btn" disabled={!drawing || !!problem} onClick={() => download(`${name}${all.length > 1 ? `-${index + 1}` : ""}.png`, drawing!.blob)}>PNG</button>
        {!loaded.readOnly && <>
          <button type="button" className="pzp-btn" disabled={!dirty || saving} onClick={() => { if (scratch && !confirm("Limpar o texto colado?")) return; writeStore(draftKey(id), null); void open(false); }}>{scratch ? "Limpar" : "Descartar"}</button>
          <button type="button" className="pzp-btn primary" disabled={!dirty || saving || notice === "conflict"} onClick={() => void doSave()}>{scratch ? "Salvar como…" : saving ? "Salvando…" : dirty ? "Salvar" : "Salvo"}</button>
        </>}
      </div>
      {loaded.readOnly && <div className="pzp-notice">Somente leitura. {loaded.readOnlyReason}</div>}
      {notice === "draft" && <div className="pzp-notice">Recuperamos uma edição sua que não tinha sido salva.</div>}
      {notice === "conflict" && <div className="pzp-notice warn">
        <span>{item.ref.kind === "file" ? "Este arquivo" : "Este documento"} mudou depois que você abriu. Sua edição continua aqui, ainda não salva.</span>
        <button type="button" className="pzp-btn" onClick={() => { writeStore(draftKey(id), null); void open(false); }}>Usar a versão atual</button>
        <button type="button" className="pzp-btn danger" disabled={saving} onClick={() => void doSave({ force: true })}>Salvar a minha por cima</button>
      </div>}
      {garbled && <div className="pzp-notice warn">
        <span>A etiqueta avisa à impressora que está em UTF-8 (^CI28), mas o arquivo está em Latin-1. Os acentos podem sair errados no papel.</span>
        {!loaded.readOnly && notice !== "conflict" && <button type="button" className="pzp-btn" disabled={saving} onClick={() => void doSave({ convert: true })}>Gravar em UTF-8</button>}
      </div>}
      {mode !== "code" && <SizeBar size={size} onSize={setSize} drawn={drawing} count={all.length} index={index} onIndex={(i) => { setPage(i); setSelected(null); setShapes([]); }} />}
      {visual && mode !== "code" && <FieldBar source={source} label={label} field={selected === null ? null : own[selected] ?? null} index={selected} focusKey={focusKey} onApply={apply} />}
      <div className={`pzp-panes ${mode}`}>
        <div className="pzp-pane code"><CodeEditor value={source} readOnly={loaded.readOnly} issues={issues} onChange={setSource} onCursor={follow} onSave={() => void doSave()} handle={editor} /></div>
        <div className="pzp-pane view">
          <Preview busy={busy} url={drawing?.url ?? null} width={drawing?.width ?? 0} height={drawing?.height ?? 0} shapes={shapes.length === own.length ? shapes : []} selected={selected} movable={visual}
            fitKey={`${id}:${mode}:${index}:${JSON.stringify(size)}`} onSelect={select} onMove={move} onEdit={() => setFocusKey((k) => k + 1)}
            onRemove={() => { const f = selected === null ? null : own[selected]; if (f) apply(() => ({ source: removeField(source, f), select: null })); }} />
          {!source.trim() && <div className="pzp-hint">Cole o ZPL no código ao lado para ver a etiqueta.</div>}
          {problem && <div className="pzp-problem" role="status"><strong>{firstError ? `Linha ${source.slice(0, firstError.from).split("\n").length}` : "Sem desenho"}</strong><p>{firstError?.message ?? problem}</p></div>}
          {!problem && firstError && <div className="pzp-problem" role="status"><strong>Linha {source.slice(0, firstError.from).split("\n").length}</strong><p>{firstError.message}</p></div>}
          {!problem && !firstError && (blocked || (label && isTemplate(label))) && <div className="pzp-problem info" role="status"><p>{blocked ? "Este código troca os caracteres de controle ou a unidade de medida. Edite pelo código." : "Este é um modelo (^DF): a impressora só guarda, não imprime."}</p></div>}
        </div>
      </div>
    </div>
  );
}
