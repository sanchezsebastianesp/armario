// Motivos (PLAN §6.7): siempre ≤ 10 palabras y según la regla que más destaca.
import { describe, expect, it } from 'vitest';
import { contarPalabras, demostrativo } from '../../../src/engine/explain';
import { generate } from '../../../src/engine/generate';
import type { EngineGarment } from '../../../src/engine/types';
import { armarioSintetico, ctx, HOY, isoMenos, prenda, TIEMPO_FRIO } from './helpers';

const razon = (g: EngineGarment[], c = ctx(), req: Parameters<typeof generate>[1] = { mode: 'today' }) => generate(g, req, c).outfits[0];
type P = Partial<Parameters<typeof prenda>[0]>;
const cons = (top: P, bottom: P = {}, shoes: P = {}) => [
  prenda({ id: 't', slot: 'top', color: 'blanco', wears: 3, ...top }),
  prenda({ id: 'b', slot: 'bottom', color: 'denim', warmth: 3, wears: 3, ...bottom }),
  prenda({ id: 's', slot: 'shoes', color: 'blanco', wears: 3, ...shoes }),
];

describe('motivos', () => {
  it('"Neutros con un toque de rojo" cuando hay un rojo y el resto neutros', () => {
    const o = razon(cons({ color: 'rojo' }, { color: 'negro' }, { color: 'negro' }));
    expect(o.reason).toBe('Neutros con un toque de rojo');
    expect(o.reasonKind).toBe('redAccent');
  });
  it('trío clásico: "Marino, blanco y rojo: clásico"', () => {
    const o = razon(cons({ color: 'azul marino' }, { color: 'blanco' }, { color: 'rojo' }));
    expect(o.reason).toBe('Marino, blanco y rojo: clásico');
  });
  it('dos cromáticos de la misma temperatura: "Colores fríos juntos, sin contraste"', () => {
    const o = razon(cons({ color: 'celeste' }, { color: 'lila' }, { color: 'blanco' }));
    expect(o.reason).toBe('Colores fríos juntos, sin contraste');
  });
  it('silueta: "Ajustado arriba, holgado abajo"', () => {
    const o = razon(cons({ volume: 'ajustado' }, { volume: 'holgado', color: 'beige' }, { color: 'beige' }));
    expect(o.reason).toBe('Ajustado arriba, holgado abajo');
  });
  it('frío: "Abrigado para N °C" con la temperatura de referencia', () => {
    const g = [...cons({ warmth: 4 }, { warmth: 3 }), prenda({ id: 'o', slot: 'outer', color: 'negro', warmth: 4, formality: 3, wears: 3 })];
    const o = razon(g, ctx({ weather: { apparentMax: 8, apparentMin: 2 } }));
    expect(o.reason).toBe('Abrigado para 5 °C');
  });
  it('calor: "Fresquito para N °C"', () => {
    const o = razon(cons({ warmth: 2 }, { warmth: 2 }), ctx({ weather: { apparentMax: 33, apparentMin: 25 } }));
    expect(o.reason).toBe('Fresquito para 29 °C');
  });
  it('"Hace días que no te pones esta falda" con el género correcto', () => {
    const g = [
      prenda({ id: 't', slot: 'top', color: 'blanco' }),
      prenda({ id: 'b', slot: 'bottom', sub: 'falda', color: 'denim', warmth: 3, lastWorn: isoMenos(HOY, 20), wears: 5 }),
      prenda({ id: 's', slot: 'shoes', color: 'blanco', wears: 5 }),
    ].map((x) => ({ ...x, wears: 5, lastWorn: x.lastWorn ?? isoMenos(HOY, 5) }));
    expect(razon(g).reason).toBe('Hace días que no te pones esta falda');
  });
  it('prenda sin estrenar', () => {
    const g = [
      prenda({ id: 't', slot: 'top', sub: 'jersey', color: 'blanco', wears: 0 }),
      prenda({ id: 'b', slot: 'bottom', color: 'denim', warmth: 3, wears: 4, lastWorn: isoMenos(HOY, 6) }),
      prenda({ id: 's', slot: 'shoes', color: 'blanco', wears: 4, lastWorn: isoMenos(HOY, 6) }),
    ];
    expect(razon(g).reason).toBe('Todavía no has estrenado este jersey');
  });
  it('el ancla se menciona si no hay nada más destacable', () => {
    const o = razon(cons({ sub: 'camisa' }), ctx(), { mode: 'anchor', anchorId: 't' });
    expect(o.reason.length).toBeGreaterThan(0);
  });
  it('siempre hay motivo y nunca pasa de 10 palabras, ni con tipos larguísimos ni con basura', () => {
    const largo = 'pantalón vaquero de campana ancho de tiro alto con bolsillos laterales y bordados\ndel verano';
    const g = [
      prenda({ id: 't', slot: 'top', sub: largo, color: 'blanco', wears: 0 }),
      prenda({ id: 'b', slot: 'bottom', sub: 'falda   '.repeat(30), color: 'denim', warmth: 3, wears: 9, lastWorn: isoMenos(HOY, 40) }),
      prenda({ id: 's', slot: 'shoes', sub: '', color: 'blanco', wears: 9, lastWorn: isoMenos(HOY, 40) }),
    ];
    const o = razon(g);
    expect(contarPalabras(o.reason)).toBeLessThanOrEqual(10);
    expect(o.reason).not.toMatch(/\n/);
  });
  it('todos los motivos de 200 armarios aleatorios tienen ≤ 10 palabras', () => {
    const tipos = new Set<string>();
    for (let seed = 0; seed < 200; seed++) {
      const g = armarioSintetico(seed, undefined, { conUso: true });
      for (const w of [undefined, TIEMPO_FRIO]) {
        const r = generate(g, { mode: 'today' }, ctx(w ? { weather: w } : {}));
        for (const o of r.outfits) {
          expect(contarPalabras(o.reason), o.reason).toBeLessThanOrEqual(10);
          expect(o.reason.trim()).toBe(o.reason);
          tipos.add(o.reasonKind);
        }
      }
    }
    expect(tipos.size).toBeGreaterThanOrEqual(6); // variedad real, no siempre la misma plantilla
  }, 60_000);
  it('demostrativos', () => {
    expect(demostrativo('falda')).toBe('esta');
    expect(demostrativo('jersey')).toBe('este');
    expect(demostrativo('zapatillas blancas')).toBe('estas');
    expect(demostrativo('vaqueros')).toBe('estos');
    expect(demostrativo('pantalón vaquero')).toBe('este');
    expect(demostrativo('pijama')).toBe('este');
    expect(demostrativo('')).toBe('esta prenda');
  });
});
