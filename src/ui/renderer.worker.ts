import { getApi, init } from "zpl-renderer-js/external";
import type { RenderRequest, RenderResult } from "./renderer.js";

const scope = self as unknown as { onmessage: (e: MessageEvent<RenderRequest & { id: number }>) => void; postMessage: (m: unknown) => void; location: Location };
const ready = (async () => {
  const r = await fetch(new URL(`zebrash.wasm${scope.location.search}`, scope.location.href));
  if (!r.ok) throw new Error(`O renderizador não carregou (HTTP ${r.status}).`);
  await init({ wasmBytes: await r.arrayBuffer() });
})();
ready.catch(() => undefined);

async function draw(q: RenderRequest): Promise<RenderResult> {
  const first = await paint(q);
  const grow = { ...(q.maxWidth && first.touches.right && { width: q.maxWidth }), ...(q.maxHeight && first.touches.bottom && { height: q.maxHeight }) };
  return (Object.keys(grow).length ? await paint({ ...q, ...grow }) : first).result;
}

async function paint(q: RenderRequest): Promise<{ result: RenderResult; touches: { right: boolean; bottom: boolean } }> {
  await ready;
  const out = await (await getApi()).zplToBase64MultipleAsync(q.zpl, q.width / q.dpmm, q.height / q.dpmm, q.dpmm, { grayscaleOutput: true, enableInvertedLabels: true });
  // Modelos vêm antes; a etiqueta pedida é sempre a última.
  const png = out.at(-1);
  if (!png) throw new Error("no labels parsed");
  const image = await createImageBitmap(new Blob([Uint8Array.from(atob(png), (c) => c.charCodeAt(0))], { type: "image/png" }));
  const canvas = new OffscreenCanvas(image.width, image.height);
  const g = canvas.getContext("2d", { willReadFrequently: true })!;
  g.drawImage(image, 0, 0);
  const { data } = g.getImageData(0, 0, image.width, image.height);
  let left = image.width, right = -1, top = -1, bottom = -1;
  for (let y = 0, i = 0; y < image.height; y++) for (let x = 0; x < image.width; x++, i += 4) if (data[i] < 200) {
    if (top < 0) top = y;
    bottom = y;
    if (x < left) left = x;
    if (x > right) right = x;
  }
  const box = right < 0 ? null : { x: left, y: top, w: right - left + 1, h: bottom - top + 1 };
  const touches = { right: right >= Math.min(image.width, q.width) - 2, bottom: bottom >= Math.min(image.height, q.height) - 2 };
  if (q.boxOnly) return { touches, result: { box, width: 0, height: 0, blob: null } };
  const margin = q.dpmm * 3;
  const width = Math.max(1, q.maxWidth ? Math.min(image.width, Math.max(q.dpmm * 20, right + 1 + margin)) : Math.min(image.width, q.width));
  const height = Math.max(1, q.maxHeight ? Math.min(image.height, Math.max(q.dpmm * 15, bottom + 1 + margin)) : Math.min(image.height, q.height));
  const cut = new OffscreenCanvas(width, height);
  cut.getContext("2d")!.drawImage(image, 0, 0);
  return { touches, result: { box, width, height, blob: await cut.convertToBlob({ type: "image/png" }) } };
}

scope.onmessage = ({ data }) => {
  draw(data).then((result) => scope.postMessage({ id: data.id, result }), (e) => scope.postMessage({ id: data.id, error: e instanceof Error ? e.message : String(e) }));
};
