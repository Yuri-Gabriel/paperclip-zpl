// Só variáveis do tema do Paperclip, para acompanhar claro e escuro.
export const CSS = `
.pzp-root { --pzp-pick: #2563eb; color: var(--foreground); font-size: 13px; }
.pzp-root * { box-sizing: border-box; }
.pzp-root.page { height: calc(100dvh - 170px); min-height: 480px; }
.pzp-root.tab { height: 640px; }
.pzp-muted { color: var(--muted-foreground); font-size: 12px; }
.pzp-error { color: var(--destructive); margin: 0; }
.pzp-layout { display: grid; grid-template-columns: 260px minmax(0, 1fr); gap: 12px; height: 100%; }
.pzp-side { display: flex; flex-direction: column; gap: 8px; min-height: 0; }
.pzp-row { display: flex; gap: 6px; } .pzp-row.end { justify-content: flex-end; margin-top: 8px; }
.pzp-input, .pzp-btn { font: inherit; color: var(--foreground); background: var(--background); border: 1px solid var(--input); border-radius: var(--radius); height: 30px; padding: 0 8px; min-width: 0; }
.pzp-input.grow { flex: 1; }
.pzp-btn { cursor: pointer; white-space: nowrap; }
.pzp-btn:hover:not(:disabled) { background: var(--accent); }
.pzp-btn:disabled { opacity: .5; cursor: default; }
.pzp-btn.primary { background: var(--primary); color: var(--primary-foreground); border-color: var(--primary); }
.pzp-btn.danger { color: var(--destructive); }
.pzp-root :is(button, input, select):focus-visible { outline: 2px solid var(--ring); outline-offset: 1px; }
.pzp-list { overflow: auto; flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 8px; }
.pzp-path { font-size: 11px; color: var(--muted-foreground); padding: 2px 8px; overflow-wrap: anywhere; }
.pzp-item { display: flex; flex-direction: column; width: 100%; text-align: left; font: inherit; color: inherit; background: none; border: 0; border-radius: var(--radius); padding: 5px 8px; cursor: pointer; }
.pzp-item:hover { background: var(--accent); } .pzp-item[aria-current="true"] { background: var(--muted); }
.pzp-item .t { overflow-wrap: anywhere; } .pzp-item .m { font-size: 11px; color: var(--muted-foreground); }
.pzp-main { min-width: 0; min-height: 0; border: 1px solid var(--border); border-radius: var(--radius); overflow: hidden; background: var(--card); }
.pzp-empty { height: 100%; display: flex; flex-direction: column; gap: 10px; align-items: center; justify-content: center; color: var(--muted-foreground); padding: 20px; }
.pzp-new { max-width: 460px; margin: 40px auto; padding: 0 20px; display: flex; flex-direction: column; gap: 6px; } .pzp-new h2 { font-size: 16px; font-weight: 600; margin: 0 0 8px; }
.pzp-editor { display: flex; flex-direction: column; height: 100%; }
.pzp-toolbar, .pzp-visual, .pzp-notice { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; padding: 8px 10px; border-bottom: 1px solid var(--border); }
.pzp-name { flex: 1 1 160px; min-width: 0; display: flex; flex-direction: column; } .pzp-name > * { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pzp-seg { display: inline-flex; border: 1px solid var(--input); border-radius: var(--radius); overflow: hidden; }
.pzp-seg button { font: inherit; color: var(--muted-foreground); background: none; border: 0; height: 28px; padding: 0 9px; cursor: pointer; } .pzp-seg button[aria-pressed="true"] { background: var(--muted); color: var(--foreground); }
.pzp-text { flex: 1 1 200px; } .pzp-num { display: inline-flex; align-items: center; gap: 4px; color: var(--muted-foreground); font-size: 12px; } .pzp-num .pzp-input { width: 68px; }
.pzp-preview:focus-visible { outline: 2px solid var(--ring); outline-offset: -2px; }
.pzp-canvas { position: absolute; top: 0; left: 0; transform-origin: 0 0; background: #fff; box-shadow: 0 0 0 1px var(--border), 0 2px 12px rgb(0 0 0 / .18); } .pzp-canvas img { display: block; max-width: none; pointer-events: none; }
.pzp-frame { position: absolute; border: 1.5px solid var(--pzp-pick); pointer-events: none; } .pzp-frame.hover { opacity: .45; }
.pzp-ghost { position: absolute; pointer-events: none; mix-blend-mode: multiply; background-repeat: no-repeat; opacity: .7; }
.pzp-busy { position: absolute; left: 8px; bottom: 8px; font-size: 12px; color: var(--muted-foreground); opacity: 0; transition: opacity .15s; pointer-events: none; } .pzp-preview[aria-busy="true"] .pzp-busy { opacity: 1; transition-delay: .4s; }
.pzp-help { padding: 6px 9px; display: flex; flex-direction: column; gap: 3px; max-width: 340px; } .pzp-help code { font-size: 11.5px; }
.pzp-btn.grow { flex: 1; } .pzp-btn[aria-pressed="true"] { background: var(--muted); } .pzp-btn.file { display: inline-flex; align-items: center; } .pzp-btn.file input { position: absolute; width: 1px; height: 1px; opacity: 0; } .pzp-btn.file:focus-within { outline: 2px solid var(--ring); }
.pzp-hint { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; color: var(--muted-foreground); pointer-events: none; }
.pzp-notice { background: var(--muted); } .pzp-notice.warn > span { flex: 1 1 260px; }
.pzp-panes { flex: 1; min-height: 0; display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 3fr); }
.pzp-panes.view, .pzp-panes.code { grid-template-columns: minmax(0, 1fr); } .pzp-panes.view .pzp-pane.code, .pzp-panes.code .pzp-pane.view { display: none; }
.pzp-pane { min-width: 0; min-height: 0; position: relative; } .pzp-panes.split .pzp-pane.code { border-right: 1px solid var(--border); }
.pzp-code, .pzp-code .cm-editor { height: 100%; } .pzp-code .cm-editor { font-size: 12.5px; background: transparent; color: var(--foreground); } .pzp-code .cm-editor.cm-focused { outline: none; }
.pzp-pane.view { background: var(--muted); }
.pzp-code .cm-scroller { font-family: var(--font-mono, ui-monospace, monospace); }
.pzp-code .cm-content { caret-color: var(--foreground); } .pzp-code .cm-cursor { border-left-color: var(--foreground); }
.pzp-code .cm-gutters { background: transparent; color: var(--muted-foreground); border-right: 1px solid var(--border); }
.pzp-code .cm-activeLine, .pzp-code .cm-activeLineGutter { background: color-mix(in srgb, var(--muted) 45%, transparent); }
.pzp-code .cm-editor .cm-selectionBackground, .pzp-code .cm-editor.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground { background: color-mix(in srgb, var(--ring) 35%, transparent); }
.pzp-code .cm-panels, .pzp-code .cm-tooltip { background: var(--popover); color: var(--popover-foreground); border-color: var(--border); }
.pzp-t-key { color: var(--foreground); font-weight: 600; } .pzp-t-str { color: var(--chart-2, var(--foreground)); } .pzp-t-com { color: var(--muted-foreground); font-style: italic; } .pzp-t-op { color: var(--muted-foreground); }
.pzp-preview { position: absolute; inset: 0; overflow: hidden; cursor: grab; touch-action: none; user-select: none; } .pzp-preview:active { cursor: grabbing; }
.pzp-zoom { position: absolute; right: 8px; bottom: 8px; display: flex; gap: 4px; align-items: center; cursor: default; font-size: 12px; background: var(--card); border: 1px solid var(--border); border-radius: var(--radius); padding: 4px; } .pzp-zoom .pzp-btn { height: 24px; } .pzp-zoom span { min-width: 40px; text-align: center; font-variant-numeric: tabular-nums; }
.pzp-problem { position: absolute; left: 8px; right: 8px; top: 8px; max-height: 45%; overflow: auto; background: var(--card); border: 1px solid var(--destructive); border-radius: var(--radius); padding: 8px 10px; } .pzp-problem strong { color: var(--destructive); } .pzp-problem.info { border-color: var(--border); } .pzp-problem p { margin: 4px 0 0; font-size: 11.5px; white-space: pre-wrap; overflow-wrap: anywhere; }
.pzp-link { display: flex; align-items: center; gap: 8px; width: 100%; padding: 6px 8px; border-radius: var(--radius); color: var(--sidebar-foreground, var(--foreground)); text-decoration: none; font-size: 13px; } .pzp-link:hover { background: var(--sidebar-accent, var(--accent)); }
@media (max-width: 900px) { .pzp-root.page, .pzp-root.tab { height: auto; } .pzp-layout { grid-template-columns: minmax(0, 1fr); } .pzp-list { max-height: 220px; } .pzp-main { height: 80dvh; } .pzp-panes.split { grid-template-columns: minmax(0, 1fr); grid-template-rows: 1fr 1fr; } .pzp-panes.split .pzp-pane.code { border-right: 0; border-bottom: 1px solid var(--border); } }
`;
