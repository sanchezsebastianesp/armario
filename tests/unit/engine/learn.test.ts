// Aprendizaje de los swipes (PLAN §6.4).
import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../../src/engine/config';
import { explorar, generate } from '../../../src/engine/generate';
import { featuresOf, isColdStart, logit, makeLearned, newModel, predict, trainFromSwipes, update } from '../../../src/engine/learn';
import { prepararArmario } from '../../../src/engine/prepare';
import { mulberry32 } from '../../../src/engine/rng';
import type { ModelState } from '../../../src/engine/types';
import { armarioSintetico, ctx, prenda } from './helpers';

describe('rasgos', () => {
  it('un outfit lleva sub, color, par, formalidad, volumen y la prenda concreta', () => {
    const closet = prepararArmario([
      prenda({ id: 't', slot: 'top', sub: 'Camiseta', color: 'blanco', volume: 'ajustado' }),
      prenda({ id: 'b', slot: 'bottom', sub: 'Vaquero', color: 'denim', volume: 'holgado', formality: 3 }),
      prenda({ id: 's', slot: 'shoes', sub: 'Zapatilla', color: 'blanco', pattern: 'rayas', patternScale: 1 }),
    ]);
    const f = featuresOf(closet.all);
    for (const esperado of ['sub:camiseta', 'sub:vaquero', 'color:blanco', 'color:denim', 'par:blanco+denim', 'form:2', 'vol:ajustado-holgado', 'slotItem:t', 'slotItem:b', 'pattern:rayas']) {
      expect(f, esperado).toContain(esperado);
    }
    expect(f).not.toContain('hasRed');
    expect(f.filter((x) => x === 'color:blanco')).toHaveLength(2); // con recuento
  });
  it('hasRed aparece con rojo o burdeos', () => {
    for (const rojo of ['rojo', 'burdeos']) {
      const c = prepararArmario([prenda({ id: 't', slot: 'top', color: rojo }), prenda({ id: 'b', slot: 'bottom' })]);
      expect(featuresOf(c.all)).toContain('hasRed');
    }
  });
  it('un vestido usa vol:<volumen>-vestido', () => {
    const c = prepararArmario([prenda({ id: 'v', slot: 'onepiece', volume: 'holgado' }), prenda({ id: 's', slot: 'shoes' })]);
    expect(featuresOf(c.all)).toContain('vol:holgado-vestido');
  });
});

describe('logística online', () => {
  it('un like desde cero sube cada rasgo 0,1·(1 − 0,5) = 0,05', () => {
    const m = update(newModel(), ['a', 'b'], true);
    expect(m.w).toEqual({ a: 0.05, b: 0.05 });
    expect(m.n).toBe(1);
  });
  it('aplica la L2 leve: w += 0,1·(y − p) − 0,01·w', () => {
    const m1 = update(newModel(), ['a'], true);
    const p = 1 / (1 + Math.exp(-0.05));
    const m2 = update(m1, ['a'], true);
    expect(m2.w.a).toBeCloseTo(0.05 + 0.1 * (1 - p) - 0.01 * 0.05, 12);
  });
  it('un dislike baja los pesos', () => {
    const m = update(newModel(), ['a'], false);
    expect(m.w.a).toBeCloseTo(-0.05, 12);
  });
  it('"me lo pongo hoy" pesa 1,5 veces un like normal', () => {
    const normal = update(newModel(), ['a'], true).w.a;
    const hoy = update(newModel(), ['a'], true, CONFIG.learn.todayWeight).w.a;
    expect(hoy / normal).toBeCloseTo(1.5, 12);
  });
  it('un rasgo repetido cuenta dos veces', () => {
    expect(update(newModel(), ['a', 'a'], true).w.a).toBeCloseTo(0.1, 12);
    expect(predict(update(newModel(), ['a'], true), ['a', 'a'])).toBeGreaterThan(predict(update(newModel(), ['a'], true), ['a']));
  });
  it('no muta el modelo anterior', () => {
    const m0 = newModel();
    const m1 = update(m0, ['a'], true);
    expect(m0).toEqual({ w: {}, n: 0 });
    expect(m1).not.toBe(m0);
  });
  it('los pesos están acotados y p nunca desborda', () => {
    let m = newModel();
    for (let i = 0; i < 5000; i++) m = update(m, ['x', 'x', 'x', 'x', 'x', 'x', 'x', 'x'], true, 50);
    expect(Math.max(...Object.values(m.w))).toBeLessThanOrEqual(CONFIG.learn.maxWeight);
    const p = predict(m, ['x', 'x', 'x', 'x', 'x', 'x', 'x', 'x']);
    expect(p).toBeLessThanOrEqual(1);
    expect(Number.isFinite(p)).toBe(true);
  });
  it('un modelo guardado con basura (NaN, texto, claves raras) no rompe nada', () => {
    const sucio = { n: 20, w: { a: Number.NaN, b: Infinity, c: 'hola' as unknown as number, ['__proto__']: 3 } } as ModelState;
    expect(Number.isFinite(logit(sucio, ['a', 'b', 'c', '__proto__']))).toBe(true);
    const m = update(sucio, ['a', '__proto__', 'constructor', 'toString'], true);
    expect(Number.isFinite(m.w.a)).toBe(true);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(Object.getPrototypeOf({})).toBe(Object.prototype);
  });
  it('trainFromSwipes repite los swipes en orden y es determinista', () => {
    const rows = [
      { features: ['a', 'b'], liked: true },
      { features: ['a', 'c'], liked: false },
      { features: ['b', 'c'], liked: true, peso: 1.5 },
    ];
    let m = newModel();
    for (const r of rows) m = update(m, r.features, r.liked, r.peso ?? 1);
    expect(trainFromSwipes(rows)).toEqual(m);
    expect(trainFromSwipes(rows)).toEqual(trainFromSwipes(rows));
    expect(trainFromSwipes(rows.slice(2), trainFromSwipes(rows.slice(0, 2)))).toEqual(m);
  });
});

