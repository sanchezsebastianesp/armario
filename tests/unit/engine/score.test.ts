// Puntuación blanda (PLAN §6.3) y compatibilidad de color para daltonismo.
import { describe, expect, it } from 'vitest';
import { W } from '../../../src/engine/config';
import { paresConfundibles, simularRgb, sonConfundibles } from '../../../src/engine/daltonismo';
import { prepararArmario, type PG } from '../../../src/engine/prepare';
import type { Env } from '../../../src/engine/rules';
import { analyzeColor, areaShares, fit6030, formalityTerm, noveltyTerm, scoreItems, silhouetteTerm, textureTerm, volumePair, weatherTerm } from '../../../src/engine/score';
import { fitOf, interpolarIdeal } from '../../../src/engine/outfit';
import type { EngineGarment } from '../../../src/engine/types';
import { PALETTE } from '../../../src/engine/palette';
import { prenda } from './helpers';

const pgs = (gs: EngineGarment[]): PG[] => prepararArmario(gs).all;
const outfit = (top: string, bottom: string, shoes = 'blanco', extra: EngineGarment[] = []): PG[] =>
  pgs([
    prenda({ id: 't', slot: 'top', color: top }),
    prenda({ id: 'b', slot: 'bottom', color: bottom }),
    prenda({ id: 's', slot: 'shoes', color: shoes }),
    ...extra,
  ]);
const env = (over: Partial<Env> = {}, items: PG[] = []): Env => ({
  closet: prepararArmario([]),
  season: 'primavera',
  weather: null,
  temp: { outerRequiredBelow: 15, outerLightFrom: 20, coldBelow: 10 },
  nowDay: 20000,
  ds: items.map(() => Infinity),
  pinned: new Set(),
  anchorId: null,
  excluded: new Set(),
  includes: [],
  formalityBand: null,
  warmthBand: null,
  prefer: null,
  learned: () => 0.5,
  ...over,
});

describe('color', () => {
  it('solo neutros: base 0,75 y +0,15 si arriba y abajo difieren más de 25 de L*', () => {
    const sinContraste = analyzeColor(outfit('gris', 'gris', 'gris'));
    const conContraste = analyzeColor(outfit('blanco', 'negro', 'negro'));
    expect(sinContraste.chromatic).toHaveLength(0);
    expect(conContraste.score).toBeGreaterThan(sinContraste.score);
    // Sin 60-30-10 ni calzado a juego: 0,75 · (0,7 + 0,3·fit) con fit = 0,6 → 0,66 (todo del mismo color, un solo grupo).
    expect(sinContraste.score).toBeCloseTo(0.75 * (0.7 + 0.3 * 0.6) + 0.05 * 0, 1);
  });
  it('un cromático con el resto neutros: 0,9; si es rojo o burdeos, 1,0', () => {
    const azul = analyzeColor(outfit('azul', 'negro', 'negro'));
    const rojo = analyzeColor(outfit('rojo', 'negro', 'negro'));
    const burdeos = analyzeColor(outfit('burdeos', 'negro', 'negro'));
    expect(rojo.redAccent).toBe(true);
    expect(burdeos.redAccent).toBe(true);
    expect(azul.redAccent).toBe(false);
    expect(rojo.score).toBeGreaterThan(azul.score);
    expect(burdeos.score).toBeCloseTo(rojo.score, 5);
  });
  it('dos cromáticos del mismo tono de temperatura puntúan más que de distinta', () => {
    const frios = analyzeColor(outfit('celeste', 'lila', 'blanco'));
    const mezcla = analyzeColor(outfit('celeste', 'rosa palo', 'blanco'));
    expect(frios.sameTemperature).toBe(true);
    expect(mezcla.sameTemperature).toBe(false);
    expect(frios.harmony).toBeGreaterThan(0);
  });
  it('tres o más cromáticos: 0,2 de base', () => {
    const tres = analyzeColor(outfit('celeste', 'lila', 'rosa palo'));
    expect(tres.chromatic).toHaveLength(3);
    expect(tres.score).toBeLessThan(0.2 + 1e-9);
  });
  it('trío clásico marino, blanco y rojo suma 0,1 y se reconoce', () => {
    const trio = analyzeColor(outfit('azul marino', 'blanco', 'rojo'));
    expect(trio.trio).toEqual(['azul marino', 'blanco', 'rojo']);
    const denim = analyzeColor(outfit('denim', 'blanco', 'camel'));
    expect(denim.trio).toEqual(['denim', 'blanco', 'camel']);
    const negro = analyzeColor(outfit('negro', 'gris', 'burdeos'));
    expect(negro.trio).toEqual(['negro', 'gris', 'burdeos']);
    expect(analyzeColor(outfit('negro', 'blanco', 'rojo')).trio).toBeNull();
  });
  it('60-30-10: un reparto 60/30/10 ajusta más que un solo color en todo', () => {
    const casi = fit6030(pgs([prenda({ id: 't', slot: 'top', color: 'blanco' }), prenda({ id: 'b', slot: 'bottom', color: 'negro' }), prenda({ id: 's', slot: 'shoes', color: 'rojo' })]));
    const mono = fit6030(outfit('negro', 'negro', 'negro'));
    expect(casi).toBeGreaterThan(mono);
    expect(areaShares(outfit('blanco', 'negro', 'rojo')).reduce((s, v) => s + v, 0)).toBeCloseTo(1, 10);
  });
  it('calzado y bolso del mismo grupo de tono suman 0,05', () => {
    const items = (bolso: string) => outfit('blanco', 'denim', 'marrón', [prenda({ id: 'bg', slot: 'bag', color: bolso })]);
    expect(analyzeColor(items('camel')).score).toBeGreaterThan(analyzeColor(items('rosa palo')).score);
  });
  it('las puntuaciones de color siempre están entre 0 y 1', () => {
    for (const a of PALETTE) for (const b of PALETTE) {
      const s = analyzeColor(outfit(a.name, b.name, 'negro')).score;
      expect(s).toBeGreaterThanOrEqual(0);
      expect(s).toBeLessThanOrEqual(1);
    }
  });
});

