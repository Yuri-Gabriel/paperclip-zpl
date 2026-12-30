import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Kind } from "../shared/zpl.js";
import type { Box } from "./renderer.js";

export interface Shape { box: Box; kind: Kind; title: string }
interface View { x: number; y: number; k: number }
interface Drag { x: number; y: number; startX: number; startY: number; moved: boolean; field: number | null }
const clamp = (k: number) => Math.min(10, Math.max(0.05, k));

export function Preview({ url, busy, width, height, shapes, selected, movable, fitKey, onSelect, onMove, onEdit, onRemove }: {
  url: string | null; busy: boolean; width: number; height: number; shapes: (Shape | null)[]; selected: number | null; movable: boolean; fitKey: string;
  onSelect: (index: number | null) => void; onMove: (index: number, dx: number, dy: number) => void; onEdit: () => void; onRemove: () => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<View>({ x: 0, y: 0, k: 1 });
  const [hover, setHover] = useState<number | null>(null);
  const [offset, setOffset] = useState<{ x: number; y: number } | null>(null);
  const drag = useRef<Drag | null>(null);
  const fitted = useRef("");

  const fit = useCallback(() => {
    const el = root.current;
    if (!el || !width || !el.clientWidth) return;
    const k = clamp(Math.min((el.clientWidth - 32) / width, (el.clientHeight - 32) / height, 2));
    setView({ k, x: (el.clientWidth - width * k) / 2, y: (el.clientHeight - height * k) / 2 });
  }, [width, height]);
  const zoom = useCallback((factor: number, cx?: number, cy?: number) => setView((v) => {
    const el = root.current!;
    const px = cx ?? el.clientWidth / 2, py = cy ?? el.clientHeight / 2;
    const k = clamp(v.k * factor);
    return { k, x: px - ((px - v.x) * k) / v.k, y: py - ((py - v.y) * k) / v.k };
  }), []);

  // Ajusta ao abrir; durante a edição a posição escolhida pela pessoa é mantida.
  useLayoutEffect(() => {
    if (url && fitted.current !== fitKey) { fitted.current = fitKey; fit(); }
  }, [url, fitKey, fit]);
  useEffect(() => {
    const el = root.current!;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      zoom(Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * 0.004), e.clientX - r.left, e.clientY - r.top);
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [zoom]);

  /** O menor campo sob o ponteiro. Caixas só respondem perto da borda, para não cobrir o que está dentro. */
  const at = (e: React.PointerEvent | React.MouseEvent): number | null => {
    const r = root.current!.getBoundingClientRect();
    const px = (e.clientX - r.left - view.x) / view.k, py = (e.clientY - r.top - view.y) / view.k, slack = 4 / view.k;
    let best: number | null = null, area = Infinity;
    shapes.forEach((s, i) => {
      if (!s) return;
      const { x, y, w, h } = s.box;
      if (px < x - slack || px > x + w + slack || py < y - slack || py > y + h + slack) return;
      const edge = Math.max(8 / view.k, 4);
      if (s.kind === "box" && w > edge * 3 && h > edge * 3 && px > x + edge && px < x + w - edge && py > y + edge && py < y + h - edge) return;
      if (w * h < area) { area = w * h; best = i; }
    });
    return best;
  };

  const frame = (i: number | null, className: string) => {
    const s = i === null ? null : shapes[i];
    if (!s) return null;
    const pad = 3 / view.k, moved = className === "sel" ? offset : null;
    return <div className={`pzp-frame ${className}`} style={{ left: s.box.x - pad + (moved?.x ?? 0), top: s.box.y - pad + (moved?.y ?? 0), width: s.box.w + pad * 2, height: s.box.h + pad * 2, borderWidth: 1.5 / view.k }} />;
  };
  const ghost = offset && selected !== null ? shapes[selected] : null;

  return (
    <div className="pzp-preview" ref={root} aria-busy={busy} tabIndex={0} aria-label="Desenho da etiqueta. Setas movem o campo selecionado." style={{ cursor: hover !== null ? (movable ? "move" : "pointer") : undefined }}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        const field = at(e);
        drag.current = { x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY, moved: false, field };
        onSelect(field);
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d) { const h = at(e); if (h !== hover) setHover(h); return; }
        if (!d.moved && Math.hypot(e.clientX - d.startX, e.clientY - d.startY) < 4) return;
        if (!d.moved) { d.moved = true; e.currentTarget.setPointerCapture(e.pointerId); }
        if (d.field !== null && movable) setOffset({ x: Math.round((e.clientX - d.startX) / view.k), y: Math.round((e.clientY - d.startY) / view.k) });
        else { const dx = e.clientX - d.x, dy = e.clientY - d.y; setView((v) => ({ ...v, x: v.x + dx, y: v.y + dy })); }
        d.x = e.clientX; d.y = e.clientY;
      }}
      onPointerUp={() => {
        const d = drag.current;
        drag.current = null;
        if (d?.moved && d.field !== null && offset) onMove(d.field, offset.x, offset.y);
        setOffset(null);
      }}
      onPointerCancel={() => { drag.current = null; setOffset(null); }}
      onPointerLeave={() => setHover(null)}
      onDoubleClick={(e) => { if (at(e) !== null) onEdit(); }}
      onKeyDown={(e) => {
        if (e.key === "Escape") return onSelect(null);
        if (selected === null || !movable) return;
        if (e.key === "Delete") { e.preventDefault(); return onRemove(); }
        const step = e.shiftKey ? 10 : 1;
        const by = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
        if (by) { e.preventDefault(); onMove(selected, by[0], by[1]); }
      }}>
      <div className="pzp-canvas" style={{ width, height, transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})` }}>
        {url && <img src={url} width={width} height={height} alt="Etiqueta desenhada" draggable={false} style={{ imageRendering: view.k > 2 ? "pixelated" : "auto" }} />}
        {ghost && <div className="pzp-ghost" style={{ left: ghost.box.x + offset!.x, top: ghost.box.y + offset!.y, width: ghost.box.w, height: ghost.box.h, backgroundImage: `url(${url})`, backgroundPosition: `-${ghost.box.x}px -${ghost.box.y}px`, backgroundSize: `${width}px ${height}px` }} />}
        {hover !== selected && frame(hover, "hover")}
        {frame(selected, "sel")}
      </div>
      <div className="pzp-busy" aria-hidden="true">Atualizando…</div>
      <div className="pzp-zoom" onPointerDown={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
        <button type="button" className="pzp-btn" onClick={() => zoom(1 / 1.25)} aria-label="Diminuir zoom">−</button>
        <span>{Math.round(view.k * 100)}%</span>
        <button type="button" className="pzp-btn" onClick={() => zoom(1.25)} aria-label="Aumentar zoom">+</button>
        <button type="button" className="pzp-btn" onClick={fit}>Ajustar</button>
      </div>
    </div>
  );
}
