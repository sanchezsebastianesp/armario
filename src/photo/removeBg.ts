// Recorte del fondo en un worker, una foto cada vez. Si tarda más de 20 s o falla, la prenda
// se guarda con la foto original (PLAN §5). La carga de los pesos tiene su propio margen,
// porque la primera vez son ~100 MB y no debe contar como "tardar".
import type { WorkerIn, WorkerOut } from './removeBg.messages';

export const TIEMPO_RECORTE_MS = 20_000;
export const TIEMPO_CARGA_MS = 120_000;

export type Recorte =
  | { cutout: Blob; motivo: null }
  | { cutout: null; motivo: 'tiempo' | 'error' };

let worker: Worker | null = null;
let cola: Promise<unknown> = Promise.resolve();

function publicPath(): string {
  return new URL(`${import.meta.env.BASE_URL}imgly/`, location.href).href;
}

function descartar(): void {
  worker?.terminate();
  worker = null;
}

function ejecutar(photo: Blob, onProgress?: (key: string) => void): Promise<Recorte> {
  return new Promise((resolve) => {
    worker ??= new Worker(new URL('./removeBg.worker.ts', import.meta.url), { type: 'module' });
    const current = worker;
    let inferencia = false;
    let limite = setTimeout(() => terminar({ cutout: null, motivo: 'tiempo' }), TIEMPO_CARGA_MS);

    const terminar = (resultado: Recorte) => {
      clearTimeout(limite);
      if (resultado.cutout === null) descartar();
      resolve(resultado);
    };

    current.onmessage = (event: MessageEvent<WorkerOut>) => {
      const msg = event.data;
      if ('progress' in msg) {
        onProgress?.(msg.progress);
        // El reloj de 20 s arranca cuando empieza la inferencia, no durante la descarga.
        if (!inferencia && msg.progress.startsWith('compute:')) {
          inferencia = true;
          clearTimeout(limite);
          limite = setTimeout(() => terminar({ cutout: null, motivo: 'tiempo' }), TIEMPO_RECORTE_MS);
        }
        return;
      }
      terminar(msg.ok ? { cutout: msg.blob, motivo: null } : { cutout: null, motivo: 'error' });
    };
    current.onerror = () => terminar({ cutout: null, motivo: 'error' });

    const payload: WorkerIn = { photo, publicPath: publicPath() };
    current.postMessage(payload);
  });
}

/** Encola el recorte: nunca hay dos a la vez. */
export function quitarFondo(photo: Blob, onProgress?: (key: string) => void): Promise<Recorte> {
  const tarea = cola.then(() => ejecutar(photo, onProgress));
  cola = tarea.catch(() => undefined);
  return tarea;
}