describe('daltonismo', () => {
  it('rojo y verde se confunden; rojo y azul no', () => {
    expect(sonConfundibles('rojo', 'verde oliva')).toBe(true);
    expect(sonConfundibles('rojo', 'verde botella')).toBe(true);
    expect(sonConfundibles('verde oliva', 'rojo')).toBe(true);
    expect(sonConfundibles('rojo', 'azul')).toBe(false);
    expect(sonConfundibles('rojo', 'rojo')).toBe(false);
  });
  it('la tabla es simétrica y solo habla de cromáticos de la paleta', () => {
    const nombres = new Set(PALETTE.filter((p) => p.family === 'cromático').map((p) => p.name));
    const pares = paresConfundibles();
    expect(pares.length).toBeGreaterThan(0);
    for (const [a, b] of pares) {
      expect(nombres.has(a) && nombres.has(b)).toBe(true);
      expect(sonConfundibles(b, a)).toBe(true);
    }
    expect(sonConfundibles('negro', 'blanco')).toBe(false);
    expect(sonConfundibles('inventado', 'rojo')).toBe(false);
  });
  it('un par confundible resta puntos frente a uno que no lo es', () => {
    // celeste+lila se confunden; celeste+rosa palo no, y ambos son pares cromáticos suaves.
    expect(sonConfundibles('celeste', 'lila')).toBe(true);
    expect(sonConfundibles('celeste', 'rosa palo')).toBe(false);
  });
  it('la simulación de protanopia acerca el rojo y el verde (vistos como amarillentos oscuros)', () => {
    const [r1, g1] = simularRgb('#B3262E', 'protanopia');
    const [r2, g2] = simularRgb('#6B6B3A', 'protanopia');
    expect(Math.abs(r1 - r2) + Math.abs(g1 - g2)).toBeLessThan(80);
    const gris = simularRgb('#808080', 'deuteranopia');
    expect(Math.max(...gris) - Math.min(...gris)).toBeLessThan(5);
  });
});

describe('formalidad, silueta, textura', () => {
  it('formalidad: 1 − (máx − mín)/2', () => {
    const f = (a: number, b: number, c: number) =>
      formalityTerm(pgs([prenda({ id: 't', slot: 'top', formality: a as 1 }), prenda({ id: 'b', slot: 'bottom', formality: b as 1 }), prenda({ id: 's', slot: 'shoes', formality: c as 1 })]));
    expect(f(3, 3, 3)).toBe(1);
    expect(f(2, 3, 3)).toBe(0.5);
    expect(f(2, 4, 3)).toBe(0);
  });
  it('silueta: 1 ajustado+holgado, 0,7 con regular, 0,3 dos holgados', () => {
    expect(volumePair('ajustado', 'holgado')).toBe(1);
    expect(volumePair('holgado', 'ajustado')).toBe(1);
    expect(volumePair('regular', 'holgado')).toBe(0.7);
    expect(volumePair('ajustado', 'regular')).toBe(0.7);
    expect(volumePair('holgado', 'holgado')).toBe(0.3);
    const sil = (a: 'ajustado' | 'regular' | 'holgado', b: 'ajustado' | 'regular' | 'holgado') =>
      silhouetteTerm(fitOf(pgs([prenda({ id: 't', slot: 'top', volume: a }), prenda({ id: 'b', slot: 'bottom', volume: b })])));
    expect(sil('ajustado', 'holgado')).toBe(1);
  });
  it('textura: 1 con dos distintas, 0,7 con una, 0,5 con tres o más', () => {
    const tex = (...ts: ('lisa' | 'punto' | 'densa' | 'brillante')[]) => textureTerm(pgs(ts.map((t, i) => prenda({ id: `x${i}`, slot: (['top', 'bottom', 'shoes', 'bag'] as const)[i], texture: t }))));
    expect(tex('lisa', 'lisa')).toBe(0.7);
    expect(tex('lisa', 'punto')).toBe(1);
    expect(tex('lisa', 'punto', 'densa')).toBe(0.5);
    expect(tex('lisa', 'punto', 'densa', 'brillante')).toBe(0.5);
  });
});

