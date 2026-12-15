// Restricciones duras (PLAN §6.1): si una regla se rompe, la combinación se descarta.
// Cada regla es una función pura `(items, env) => ¿se rompe?` para poder probarla sola.
import { CONFIG } from './config';
import { ciede2000 } from './color';
import { fitOf, meanFormality, warmthTotal } from './outfit';
import { isMainSlot, type Closet, type PG } from './prepare';
import type { Abrigo, Formalidad, RuleCode, Season, TemperatureThresholds, Weather } from './types';

export type Env = {
  closet: Closet;
  season: Season;
  weather: Weather | null;
  temp: TemperatureThresholds;
  nowDay: number;
  /** Días desde el último uso de cada prenda (por `idx`); Infinity si nunca o no se sabe. */
  ds: readonly number[];
  /** Ids fijados (ancla o huecos ya rellenos): exentos de la regla de uso reciente. */
  pinned: ReadonlySet<string>;
  anchorId: string | null;
  /** Nombres de color que el outfit no puede llevar (texto libre: "nada de rojo"). */
  excluded: ReadonlySet<string>;
  includes: readonly ((pg: PG) => boolean)[];
  formalityBand: Formalidad | null;
  warmthBand: Abrigo | null;
  /** Color preferido por texto libre: suma un poco a la puntuación, no descarta. */
  prefer: ((pg: PG) => boolean) | null;
  /** Probabilidad de gustar (término aprendido). 0,5 en el arranque en frío. */
  learned: (items: readonly PG[]) => number;
};

type Rule = (items: readonly PG[], env: Env) => boolean;

// ---- reglas por prenda ----------------------------------------------------------------------

export function seasonOk(pg: PG, season: Season): boolean {
  return pg.seasons.length === 0 || pg.seasons.includes(season);
}

/** Regla por prenda (temporada, color excluido, uso reciente). null si la prenda vale. */
export function itemRule(pg: PG, env: Env): RuleCode | null {
  if (!seasonOk(pg, env.season)) return 'season';
  if (env.excluded.size > 0 && pg.colors.some((c) => env.excluded.has(c.name))) return 'excludedColor';
  if (isMainSlot(pg.slot) && env.ds[pg.idx] < CONFIG.recentDays && !env.pinned.has(pg.id)) return 'recent';
  return null;
}

// ---- reglas del conjunto ---------------------------------------------------------------------

/** Base: arriba + abajo o vestido/mono, más calzado; nunca dos prendas en el mismo hueco. */
export const baseBroken: Rule = (items) => {
  const fit = fitOf(items);
  if (new Set(items.map((i) => i.slot)).size !== items.length) return true;
  const twoPiece = !!fit.top && !!fit.bottom && !fit.onepiece;
  const onePiece = !!fit.onepiece && !fit.top && !fit.bottom;
  return !(twoPiece || onePiece) || !fit.shoes;
};

export const outerRequiredBroken: Rule = (items, env) => {
  if (!env.weather) return false;
  return env.weather.apparentMax < env.temp.outerRequiredBelow && !fitOf(items).outer;
};

export const outerTooWarmBroken: Rule = (items, env) => {
  if (!env.weather) return false;
  const outer = fitOf(items).outer;
  return !!outer && env.weather.apparentMax >= env.temp.outerLightFrom && outer.warmth > CONFIG.lightOuterMaxWarmth;
};

export const coldBroken: Rule = (items, env) => {
  if (!env.weather || !(env.weather.apparentMin < env.temp.coldBelow)) return false;
  const fit = fitOf(items);
  const upper = fit.onepiece ?? fit.top;
  return (upper?.warmth ?? 0) + (fit.outer?.warmth ?? 0) < CONFIG.coldMinWarmthSum;
};

export const formalityBroken: Rule = (items) => {
  let min = Infinity;
  let max = -Infinity;
  for (const it of items) {
    if (it.slot === 'acc') continue;
    if (it.formality < min) min = it.formality;
    if (it.formality > max) max = it.formality;
  }
  return max - min > CONFIG.maxFormalityGap;
};

export const patternScaleBroken: Rule = (items) =>
  items.filter((i) => i.protagonist).length > CONFIG.maxProtagonistPatterns;

export const patternCountBroken: Rule = (items) => items.filter((i) => i.nonSolid).length > CONFIG.maxPatterned;

/** Como mucho 1 color cromático fuerte (distinto) por outfit. */
export const strongColorsBroken: Rule = (items) => {
  let first: string | null = null;
  for (const it of items) {
    for (const c of it.colors) {
      if (!c.strong) continue;
      if (first === null) first = c.name;
      else if (c.name !== first) return true;
    }
  }
  return false;
};

