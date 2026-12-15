// Mazo de cartas para Hoy (PLAN §6.4): ordena el top-K con exploración y, en el arranque en frío,
// diversidad forzada. Es determinista para una semilla.
//   · Exploración ε = 0,15 (≈ una de cada 7 cartas): en vez de la mejor, una del top-30 (fuera del
//     top-3) en la que el modelo tiene baja confianza (p cerca de 0,5).
//   · Arranque en frío (< 15 swipes): cada tanda de 10 lleva al menos un outfit solo con neutros,
//     uno con rojo de acento y uno con dos cromáticos armónicos (si existen entre los candidatos).
import { CONFIG } from './config';
import { isColdStart } from './learn';
import { mulberry32 } from './rng';
import type { ModelState, OutfitMeta, ScoredOutfit } from './types';

export type DeckOpts = {
  count?: number;
  model?: ModelState | null;
  seed?: number;
  /** Claves que no deben volver a salir (ya enseñadas esta sesión). */
  exclude?: ReadonlySet<string>;
};

export const CATEGORIAS_ARRANQUE = [
  ['neutros', (m: OutfitMeta) => m.neutralOnly],
  ['rojoAcento', (m: OutfitMeta) => m.redAccent],
  ['dosCromaticos', (m: OutfitMeta) => m.harmonicPair],
] as const;

export function categoriasCubiertas(deck: readonly ScoredOutfit[]): string[] {
  return CATEGORIAS_ARRANQUE.filter(([, test]) => deck.some((o) => test(o.meta))).map(([nombre]) => nombre);
}

export function buildDeck(ranked: readonly ScoredOutfit[], opts: DeckOpts = {}): ScoredOutfit[] {
  const exclude = opts.exclude ?? new Set<string>();
  const remaining = ranked.filter((o) => !exclude.has(o.key));
  const count = Math.max(0, Math.min(opts.count ?? CONFIG.deck.batch, remaining.length));
  const rng = mulberry32(opts.seed ?? 0);
  const deck: ScoredOutfit[] = [];
  if (count === 0) return deck;

  // Reservas del arranque en frío: la mejor candidata de cada categoría, repartidas por la tanda.
  const reservas: ScoredOutfit[] = [];
  if (isColdStart(opts.model)) {
    for (const [, test] of CATEGORIAS_ARRANQUE) {
      if (reservas.length >= count) break;
      const mejor = remaining.find((o) => test(o.meta) && !reservas.includes(o));
      if (mejor) reservas.push(mejor);
    }
    for (const r of reservas) remaining.splice(remaining.indexOf(r), 1);
  }
  const posiciones = new Map<number, ScoredOutfit>();
  reservas.forEach((r, k) => {
    let pos = Math.floor(((k + 1) * count) / (reservas.length + 1));
    while (posiciones.has(pos)) pos += 1;
    posiciones.set(Math.min(pos, count - 1), r);
  });

  for (let i = 0; i < count; i++) {
    const reservada = posiciones.get(i);
    if (reservada) {
      deck.push(reservada);
      continue;
    }
    if (remaining.length === 0) break;
    let idx = 0;
    if (remaining.length > 3 && rng() < CONFIG.learn.epsilon) {
      // Exploración: entre las del top-30 fuera del top-3, la de menor confianza.
      const pool = remaining.slice(3, CONFIG.generate.topK);
      const incertidumbre = (o: ScoredOutfit) => Math.abs(o.p - 0.5);
      const min = Math.min(...pool.map(incertidumbre));
      const empatadas = pool.filter((o) => incertidumbre(o) - min < 1e-9);
      idx = remaining.indexOf(empatadas[Math.floor(rng() * empatadas.length)]);
    }
    deck.push(remaining.splice(idx, 1)[0]);
  }
  return deck;
}
