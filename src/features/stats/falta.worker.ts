/// <reference lib="webworker" />
// «Qué me falta» prueba cada básico del catálogo en cuatro estaciones: con 50 prendas tarda
// segundos, así que va en una hebra aparte para no congelar la pantalla.
import { queMeFalta } from '../../engine/missing';
import type { FaltaIn, FaltaOut } from './falta.messages';

const post = (msg: FaltaOut) => self.postMessage(msg);

self.onmessage = (event: MessageEvent<FaltaIn>) => {
  const { id, garments, now } = event.data;
  try {
    post({ id, ok: true, falta: queMeFalta(garments, now) });
  } catch (error) {
    post({ id, ok: false, error: error instanceof Error ? error.message : String(error) });
  }
};
