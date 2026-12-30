import { useEffect, useRef, useState } from "react";
import { NEW_FIELDS, addField, duplicateField, fields, moveField, props, removeField, setDirection, setNumber, setText, type Field, type Label, type NewField, type NumericProp } from "../shared/zpl.js";

/** Aceita digitação livre e só aplica número válido. */
function Num({ label, value, min = 0, onChange }: { label: string; value: number | null | undefined; min?: number; onChange: (n: number) => void }) {
  const [text, setText] = useState(String(value ?? ""));
  const focused = useRef(false);
  useEffect(() => { if (!focused.current || Number(text) !== value) setText(String(value ?? "")); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [value]);
  return <label className="pzp-num">{label}
    <input className="pzp-input" type="number" min={min} max={32000} value={text} onFocus={() => { focused.current = true; }}
      onBlur={() => { focused.current = false; setText(String(value ?? "")); }}
      onChange={(e) => { setText(e.target.value); const n = Number(e.target.value); if (e.target.value !== "" && Number.isInteger(n) && n >= min) onChange(n); }} />
  </label>;
}

export function FieldBar({ source, label, field, index, focusKey, onApply }: {
  source: string; label: Label; field: Field | null; index: number | null; focusKey: number;
  onApply: (change: () => { source: string; select: number | null }) => void;
}) {
  const text = useRef<HTMLInputElement>(null);
  useEffect(() => { if (focusKey) { text.current?.focus(); text.current?.select(); } }, [focusKey]);

  const add = <select className="pzp-input" aria-label="Adicionar campo" value="" onChange={(e) => { const kind = e.target.value as NewField; onApply(() => ({ source: addField(source, label, kind), select: fields(label).length })); }}>
    <option value="" disabled>Adicionar…</option>
    {Object.entries(NEW_FIELDS).map(([k, v]) => <option key={k} value={k}>{v.name}</option>)}
  </select>;
  if (!field) return <div className="pzp-visual">{add}<span className="pzp-muted">Clique em um campo do desenho para editar. Arraste para mover.</span></div>;

  const p = props(field);
  const set = (next: () => string) => onApply(() => ({ source: next(), select: index }));
  const num = (prop: NumericProp) => (n: number) => set(() => setNumber(source, field, prop, n));
  return (
    <div className="pzp-visual" key={index}>
      {add}
      <strong>{field.title}</strong>
      {p.text !== null && <input ref={text} className="pzp-input pzp-text" aria-label="Conteúdo do campo" value={p.text} readOnly={p.textLocked}
        title={p.textLocked ? "Este texto usa códigos hexadecimais que só dá para editar no código." : undefined} onChange={(e) => { const v = e.target.value; set(() => setText(source, field, v)); }} />}
      <Num label="X" value={field.x} onChange={(n) => set(() => moveField(source, field, n, field.y))} />
      <Num label="Y" value={field.y} onChange={(n) => set(() => moveField(source, field, field.x, n))} />
      {p.fontHeight !== undefined && <><Num label="Altura" min={1} value={p.fontHeight} onChange={num("fontHeight")} /><Num label="Largura" min={1} value={p.fontWidth} onChange={num("fontWidth")} /></>}
      {p.barHeight !== undefined && <Num label={p.barHeightLabel!} min={1} value={p.barHeight} onChange={num("barHeight")} />}
      {p.module !== undefined && <Num label="Módulo" min={1} value={p.module} onChange={num("module")} />}
      {p.width !== undefined && <><Num label="Largura" min={1} value={p.width} onChange={num("width")} /><Num label="Altura" min={1} value={p.height} onChange={num("height")} /><Num label="Traço" min={1} value={p.thickness} onChange={num("thickness")} /></>}
      {p.direction !== undefined && <select className="pzp-input" aria-label="Rotação" value={p.direction} onChange={(e) => { const d = e.target.value; set(() => setDirection(source, field, d)); }}>
        <option value="N">0°</option><option value="R">90°</option><option value="I">180°</option><option value="B">270°</option>
      </select>}
      <button type="button" className="pzp-btn" onClick={() => onApply(() => ({ source: duplicateField(source, field), select: index! + 1 }))}>Duplicar</button>
      <button type="button" className="pzp-btn danger" onClick={() => onApply(() => ({ source: removeField(source, field), select: null }))}>Remover</button>
    </div>
  );
}
