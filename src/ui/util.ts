import { useEffect } from "react";
import { CSS } from "./styles.js";

export const message = (e: unknown): string =>
  e instanceof Error ? e.message : typeof (e as { message?: unknown })?.message === "string" ? (e as { message: string }).message : String(e);

export function useStyles(): void {
  useEffect(() => {
    let el = document.getElementById("paperclip-zpl-styles");
    if (!el) { el = document.createElement("style"); el.id = "paperclip-zpl-styles"; document.head.appendChild(el); }
    el.textContent = CSS;
  }, []);
}

export function download(name: string, data: Blob): void {
  const url = URL.createObjectURL(data);
  Object.assign(document.createElement("a"), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
export function readStore<T>(key: string): T | null {
  try { return JSON.parse(localStorage.getItem(`paperclip-zpl:${key}`) ?? "null") as T | null; } catch { return null; }
}
export function writeStore(key: string, value: unknown): void {
  try { if (value === null) localStorage.removeItem(`paperclip-zpl:${key}`); else localStorage.setItem(`paperclip-zpl:${key}`, JSON.stringify(value)); } catch { /* sem espaço: segue sem guardar */ }
}