export const redGreenBroken: Rule = (items) => {
  let red = false;
  let green = false;
  for (const it of items) {
    for (const c of it.colors) {
      if (c.red) red = true;
      if (c.green) green = true;
    }
  }
  return red && green;
};

/** Rojo con un rosa a menos de ΔE00 20 (con los colores reales de las fotos). */
export const redPinkBroken: Rule = (items) => {
  for (const a of items) {
    for (const ca of a.colors) {
      if (!ca.red) continue;
      for (const b of items) {
        for (const cb of b.colors) {
          if (cb.pink && ciede2000(ca.lab, cb.lab) < CONFIG.color.redPinkDeltaE) return true;
        }
      }
    }
  }
  return false;
};

export const anchorBroken: Rule = (items, env) => env.anchorId !== null && !items.some((i) => i.id === env.anchorId);

export const pinnedBroken: Rule = (items, env) => {
  if (env.pinned.size === 0) return false;
  const ids = new Set(items.map((i) => i.id));
  for (const id of env.pinned) if (!ids.has(id)) return true;
  return false;
};

export const includeBroken: Rule = (items, env) => env.includes.some((match) => !items.some(match));

export const formalityBandBroken: Rule = (items, env) => {
  if (!env.formalityBand) return false;
  const mean = meanFormality(items);
  const { casualMax, arregladoMax } = CONFIG.bands;
  if (env.formalityBand === 'casual') return mean > casualMax;
  if (env.formalityBand === 'arreglado') return mean <= casualMax || mean > arregladoMax;
  return mean <= arregladoMax;
};

export const warmthBandBroken: Rule = (items, env) => {
  if (!env.warmthBand) return false;
  const total = warmthTotal(fitOf(items));
  const { frescoMax, entretiempoMax } = CONFIG.bands;
  if (env.warmthBand === 'fresco') return total > frescoMax;
  if (env.warmthBand === 'entretiempo') return total <= frescoMax || total > entretiempoMax;
  return total <= entretiempoMax;
};

/** Reglas que solo pueden empeorar al añadir prendas: sirven para podar el núcleo. */
export const MONOTONIC: readonly (readonly [RuleCode, Rule])[] = [
  ['formality', formalityBroken],
  ['patternScale', patternScaleBroken],
  ['patternCount', patternCountBroken],
  ['strongColors', strongColorsBroken],
  ['redGreen', redGreenBroken],
  ['redPink', redPinkBroken],
];

/** Reglas que dependen de que el outfit esté completo. */
export const COMPLETE_ONLY: readonly (readonly [RuleCode, Rule])[] = [
  ['base', baseBroken],
  ['outerRequired', outerRequiredBroken],
  ['outerTooWarm', outerTooWarmBroken],
  ['cold', coldBroken],
  ['anchor', anchorBroken],
  ['pinned', pinnedBroken],
  ['include', includeBroken],
  ['formalityBand', formalityBandBroken],
  ['warmthBand', warmthBandBroken],
];

/** Primera regla rota por un conjunto parcial (solo las que no dependen de lo que falte). */
export function firstMonotonicBroken(items: readonly PG[], env: Env): RuleCode | null {
  for (const it of items) {
    const r = itemRule(it, env);
    if (r) return r;
  }
  // `outerTooWarm` también puede podarse con un abrigo ya puesto.
  if (outerTooWarmBroken(items, env)) return 'outerTooWarm';
  for (const [code, rule] of MONOTONIC) if (rule(items, env)) return code;
  return null;
}

/** Todas las reglas rotas por un outfit completo (vacío = válido). */
export function violations(items: readonly PG[], env: Env): RuleCode[] {
  const out: RuleCode[] = [];
  const seen = new Set<RuleCode>();
  for (const it of items) {
    const r = itemRule(it, env);
    if (r && !seen.has(r)) {
      seen.add(r);
      out.push(r);
    }
  }
  for (const [code, rule] of [...COMPLETE_ONLY, ...MONOTONIC]) if (rule(items, env)) out.push(code);
  return out;
}

/** Primera regla rota por un outfit completo, o null. */
export function firstViolation(items: readonly PG[], env: Env): RuleCode | null {
  const mono = firstMonotonicBroken(items, env);
  if (mono) return mono;
  for (const [code, rule] of COMPLETE_ONLY) if (rule(items, env)) return code;
  return null;
}
