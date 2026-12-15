// Utilidades sobre un outfit ya montado: huecos, clave, abrigo total y formalidad media.
import { CONFIG } from './config';
import type { PG } from './prepare';
import { SLOTS, type Slot } from './types';

export type Fit = Partial<Record<Slot, PG>>;

export function fitOf(items: readonly PG[]): Fit {
  const fit: Fit = {};
  for (const it of items) fit[it.slot] = it;
  return fit;
}

/** Ids ordenados y unidos con «+» (PLAN §4). */
export function outfitKey(ids: readonly string[]): string {
  return [...ids].sort().join('+');
}

export function itemsToIds(items: readonly PG[]): Partial<Record<Slot, string>> {
  const out: Partial<Record<Slot, string>> = {};
  for (const s of SLOTS) {
    const it = items.find((i) => i.slot === s);
    if (it) out[s] = it.id;
  }
  return out;
}

/** Warmth de lo que cubre el cuerpo: arriba + abajo + abrigo (un vestido cuenta por los dos). */
export function warmthTotal(fit: Fit): number {
  const w = CONFIG.weather;
  const base = fit.onepiece
    ? w.onepieceFactor * fit.onepiece.warmth + w.onepieceOffset
    : (fit.top?.warmth ?? 0) + (fit.bottom?.warmth ?? 0);
  return base + (fit.outer?.warmth ?? 0);
}

/** Media de formalidad sin el accesorio. */
export function meanFormality(items: readonly PG[]): number {
  let sum = 0;
  let n = 0;
  for (const it of items) {
    if (it.slot === 'acc') continue;
    sum += it.formality;
    n += 1;
  }
  return n === 0 ? 0 : sum / n;
}

export function interpolarIdeal(temp: number): number {
  const table = CONFIG.weather.idealTable;
  if (temp <= table[0][0]) return table[0][1];
  for (let i = 1; i < table.length; i++) {
    const [t1, v1] = table[i];
    if (temp <= t1) {
      const [t0, v0] = table[i - 1];
      return v0 + ((v1 - v0) * (temp - t0)) / (t1 - t0);
    }
  }
  return table[table.length - 1][1];
}
