// Ataques adversariales al aprendizaje de swipes (learn.ts) y al mazo (deck.ts).
import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../../src/engine/config';
import { buildDeck } from '../../../src/engine/deck';
import { featuresOf, makeLearned, newModel, predict, trainFromSwipes, update } from '../../../src/engine/learn';
import { prepararArmario } from '../../../src/engine/prepare';
import { mulberry32 } from '../../../src/engine/rng';
import type { ModelState, OutfitMeta, ScoredOutfit } from '../../../src/engine/types';
import { prenda } from './helpers';

const COLORES = ['blanco', 'negro', 'gris', 'azul marino', 'beige', 'rojo', 'verde oliva', 'mostaza', 'rosa', 'denim'];
const pick = <T,>(r: () => number, xs: readonly T[]): T => xs[Math.floor(r() * xs.length)];

/** Armario de 60 prendas por hueco y generador de outfits (top + bottom + zapato) con colores al azar. */
function mundo(seed: number) {
  const r = mulberry32(seed);
  const cerrar = (slot: 'top' | 'bottom' | 'shoes', n: number) =>
    prepararArmario(Array.from({ length: n }, (_, i) => prenda({ id: `${slot}${i}`, slot, color: pick(r, COLORES) }))).all;
  const T = cerrar('top', 60);
  const B = cerrar('bottom', 60);
  const S = cerrar('shoes', 60);
  const outfit = () => [pick(r, T), pick(r, B), pick(r, S)];
  return { outfit };
}

const tieneRojo = (items: { colors: { name: string }[] }[]) => items.some((it) => it.colors.some((c) => c.name === 'rojo'));

/** AUC por pares (empates = 0,5). */
function auc(puntos: { s: number; y: boolean }[]): number {
  const pos = puntos.filter((p) => p.y);
  const neg = puntos.filter((p) => !p.y);
  let acc = 0;
  for (const p of pos) for (const n of neg) acc += p.s > n.s ? 1 : p.s === n.s ? 0.5 : 0;
  return acc / (pos.length * neg.length);
}

function carta(i: number, meta: Partial<OutfitMeta> = {}, p = 0.5): ScoredOutfit {
  return {
    key: `k${String(i).padStart(3, '0')}`,
    items: {},
    score: 1 - i / 1000,
    parts: { color: 0, formality: 0, silhouette: 0, texture: 0, weather: 0, novelty: 0, learned: p },
    p,
    reason: 'x',
    reasonKind: 'balanced',
    colorNames: [],
    meta: { chromatic: 1, neutralOnly: false, redAccent: false, harmonicPair: false, ...meta },
  };
}

const caliente: ModelState = { n: 40, w: {} };