describe('arranque en frío', () => {
  const closet = prepararArmario([prenda({ id: 't', slot: 'top' }), prenda({ id: 'b', slot: 'bottom' })]);
  it('con menos de 15 swipes el término aprendido vale 0,5 aunque haya pesos', () => {
    const m: ModelState = { n: 14, w: { 'sub:camiseta': 4, 'slotItem:t': 4 } };
    expect(isColdStart(m)).toBe(true);
    expect(makeLearned(m)(closet.all)).toBe(0.5);
    expect(makeLearned(null)(closet.all)).toBe(0.5);
    expect(makeLearned(undefined)(closet.all)).toBe(0.5);
  });
  it('con 15 swipes ya usa el modelo', () => {
    const m: ModelState = { n: 15, w: { 'slotItem:t': 2, 'slotItem:b': 2 } };
    expect(isColdStart(m)).toBe(false);
    expect(makeLearned(m)(closet.all)).toBeGreaterThan(0.9);
  });
});

/** Curva ROC: probabilidad de que una "me gusta" puntúe por encima de una "no me gusta". */
function auc(pares: { p: number; liked: boolean }[]): number {
  const pos = pares.filter((x) => x.liked);
  const neg = pares.filter((x) => !x.liked);
  let suma = 0;
  for (const a of pos) for (const b of neg) suma += a.p > b.p ? 1 : a.p === b.p ? 0.5 : 0;
  return suma / (pos.length * neg.length);
}

describe('el modelo mejora con los swipes', () => {
  for (const seed of [11, 12, 13]) {
    it(`aprende un gusto oculto con pocos swipes (armario ${seed})`, () => {
      const closet = prepararArmario(armarioSintetico(seed));
      const pool = explorar(closet, { mode: 'today' }, ctx(), 200).done.map((d) => d.items);
      expect(pool.length).toBeGreaterThan(40);
      // Gusto oculto: le gusta lo que lleva un color que sale en entre el 25 % y el 75 % de los outfits.
      const cuenta = new Map<string, number>();
      for (const items of pool) for (const c of new Set(items.flatMap((i) => i.colors.map((x) => x.name)))) cuenta.set(c, (cuenta.get(c) ?? 0) + 1);
      const gusto = [...cuenta].filter(([, n]) => n / pool.length >= 0.25 && n / pool.length <= 0.75).sort((a, b) => a[0].localeCompare(b[0]))[0]?.[0];
      expect(gusto, 'hay un color con reparto equilibrado').toBeDefined();
      const gusta = (items: (typeof pool)[number]) => items.some((i) => i.colors.some((c) => c.name === gusto));

      const rng = mulberry32(seed);
      const barajado = [...pool].sort(() => rng() - 0.5);
      const entrenar = barajado.slice(0, 40);
      const prueba = barajado.slice(40);
      const evaluar = (m: ModelState) => auc(prueba.map((items) => ({ p: predict(m, featuresOf(items)), liked: gusta(items) })));

      const antes = evaluar(newModel());
      let m = newModel();
      const curva: number[] = [];
      entrenar.forEach((items, i) => {
        m = update(m, featuresOf(items), gusta(items));
        if ([4, 14, 39].includes(i)) curva.push(evaluar(m));
      });
      expect(antes).toBeCloseTo(0.5, 10);
      expect(curva[2]).toBeGreaterThan(0.8);
      expect(curva[2]).toBeGreaterThan(antes + 0.25);
      expect(curva[2]).toBeGreaterThanOrEqual(curva[0] - 0.02);
    });
  }

  it('con el modelo entrenado, el top del motor lleva más de lo que gusta', () => {
    const garments = armarioSintetico(21);
    const closet = prepararArmario(garments);
    const base = generate(closet, { mode: 'today' }, ctx());
    const pool = explorar(closet, { mode: 'today' }, ctx(), 200).done.map((d) => d.items);
    // Gusto: vestidos y colores cálidos neutros… se elige el rasgo `sub` más repartido para que sea medible.
    const cuenta = new Map<string, number>();
    for (const items of pool) for (const f of new Set(items.flatMap((i) => i.colors.map((x) => `color:${x.name}`)))) cuenta.set(f, (cuenta.get(f) ?? 0) + 1);
    const gusto = [...cuenta].filter(([, n]) => n / pool.length >= 0.2 && n / pool.length <= 0.6).sort((a, b) => a[0].localeCompare(b[0]))[0]?.[0] as string;
    expect(gusto).toBeDefined();
    const gusta = (items: (typeof pool)[number]) => featuresOf(items).includes(gusto);
    let m = newModel();
    for (const items of [...pool].sort((a, b) => (a[0].id < b[0].id ? -1 : 1)).slice(0, 60)) m = update(m, featuresOf(items), gusta(items));
    expect(isColdStart(m)).toBe(false);
    const despues = generate(closet, { mode: 'today' }, ctx({ model: m }));
    const frac = (r: typeof base) => {
      const claves = new Set(r.outfits.slice(0, 10).map((o) => o.key));
      const sel = pool.filter((items) => claves.has(items.map((i) => i.id).sort().join('+')));
      return sel.filter(gusta).length / Math.max(1, sel.length);
    };
    expect(frac(despues)).toBeGreaterThan(frac(base));
  });
});