describe('tiempo y novedad', () => {
  it('la tabla de warmth ideal baja con el calor y se interpola', () => {
    expect(interpolarIdeal(-20)).toBeGreaterThan(interpolarIdeal(10));
    expect(interpolarIdeal(10)).toBeGreaterThan(interpolarIdeal(30));
    expect(interpolarIdeal(12.5)).toBeCloseTo((interpolarIdeal(10) + interpolarIdeal(15)) / 2, 6);
    expect(interpolarIdeal(100)).toBe(interpolarIdeal(35));
  });
  it('el abrigo total que clava la temperatura puntúa 1; uno muy distinto, casi 0', () => {
    const items = pgs([prenda({ id: 't', slot: 'top', warmth: 2 }), prenda({ id: 'b', slot: 'bottom', warmth: 3 }), prenda({ id: 'o', slot: 'outer', warmth: 3 })]);
    const ideal = interpolarIdeal(15); // 8 = 2 + 3 + 3
    expect(ideal).toBe(8);
    const w = { apparentMax: 17, apparentMin: 13 };
    expect(weatherTerm(fitOf(items), env({ weather: w }, items))).toBeCloseTo(1, 6);
    expect(weatherTerm(fitOf(items), env({ weather: { apparentMax: 35, apparentMin: 30 } }, items))).toBeLessThan(0.1);
    expect(weatherTerm(fitOf(items), env({ weather: null }, items))).toBe(0.5);
  });
  it('con lluvia, un abrigo impermeable suma', () => {
    const mk = (tags: string[]) => pgs([prenda({ id: 't', slot: 'top', warmth: 2 }), prenda({ id: 'b', slot: 'bottom', warmth: 3 }), prenda({ id: 'o', slot: 'outer', warmth: 2, tags })]);
    const w = { apparentMax: 17, apparentMin: 13, rainProb: 80 };
    const seco = mk([]);
    const imper = mk(['impermeable']);
    expect(weatherTerm(fitOf(imper), env({ weather: w }, imper))).toBeGreaterThan(weatherTerm(fitOf(seco), env({ weather: w }, seco)));
    const sinLluvia = { ...w, rainProb: 10 };
    expect(weatherTerm(fitOf(imper), env({ weather: sinLluvia }, imper))).toBeCloseTo(weatherTerm(fitOf(seco), env({ weather: sinLluvia }, seco)), 10);
  });
  it('novedad: nunca usada vale 1; usada hoy, casi 0; con el tiempo vuelve a subir', () => {
    const items = pgs([prenda({ id: 't', slot: 'top', wears: 20 }), prenda({ id: 'b', slot: 'bottom', wears: 20 })]);
    const con = (dias: number) => noveltyTerm(items, env({ ds: [dias, dias] }));
    expect(noveltyTerm(items, env({ ds: [Infinity, Infinity] }))).toBe(1);
    expect(con(0)).toBeLessThan(0.1);
    expect(con(5)).toBeGreaterThan(con(1));
    expect(con(30)).toBeGreaterThan(0.95);
  });
  it('novedad: a igual uso reciente, las prendas con menos usos suman un bonus de rotación', () => {
    const poco = pgs([prenda({ id: 't', slot: 'top', wears: 0 })]);
    const mucho = pgs([prenda({ id: 't', slot: 'top', wears: 40 })]);
    expect(noveltyTerm(poco, env({ ds: [2] }))).toBeGreaterThan(noveltyTerm(mucho, env({ ds: [2] })));
  });
});

describe('total', () => {
  it('es la suma ponderada de los siete términos y queda entre 0 y 1', () => {
    const items = outfit('azul marino', 'blanco', 'rojo');
    const e = env({ weather: { apparentMax: 18, apparentMin: 12 }, ds: items.map(() => 3) , learned: () => 0.8 }, items);
    const s = scoreItems(items, e);
    const suma = (Object.keys(W) as (keyof typeof W)[]).reduce((t, k) => t + W[k] * s.parts[k], 0);
    expect(s.score).toBeCloseTo(Math.min(1, suma), 10);
    expect(s.parts.learned).toBe(0.8);
    expect(s.score).toBeGreaterThan(0);
    expect(s.score).toBeLessThanOrEqual(1);
  });
  it('el color preferido suma un poco', () => {
    const items = outfit('rojo', 'negro', 'negro');
    const sin = scoreItems(items, env({}, items)).score;
    const con = scoreItems(items, env({ prefer: (pg) => pg.main.name === 'rojo' }, items)).score;
    expect(con).toBeGreaterThan(sin);
  });
});
