import { useCallback, useState } from "react";
import { readStore, writeStore } from "./util.js";

/** Medidas em mm. No automático valem ^PW e ^LL; sem eles, o tamanho segue o conteúdo. */
export interface Size { mode: "auto" | "fixed"; width: number; height: number; dpmm: number }
export const dots = (mm: number, dpmm: number) => Math.round(mm * dpmm);
const PRESETS = [[100, 150], [100, 80], [100, 50], [80, 60], [60, 40], [50, 30]];
const DPI: [number, string][] = [[6, "152 dpi"], [8, "203 dpi"], [12, "300 dpi"], [24, "600 dpi"]];

export function useSize(key: string): [Size, (s: Size) => void] {
  const [size, set] = useState<Size>(() => ({ mode: "auto", width: 100, height: 80, dpmm: 8, ...readStore<Partial<Size>>(`tamanho:${key}`) }));
  return [size, useCallback((s: Size) => { set(s); writeStore(`tamanho:${key}`, s); }, [key])];
}

function Mm({ label, value, onChange }: { label: string; value: number; onChange: (n: number) => void }) {
  const [text, setText] = useState(String(value));
  return <label className="pzp-num">{label}<input className="pzp-input" type="number" min={5} max={400} value={text} onBlur={() => setText(String(value))}
    onChange={(e) => { setText(e.target.value); const n = Number(e.target.value); if (n >= 5 && n <= 400) onChange(n); }} /></label>;
}

export function SizeBar({ size, onSize, drawn, count, index, onIndex }: {
  size: Size; onSize: (s: Size) => void; drawn: { width: number; height: number } | null; count: number; index: number; onIndex: (i: number) => void;
}) {
  const [custom, setCustom] = useState(size.mode === "fixed" && !PRESETS.some(([w, h]) => w === size.width && h === size.height));
  const value = size.mode === "auto" ? "auto" : custom ? "custom" : `${size.width}x${size.height}`;
  const mm = (n: number) => Math.round(n / size.dpmm);
  return (
    <div className="pzp-visual size">
      <select className="pzp-input" aria-label="Tamanho da etiqueta" value={value} onChange={(e) => {
        const v = e.target.value;
        setCustom(v === "custom");
        if (v === "auto") onSize({ ...size, mode: "auto" });
        else if (v === "custom") onSize({ ...size, mode: "fixed", ...(size.mode === "auto" && drawn && { width: Math.max(5, mm(drawn.width)), height: Math.max(5, mm(drawn.height)) }) });
        else { const [width, height] = v.split("x").map(Number); onSize({ ...size, mode: "fixed", width, height }); }
      }}>
        <option value="auto">Tamanho automático</option>
        {PRESETS.map(([w, h]) => <option key={`${w}x${h}`} value={`${w}x${h}`}>{w} × {h} mm</option>)}
        <option value="custom">Outro tamanho</option>
      </select>
      {value === "custom" && <><Mm label="Largura" value={size.width} onChange={(width) => onSize({ ...size, width })} /><Mm label="Altura" value={size.height} onChange={(height) => onSize({ ...size, height })} /></>}
      <select className="pzp-input" aria-label="Resolução da impressora" value={size.dpmm} onChange={(e) => onSize({ ...size, dpmm: Number(e.target.value) })}>
        {DPI.map(([d, name]) => <option key={d} value={d}>{name}</option>)}
      </select>
      <span className="pzp-muted">{drawn && size.mode === "auto" ? `${mm(drawn.width)} × ${mm(drawn.height)} mm` : ""}</span>
      {count > 1 && <>
        <button type="button" className="pzp-btn" disabled={index === 0} onClick={() => onIndex(index - 1)} aria-label="Etiqueta anterior">‹</button>
        <span>Etiqueta {index + 1} de {count}</span>
        <button type="button" className="pzp-btn" disabled={index === count - 1} onClick={() => onIndex(index + 1)} aria-label="Próxima etiqueta">›</button>
      </>}
    </div>
  );
}
