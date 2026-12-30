import { useEffect, useRef } from "react";
import { basicSetup } from "codemirror";
import { autocompletion, type CompletionContext } from "@codemirror/autocomplete";
import { EditorView, hoverTooltip, keymap } from "@codemirror/view";
import { Compartment, EditorState, Prec } from "@codemirror/state";
import { indentWithTab, isolateHistory } from "@codemirror/commands";
import { HighlightStyle, StreamLanguage, syntaxHighlighting } from "@codemirror/language";
import { setDiagnostics } from "@codemirror/lint";
import { tags } from "@lezer/highlight";
import { tokenize, type Issue } from "../shared/zpl.js";
import { COMMANDS } from "./commands.js";

const language = StreamLanguage.define<{ data: string }>({
  startState: () => ({ data: "" }),
  token(s, state) {
    const m = s.match(/^(?:\^A|[\^~][A-Za-z0-9@]{2})/) as RegExpMatchArray | null;
    if (m) { state.data = m[0].toUpperCase(); return state.data === "^FX" ? "comment" : "keyword"; }
    if (s.match(/^[^\^~]+/) || s.next()) {
      if (state.data === "^FX") return "comment";
      if (state.data === "^FD" || state.data === "^FV" || state.data === "^SN") return "string";
      return state.data === "^GF" || state.data === "~DG" || state.data === "^FS" ? "operator" : null;
    }
    return null;
  },
});
const complete = (c: CompletionContext) => {
  const w = c.matchBefore(/[\^~][A-Za-z0-9@]{0,2}/);
  return w && { from: w.from, validFor: /^[\^~][A-Za-z0-9@]{0,2}$/, options: Object.entries(COMMANDS).map(([label, [detail, info]]) => ({ label, detail, info, type: "keyword" })) };
};
const help = hoverTooltip((view, pos) => {
  const line = view.state.doc.lineAt(pos);
  if (line.length > 20_000) return null;
  const c = tokenize(line.text).find((t) => pos >= line.from + t.from && pos <= line.from + t.argsFrom);
  const about = c && COMMANDS[line.text[c.from] + c.name];
  if (!c || !about) return null;
  return { pos: line.from + c.from, end: line.from + c.argsFrom, create: () => {
    const dom = document.createElement("div");
    dom.className = "pzp-help";
    const title = document.createElement("strong"), usage = document.createElement("code");
    title.textContent = about[0]; usage.textContent = about[1];
    dom.append(title, usage);
    return { dom };
  } };
});
const colors = HighlightStyle.define([
  { tag: tags.keyword, class: "pzp-t-key" }, { tag: tags.string, class: "pzp-t-str" },
  { tag: tags.comment, class: "pzp-t-com" }, { tag: tags.operator, class: "pzp-t-op" },
]);

export interface EditorHandle { select(from: number, to: number): void }

export function CodeEditor({ value, readOnly, issues, onChange, onCursor, onSave, handle }: {
  value: string; readOnly: boolean; issues: Issue[];
  onChange: (value: string) => void; onCursor: (offset: number) => void; onSave: () => void; handle: React.RefObject<EditorHandle | null>;
}) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const locked = useRef(new Compartment());
  const callbacks = useRef({ onChange, onCursor, onSave });
  callbacks.current = { onChange, onCursor, onSave };

  useEffect(() => {
    const v = new EditorView({
      parent: host.current!,
      state: EditorState.create({
        doc: value,
        extensions: [
          Prec.high(keymap.of([{ key: "Mod-s", preventDefault: true, run: () => (callbacks.current.onSave(), true) }])),
          basicSetup, keymap.of([indentWithTab]), language, syntaxHighlighting(colors), autocompletion({ override: [complete] }), help,
          EditorView.contentAttributes.of({ "aria-label": "Código ZPL" }),
          locked.current.of(EditorState.readOnly.of(readOnly)),
          EditorView.updateListener.of((u) => { 
            if (u.docChanged) callbacks.current.onChange(u.state.doc.toString());
            if ((u.selectionSet || u.docChanged) && u.view.hasFocus) callbacks.current.onCursor(u.state.selection.main.head);
          }),
        ],
      }),
    });
    view.current = v;
    handle.current = {
      select(from, to) {
        v.dispatch({ selection: { anchor: from, head: to }, effects: EditorView.scrollIntoView(from, { y: "center" }) });
      },
    };
    return () => { v.destroy(); view.current = null; handle.current = null; };
    // O valor inicial entra uma vez; mudanças vêm pelo efeito abaixo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const v = view.current;
    if (!v || v.state.doc.toString() === value) return;
    // Troca só o trecho diferente, para o Ctrl+Z desfazer também as edições feitas no desenho.
    const old = v.state.doc.toString();
    let a = 0;
    while (a < old.length && a < value.length && old[a] === value[a]) a++;
    let b = 0;
    while (b < old.length - a && b < value.length - a && old[old.length - 1 - b] === value[value.length - 1 - b]) b++;
    const removed = old.length - b - a, insert = value.slice(a, value.length - b);
    // Letra a letra na barra se junta como digitação; mover, duplicar e remover são um passo cada.
    v.dispatch({ changes: { from: a, to: a + removed, insert }, annotations: removed + insert.length > 1 ? isolateHistory.of("full") : [] });
  }, [value]);

  useEffect(() => {
    view.current?.dispatch({ effects: locked.current.reconfigure(EditorState.readOnly.of(readOnly)) });
  }, [readOnly]);

  useEffect(() => {
    const v = view.current;
    if (!v) return;
    const max = v.state.doc.length;
    v.dispatch(setDiagnostics(v.state, issues.map((i) => ({ ...i, from: Math.min(i.from, max), to: Math.min(i.to, max) }))));
  }, [issues]);

  return <div ref={host} className="pzp-code" />;
}
