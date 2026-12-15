// Puntuación blanda (PLAN §6.3): cada término va de 0 a 1 y se pondera con W (config.ts).
import { CONFIG, W } from './config';
import { sonConfundibles } from './daltonismo';
import { ciede2000 } from './color';
import { fitOf, interpolarIdeal, warmthTotal, type Fit } from './outfit';
import type { ColorRef, PG } from './prepare';
import type { Env } from './rules';
import type { OutfitMeta, Term } from './types';

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

// ---- color -----------------------------------------------------------------------------------

export type ColorAnalysis = {
  score: number;
  /** Cromáticos distintos (un ColorRef por nombre). */
  chromatic: ColorRef[];
  names: string[];
  redAccent: boolean;
  /** Armonía de la pareja cuando hay exactamente dos cromáticos (0 si no). */
  harmony: number;
  sameTemperature: boolean;
  trio: readonly string[] | null;
};

/** Reparto de área por color (PLAN §6.3, 60-30-10). Devuelve las cuotas de mayor a menor. */
export function areaShares(items: readonly PG[]): number[] {
  const { areaShare } = CONFIG.color;
  const optional = items.filter((i) => i.slot === 'shoes' || i.slot === 'bag' || i.slot === 'acc').length;
  const weights = items.map((i) => (optional > 0 && (i.slot === 'shoes' || i.slot === 'bag' || i.slot === 'acc') ? areaShare[i.slot] / optional : areaShare[i.slot]));
  const total = weights.reduce((s, w) => s + w, 0) || 1;
  const byName: { name: string; area: number }[] = [];
  items.forEach((it, k) => {
    for (const c of it.colors) {
      const area = (weights[k] / total) * (c.share / it.colors.reduce((s, x) => s + x.share, 0));
      const slot = byName.find((b) => b.name === c.name);
      if (slot) slot.area += area;
      else byName.push({ name: c.name, area });
    }
  });
  return byName.map((b) => b.area).sort((a, b) => b - a);
}

export function fit6030(items: readonly PG[]): number {
  const shares = areaShares(items);
  const target = CONFIG.color.target6030;
  let diff = 0;
  for (let k = 0; k < Math.max(shares.length, target.length); k++) diff += Math.abs((shares[k] ?? 0) - (target[k] ?? 0));
  return clamp01(1 - diff / 2);
}

function sameToneGroup(a: string, b: string): boolean {
  if (a === b) return true;
  return CONFIG.toneGroups.some((g) => g.includes(a) && g.includes(b));
}

export function analyzeColor(items: readonly PG[]): ColorAnalysis {
  const cfg = CONFIG.color;
  const fit = fitOf(items);
  const names: string[] = [];
  const chromatic: ColorRef[] = [];
  for (const it of items) {
    for (const c of it.colors) {
      if (!names.includes(c.name)) names.push(c.name);
      if (!c.neutral && !chromatic.some((x) => x.name === c.name)) chromatic.push(c);
    }
  }

  let base: number;
  let harmony = 0;
  let sameTemperature = false;
  let redAccent = false;
  if (chromatic.length === 0) {
    base = cfg.neutralsOnlyBase;
    const upper = fit.onepiece ?? fit.top;
    const lower = fit.bottom ?? (fit.onepiece ? fit.shoes : undefined);
    if (upper && lower && Math.abs(upper.main.lab[0] - lower.main.lab[0]) > cfg.contrastDeltaL) base += cfg.contrastBonus;
  } else if (chromatic.length === 1) {
    redAccent = cfg.accents.includes(chromatic[0].name);
    base = redAccent ? cfg.oneChromaticAccent : cfg.oneChromatic;
  } else if (chromatic.length === 2) {
    const [a, b] = chromatic;
    harmony = Math.exp(-(((ciede2000(a.lab, b.lab) - cfg.harmonyCenter) / cfg.harmonyWidth) ** 2));
    sameTemperature = a.temperature !== '—' && a.temperature === b.temperature;
    base = harmony + (sameTemperature ? cfg.sameTemperatureBonus : 0);
  } else {
    base = cfg.threeOrMoreChromatic;
  }

  const trio = CONFIG.classicTrios.find((t) => t.every((n) => names.includes(n))) ?? null;
  if (trio) base += cfg.classicTrioBonus;
  let score = clamp01(base);

  // Pares que ella confunde y el resto ve distintos: la app decide por ella, así que resta.
  outer: for (let i = 0; i < chromatic.length; i++) {
    for (let j = i + 1; j < chromatic.length; j++) {
      if (sonConfundibles(chromatic[i].name, chromatic[j].name)) {
        score *= cfg.confusablePenalty;
        break outer;
      }
    }
  }

  score *= cfg.fit6030Floor + (1 - cfg.fit6030Floor) * fit6030(items);
  if (fit.shoes && fit.bag && sameToneGroup(fit.shoes.main.name, fit.bag.main.name)) score += cfg.shoeBagBonus;
  return { score: clamp01(score), chromatic, names, redAccent, harmony, sameTemperature, trio };
}

