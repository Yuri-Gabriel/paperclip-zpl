import { PLUGIN_ID, PLUGIN_VERSION } from "../shared/types.js";

/** Medidas em pontos da impressora. */
export interface Box { x: number; y: number; w: number; h: number }
export interface RenderRequest { zpl: string; width: number; height: number; dpmm: number; /** Onde parar de crescer quando a medida segue o conteúdo; `width`/`height` são o primeiro palpite. */ maxWidth?: number; maxHeight?: number; boxOnly?: boolean }
export interface RenderResult { box: Box | null; width: number; height: number; blob: Blob | null }

class NothingToDraw extends Error { constructor() { super("Nada para desenhar: a etiqueta está vazia ou incompleta."); } }

const TIMEOUT = 20_000;
const waiting = new Map<number, { resolve: (r: RenderResult) => void; reject: (e: Error) => void }>();
let worker: Worker | null = null, seq = 0;
let timer: ReturnType<typeof setTimeout> | undefined;

function stop(reason: string) {
  worker?.terminate();
  worker = null;
  clearTimeout(timer);
  for (const w of waiting.values()) w.reject(new Error(reason));
  waiting.clear();
}
/** O relógio conta a partir da última resposta, não do envio: pedidos na fila não vencem à toa. */
function watch() {
  clearTimeout(timer);
  if (waiting.size) timer = setTimeout(() => stop("O desenho demorou demais e foi interrompido."), TIMEOUT);
}
function start(): Worker {
  // URL absoluta porque este módulo roda a partir de um blob, sem base para caminhos relativos.
  const w = new Worker(`${window.location.origin}/_plugins/${PLUGIN_ID}/ui/renderer.js?v=${PLUGIN_VERSION}`);
  w.onmessage = ({ data }: MessageEvent<{ id: number; result?: RenderResult; error?: string }>) => {
    const job = waiting.get(data.id);
    waiting.delete(data.id);
    watch();
    if (!job) return;
    if (data.result) return job.resolve(data.result);
    if (/no labels parsed/i.test(data.error ?? "")) return job.reject(new NothingToDraw());
    job.reject(new Error(data.error ?? "Falha ao desenhar."));
    // Um erro inesperado pode ter derrubado o WebAssembly: o próximo pedido começa limpo.
    stop("O renderizador foi reiniciado.");
  };
  w.onerror = (e) => stop(e.message || "O renderizador não carregou.");
  return w;
}
export function render(request: RenderRequest): Promise<RenderResult> {
  worker ??= start();
  const id = ++seq, w = worker;
  return new Promise((resolve, reject) => {
    waiting.set(id, { resolve, reject });
    if (waiting.size === 1) watch();
    w.postMessage({ ...request, id });
  });
}

const boxes = new Map<string, Box | null>();
export async function measure(request: RenderRequest): Promise<Box | null> {
  const key = `${request.width}x${request.height}@${request.dpmm}|${request.zpl}`;
  const hit = boxes.get(key);
  if (hit !== undefined) return hit;
  // Campo sem conteúdo (^FD^FS) é comum e não tem área.
  const { box } = await render({ ...request, boxOnly: true }).catch((e) => { if (e instanceof NothingToDraw) return { box: null }; throw e; });
  if (boxes.size > 3000) boxes.clear();
  boxes.set(key, box);
  return box;
}