describe('ADV aprendizaje: logística online', () => {
  it('1000 swipes contradictorios (like/dislike del mismo outfit) no dan NaN ni pesos fuera de ±6', () => {
    const f = featuresOf(mundo(1).outfit());
    let m = newModel();
    for (let i = 0; i < 1000; i++) m = update(m, f, i % 2 === 0, i % 3 === 0 ? 1.5 : 1);
    for (const v of Object.values(m.w)) {
      expect(Number.isFinite(v)).toBe(true);
      expect(Math.abs(v)).toBeLessThanOrEqual(CONFIG.learn.maxWeight);
    }
    expect(Number.isFinite(predict(m, f))).toBe(true);
    expect(m.n).toBe(1000);
  });

  it('1000 likes y 1000 dislikes seguidos mantienen los pesos acotados', () => {
    const r = mundo(2);
    let m = newModel();
    for (let i = 0; i < 1000; i++) m = update(m, featuresOf(r.outfit()), true);
    for (let i = 0; i < 1000; i++) m = update(m, featuresOf(r.outfit()), false);
    for (const v of Object.values(m.w)) expect(Math.abs(v)).toBeLessThanOrEqual(CONFIG.learn.maxWeight);
    const p = predict(m, featuresOf(r.outfit()));
    expect(p).toBeGreaterThanOrEqual(0);
    expect(p).toBeLessThanOrEqual(1);
  });

  it('todo dislike durante 300 swipes no rompe el modelo ni el término aprendido', () => {
    const r = mundo(3);
    let m = newModel();
    for (let i = 0; i < 300; i++) m = update(m, featuresOf(r.outfit()), false);
    const learned = makeLearned(m);
    for (let i = 0; i < 50; i++) {
      const v = learned(r.outfit());
      expect(Number.isFinite(v)).toBe(true);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
  });

  it('ids de prendas inexistentes en los rasgos no lanzan ni producen NaN', () => {
    const f = ['slotItem:fantasma', 'color:inexistente', 'par:x+y', 'form:NaN'];
    const m = update(newModel(), f, true);
    for (const x of f) expect(Number.isFinite(m.w[x])).toBe(true);
  });

  it('un peso NaN (p. ej. peso corrupto) no envenena el modelo con NaN', () => {
    const m = update(newModel(), ['a'], true, NaN);
    expect(Number.isFinite(m.w.a)).toBe(true);
  });

  it('update no muta el modelo anterior (inmutable)', () => {
    const m0 = update(newModel(), ['a', 'b'], true);
    const snap = JSON.stringify(m0);
    update(m0, ['a', 'c'], false, 1.5);
    expect(JSON.stringify(m0)).toBe(snap);
  });

  it('es determinista: el mismo historial da el mismo modelo', () => {
    const r = mundo(4);
    const rows = Array.from({ length: 80 }, (_, i) => ({ features: featuresOf(r.outfit()), liked: i % 3 !== 0, peso: i % 5 === 0 ? 1.5 : 1 }));
    expect(trainFromSwipes(rows)).toEqual(trainFromSwipes(rows));
  });

  it('en arranque en frío el término aprendido vale 0,5 aunque haya pesos', () => {
    const r = mundo(5);
    let m = newModel();
    for (let i = 0; i < 14; i++) m = update(m, featuresOf(r.outfit()), true);
    expect(makeLearned(m)(r.outfit())).toBe(CONFIG.learn.coldStartValue);
  });

  it('tras ~60 swipes el modelo aprende que no le gusta el rojo (AUC > 0,8 frente al azar 0,5)', () => {
    const r = mundo(6);
    const rng = mulberry32(99);
    let m = newModel();
    for (let i = 0; i < 60; i++) {
      const items = r.outfit();
      m = update(m, featuresOf(items), !tieneRojo(items), rng() < 0.2 ? 1.5 : 1);
    }
    const prueba = Array.from({ length: 300 }, () => {
      const items = r.outfit();
      return { s: predict(m, featuresOf(items)), y: !tieneRojo(items) };
    });
    expect(auc(prueba)).toBeGreaterThan(0.8);
  });

  it('featuresOf([]) no contiene NaN ni undefined', () => {
    const f = featuresOf([]);
    expect(f.join('|')).not.toMatch(/NaN|undefined/);
  });
});

describe('ADV mazo: deck.ts', () => {
  it('la exploración ε=0,15 ocurre: ~15 % de mazos no empiezan por la mejor carta', () => {
    const ranked = Array.from({ length: 30 }, (_, i) => carta(i));
    let distintos = 0;
    const N = 2000;
    for (let s = 1; s <= N; s++) {
      if (buildDeck(ranked, { count: 10, seed: s, model: caliente })[0].key !== 'k000') distintos++;
    }
    const tasa = distintos / N;
    expect(tasa).toBeGreaterThan(0.11);
    expect(tasa).toBeLessThan(0.19);
  });

  it('nunca repite outfits ni incluye los excluidos (2000 semillas)', () => {
    const ranked = Array.from({ length: 30 }, (_, i) => carta(i));
    const exclude = new Set(['k000', 'k005', 'k010']);
    for (let s = 1; s <= 2000; s++) {
      const keys = buildDeck(ranked, { count: 10, seed: s, model: caliente, exclude }).map((o) => o.key);
      expect(new Set(keys).size).toBe(keys.length);
      for (const k of keys) expect(exclude.has(k)).toBe(false);
    }
  });

  it('armario casi vacío: no entra en bucle y devuelve como mucho las cartas que hay', () => {
    expect(buildDeck([], { count: 10, seed: 1, model: caliente })).toEqual([]);
    expect(buildDeck([carta(0)], { count: 10, seed: 1 })).toHaveLength(1);
    expect(buildDeck([carta(0), carta(1)], { count: 10, seed: 1 }).length).toBeLessThanOrEqual(2);
    expect(buildDeck([carta(0)], { count: 10, seed: 1, exclude: new Set(['k000']) })).toEqual([]);
  });

  it('lote por defecto nunca supera 10, aunque haya 500 candidatas, también en arranque en frío', () => {
    const ranked = Array.from({ length: 500 }, (_, i) => carta(i, { neutralOnly: i % 7 === 0, redAccent: i % 11 === 0, harmonicPair: i % 13 === 0 }));
    for (let s = 1; s <= 200; s++) {
      expect(buildDeck(ranked, { seed: s }).length).toBeLessThanOrEqual(10);
      expect(buildDeck(ranked, { seed: s, model: newModel() }).length).toBe(10);
    }
  });

  it('en arranque en frío cada tanda incluye neutros, rojo de acento y dos cromáticos si existen', () => {
    const ranked = Array.from({ length: 40 }, (_, i) => carta(i, { neutralOnly: i === 35, redAccent: i === 36, harmonicPair: i === 37 }));
    for (let s = 1; s <= 100; s++) {
      const deck = buildDeck(ranked, { count: 10, seed: s, model: newModel() });
      expect(deck.some((o) => o.meta.neutralOnly)).toBe(true);
      expect(deck.some((o) => o.meta.redAccent)).toBe(true);
      expect(deck.some((o) => o.meta.harmonicPair)).toBe(true);
    }
  });

  it('con claves duplicadas en el ranking no repite outfit en la tanda', () => {
    const ranked = [...Array.from({ length: 20 }, (_, i) => carta(i)), carta(0), carta(1)];
    const keys = buildDeck(ranked, { count: 10, seed: 3, model: caliente }).map((o) => o.key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('con todas las cartas excluidas devuelve mazo vacío sin lanzar', () => {
    const ranked = Array.from({ length: 5 }, (_, i) => carta(i));
    expect(buildDeck(ranked, { count: 10, exclude: new Set(ranked.map((c) => c.key)) })).toEqual([]);
  });
});
