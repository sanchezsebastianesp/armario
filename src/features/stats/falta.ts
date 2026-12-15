// Cálculo de «Qué me falta» fuera del hilo principal y memoizado por la huella del armario:
// mientras no cambien las prendas (sus atributos, no sus usos), se reutiliza el resultado.
import type { Falta } from '../../engine/missing';
import type { EngineGarment } from '../../engine/types';
import type { Garment } from '../../db/schema';
import type { FaltaIn, FaltaOut } from './falta.messages';
import { aMotor, huellaFalta } from './resumen';

export type Ejecutor = (garments: EngineGarment[], now: string) => Promise<Falta>;

const MAX_CACHE = 4;

/** Calculadora con caché (las últimas huellas) y sin cálculos duplicados en vuelo. */
export function crearCalculadora(ejecutar: Ejecutor) {
  const cache = new Map<string, Falta>();
  const enVuelo = new Map<string, Promise<Falta>>();

  function guardar(clave: string, falta: Falta) {
    cache.delete(clave);
    cache.set(clave, falta);
    while (cache.size > MAX_CACHE) cache.delete(cache.keys().next().value!);
  }

  return {
    enCache(clave: string): Falta | undefined {
      return cache.get(clave);
    },
    calcular(garments: readonly Garment[], now: string, clave = huellaFalta(garments, now)): Promise<Falta> {
      const hecho = cache.get(clave);
      if (hecho) return Promise.resolve(hecho);
      const pendiente = enVuelo.get(clave);
      if (pendiente) return pendiente;
      const p = ejecutar(garments.map(aMotor), now).then(
        (falta) => {
          enVuelo.delete(clave);
          guardar(clave, falta);
          return falta;
        },
        (error: unknown) => {
          enVuelo.delete(clave);
          throw error;
        },
      );
      enVuelo.set(clave, p);
      return p;
    },
  };
}

let worker: Worker | null = null;
let siguiente = 0;
const esperando = new Map<number, { resolve: (f: Falta) => void; reject: (e: Error) => void }>();

function descartarWorker(error: Error) {
  worker?.terminate();
  worker = null;
  for (const p of esperando.values()) p.reject(error);
  esperando.clear();
}

function enWorker(garments: EngineGarment[], now: string): Promise<Falta> {
  if (typeof Worker === 'undefined') {
    // Sin workers (no pasa en Chrome): se calcula tras ceder el turno al navegador.
    return new Promise((resolve, reject) =>
      setTimeout(() => {
        import('../../engine/missing').then(({ queMeFalta }) => resolve(queMeFalta(garments, now)), reject);
      }, 0),
    );
  }
  return new Promise((resolve, reject) => {
    if (!worker) {
      worker = new Worker(new URL('./falta.worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = (event: MessageEvent<FaltaOut>) => {
        const msg = event.data;
        const p = esperando.get(msg.id);
        if (!p) return;
        esperando.delete(msg.id);
        if (msg.ok) p.resolve(msg.falta);
        else p.reject(new Error(msg.error));
      };
      worker.onerror = () => descartarWorker(new Error('El cálculo se ha interrumpido.'));
    }
    const id = siguiente++;
    esperando.set(id, { resolve, reject });
    const msg: FaltaIn = { id, garments, now };
    worker.postMessage(msg);
  });
}

export const calculadoraFalta = crearCalculadora(enWorker);
