// Aprendizaje de los swipes (PLAN §6.4): regresión logística online sobre rasgos del outfit.
//   p = σ(Σ w)      por cada swipe:  w += peso·0,1·(y − p) − 0,01·w      ("me lo pongo hoy": y = 1, peso 1,5)
// Los rasgos llevan recuento (un color repetido en dos prendas cuenta dos veces). Hasta 15 swipes el
// término aprendido vale 0,5 y el motor fuerza diversidad (deck.ts), pero los pesos ya se van
// acumulando. Todo es determinista: el mismo historial de swipes da siempre el mismo modelo.
import { CONFIG } from './config';
import { fitOf, meanFormality } from './outfit';
import type { PG } from './prepare';
import type { ModelState } from './types';

export function newModel(): ModelState {
  return { w: {}, n: 0 };
}

/** Rasgos de una prenda que no dependen del resto del outfit. */
const itemCache = new WeakMap<PG, string[]>();
export function itemFeatures(pg: PG): string[] {
  let f = itemCache.get(pg);
  if (!f) {
    f = [`slotItem:${pg.id}`];
    if (pg.subNorm) f.push(`sub:${pg.subNorm}`);
    for (const c of pg.colors) f.push(`color:${c.name}`);
    if (pg.nonSolid) f.push(`pattern:${pg.pattern}`);
    itemCache.set(pg, f);
  }
  return f;
}

/** Rasgos que nacen de la combinación: pares de color, formalidad, volumen y rojo. */
export function outfitFeatures(items: readonly PG[]): string[] {
  const out: string[] = [];
  const names: string[] = [];
  let hasRed = false;
  for (const it of items) {
    if (!names.includes(it.main.name)) names.push(it.main.name);
    if (it.colors.some((c) => c.red)) hasRed = true;
  }
  names.sort();
  for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) out.push(`par:${names[i]}+${names[j]}`);
  out.push(`form:${Math.round(meanFormality(items))}`);
  const fit = fitOf(items);
  const upper = fit.onepiece ?? fit.top;
  if (upper) out.push(`vol:${upper.volume}-${fit.onepiece ? 'vestido' : (fit.bottom?.volume ?? 'ninguno')}`);
  if (hasRed) out.push('hasRed');
  return out;
}

export function featuresOf(items: readonly PG[]): string[] {
  const out: string[] = [];
  for (const it of items) out.push(...itemFeatures(it));
  out.push(...outfitFeatures(items));
  return out;
}

const sigmoid = (z: number) => 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, z))));
const safe = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) ? n : 0);

export function logit(model: ModelState, features: readonly string[]): number {
  let z = 0;
  for (const f of features) z += safe(Object.hasOwn(model.w, f) ? model.w[f] : 0);
  return z;
}

export function predict(model: ModelState, features: readonly string[]): number {
  return sigmoid(logit(model, features));
}

/** Un swipe. `peso` vale 1 y 1,5 para "me lo pongo hoy". Devuelve un modelo nuevo. */
export function update(model: ModelState, features: readonly string[], liked: boolean, peso = 1): ModelState {
  const { learningRate, l2, maxWeight } = CONFIG.learn;
  const y = liked ? 1 : 0;
  const err = y - predict(model, features);
  const counts = new Map<string, number>();
  for (const f of features) counts.set(f, (counts.get(f) ?? 0) + 1);
  const w: Record<string, number> = { ...model.w };
  for (const [f, count] of counts) {
    const cur = safe(Object.hasOwn(w, f) ? w[f] : 0);
    const next = cur + safe(peso) * learningRate * err * count - l2 * cur;
    w[f] = Math.max(-maxWeight, Math.min(maxWeight, next));
  }
  return { w, n: model.n + 1 };
}

export type SwipeRow = { features: readonly string[]; liked: boolean; /** 1,5 si fue "me lo pongo hoy". */ peso?: number };

/** Reconstruye el modelo repitiendo los swipes en orden. */
export function trainFromSwipes(rows: readonly SwipeRow[], from: ModelState = newModel()): ModelState {
  let m = from;
  for (const r of rows) m = update(m, r.features, r.liked, r.peso ?? 1);
  return m;
}

export function isColdStart(model: ModelState | null | undefined): boolean {
  return !model || model.n < CONFIG.learn.coldStartSwipes;
}

/** Término aprendido para el motor: 0,5 en arranque en frío; después, la probabilidad del modelo. */
export function makeLearned(model: ModelState | null | undefined): (items: readonly PG[]) => number {
  if (!model || isColdStart(model)) return () => CONFIG.learn.coldStartValue;
  const itemLogit = new WeakMap<PG, number>();
  return (items) => {
    let z = 0;
    for (const it of items) {
      let l = itemLogit.get(it);
      if (l === undefined) {
        l = logit(model, itemFeatures(it));
        itemLogit.set(it, l);
      }
      z += l;
    }
    z += logit(model, outfitFeatures(items));
    return sigmoid(z);
  };
}