// ---- resto de términos -----------------------------------------------------------------------

export function formalityTerm(items: readonly PG[]): number {
  let min = Infinity;
  let max = -Infinity;
  for (const it of items) {
    if (it.slot === 'acc') continue;
    if (it.formality < min) min = it.formality;
    if (it.formality > max) max = it.formality;
  }
  if (min === Infinity) return 1;
  return clamp01(1 - (max - min) / CONFIG.maxFormalityGap);
}

export function volumePair(a: PG['volume'], b: PG['volume']): number {
  const s = CONFIG.silhouette;
  if ((a === 'ajustado' && b === 'holgado') || (a === 'holgado' && b === 'ajustado')) return s.opposite;
  if (a === 'regular' || b === 'regular') return s.regularWithAny;
  if (a === 'holgado') return s.bothLoose;
  return s.bothTight;
}

export function silhouetteTerm(fit: Fit): number {
  const s = CONFIG.silhouette;
  if (fit.onepiece) return fit.outer ? volumePair(fit.onepiece.volume, fit.outer.volume) : s.onepieceAlone;
  if (fit.top && fit.bottom) return volumePair(fit.top.volume, fit.bottom.volume);
  return s.onepieceAlone;
}

export function textureTerm(items: readonly PG[]): number {
  const n = new Set(items.map((i) => i.texture)).size;
  const t = CONFIG.texture;
  return n >= 3 ? t.threeOrMore : n === 2 ? t.two : t.one;
}

export function weatherTerm(fit: Fit, env: Env): number {
  const w = env.weather;
  const cfg = CONFIG.weather;
  if (!w) return cfg.unknown;
  const ref = (w.apparentMax + w.apparentMin) / 2;
  const z = (warmthTotal(fit) - interpolarIdeal(ref)) / cfg.sigma;
  let score = Math.exp(-0.5 * z * z);
  if ((w.rainProb ?? 0) >= cfg.rainProbMin && fit.outer?.tags.some((t) => t.toLowerCase() === cfg.rainTag)) {
    score += cfg.rainBonus;
  }
  return clamp01(score);
}

export function noveltyTerm(items: readonly PG[], env: Env): number {
  const { tauDays, rotationBonus } = CONFIG.novelty;
  let nov = 0;
  let rot = 0;
  for (const it of items) {
    const ds = env.ds[it.idx];
    nov += Number.isFinite(ds) ? 1 - Math.exp(-Math.max(0, ds) / tauDays) : 1;
    rot += 1 / (1 + it.wears);
  }
  const n = items.length || 1;
  return clamp01(nov / n + (rotationBonus * rot) / n);
}

// ---- total -----------------------------------------------------------------------------------

export type Scored = { score: number; parts: Record<Term, number>; color: ColorAnalysis };

export function scoreItems(items: readonly PG[], env: Env): Scored {
  const fit = fitOf(items);
  const color = analyzeColor(items);
  const parts: Record<Term, number> = {
    color: color.score,
    formality: formalityTerm(items),
    silhouette: silhouetteTerm(fit),
    texture: textureTerm(items),
    weather: weatherTerm(fit, env),
    novelty: noveltyTerm(items, env),
    learned: env.learned(items),
  };
  let score = 0;
  for (const k of Object.keys(W) as Term[]) score += W[k] * parts[k];
  if (env.prefer && items.some(env.prefer)) score += CONFIG.generate.preferColorBonus;
  return { score: clamp01(score), parts, color };
}

export function metaOf(color: ColorAnalysis): OutfitMeta {
  return {
    chromatic: color.chromatic.length,
    neutralOnly: color.chromatic.length === 0,
    redAccent: color.redAccent,
    harmonicPair: color.chromatic.length === 2 && color.harmony + (color.sameTemperature ? CONFIG.color.sameTemperatureBonus : 0) >= CONFIG.color.harmonicPairMin,
  };
}
