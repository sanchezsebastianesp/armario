// Mazo de cartas: exploración ε y diversidad en el arranque en frío (PLAN §6.4).
import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../../src/engine/config';
import { buildDeck, categoriasCubiertas } from '../../../src/engine/deck';
import { generate } from '../../../src/engine/generate';
import type { ModelState, OutfitMeta, ScoredOutfit } from '../../../src/engine/types';
import { armarioSintetico, ctx } from './helpers';

function carta(i: number, p = 0.5, meta: Partial<OutfitMeta> = {}): ScoredOutfit {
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

describe('mazo', () => {
  it('es determinista para una semilla y cambia con otra', () => {
    const ranked = Array.from({ length: 30 }, (_, i) => carta(i));
    const a = buildDeck(ranked, { count: 10, seed: 5, model: caliente }).map((o) => o.key);
    expect(buildDeck(ranked, { count: 10, seed: 5, model: caliente }).map((o) => o.key)).toEqual(a);
    const distintos = [1, 2, 3, 4, 6, 7].some((s) => buildDeck(ranked, { count: 10, seed: s, model: caliente }).map((o) => o.key).join() !== a.join());
    expect(distintos).toBe(true);
  });

  it('no repite cartas, respeta count y exclude', () => {
    const ranked = Array.from({ length: 30 }, (_, i) => carta(i));
    const mazo = buildDeck(ranked, { count: 12, seed: 1, model: caliente, exclude: new Set(['k000', 'k001']) });
    expect(mazo).toHaveLength(12);
    expect(new Set(mazo.map((o) => o.key)).size).toBe(12);
    expect(mazo.map((o) => o.key)).not.toContain('k000');
    expect(buildDeck(ranked.slice(0, 3), { count: 10, model: caliente })).toHaveLength(3);
    expect(buildDeck([], { count: 10 })).toEqual([]);
    expect(buildDeck(ranked, { count: 0 })).toEqual([]);
  });

  it('la exploración ε ≈ 0,15: unas 1 de cada 7 cartas no es la mejor restante', () => {
    const ranked = Array.from({ length: 30 }, (_, i) => carta(i));
    let exploradas = 0;
    let total = 0;
    for (let seed = 0; seed < 400; seed++) {
      const mazo = buildDeck(ranked, { count: 10, seed, model: caliente });
      const restantes = [...ranked];
      for (const c of mazo) {
        total += 1;
        if (restantes[0].key !== c.key) exploradas += 1;
        restantes.splice(restantes.findIndex((r) => r.key === c.key), 1);
      }
    }
    const frac = exploradas / total;
    expect(frac).toBeGreaterThan(CONFIG.learn.epsilon - 0.04);
    expect(frac).toBeLessThan(CONFIG.learn.epsilon + 0.04);
  });

  it('explora fuera del top-3 y con la carta de menor confianza (p más cerca de 0,5)', () => {
    const ranked = Array.from({ length: 30 }, (_, i) => carta(i, i === 17 ? 0.5 : 0.9));
    let vistas17 = 0;
    for (let seed = 0; seed < 200; seed++) {
      const mazo = buildDeck(ranked, { count: 10, seed, model: caliente });
      const restantes = [...ranked];
      for (const c of mazo) {
        const pos = restantes.findIndex((r) => r.key === c.key);
        // O es la mejor de las que quedan, o viene de fuera de las 3 primeras y es la menos segura.
        const incierta = restantes.slice(3, 30).some((r) => r.key === 'k017');
        expect(pos === 0 || (pos >= 3 && (!incierta || c.key === 'k017'))).toBe(true);
        restantes.splice(pos, 1);
      }
      if (mazo.some((o) => o.key === 'k017')) vistas17 += 1;
    }
    expect(vistas17).toBeGreaterThan(40);
  });

  it('en arranque en frío, cada tanda de 10 lleva neutros, rojo de acento y dos cromáticos armónicos', () => {
    const ranked: ScoredOutfit[] = [];
    for (let i = 0; i < 25; i++) ranked.push(carta(i, 0.5, { chromatic: 1 })); // lo mejor: un cromático cualquiera
    ranked.push(carta(25, 0.5, { chromatic: 0, neutralOnly: true }));
    ranked.push(carta(26, 0.5, { redAccent: true }));
    ranked.push(carta(27, 0.5, { chromatic: 2, harmonicPair: true }));
    for (const seed of [1, 2, 3]) {
      const mazo = buildDeck(ranked, { count: 10, seed, model: { n: 3, w: {} } });
      expect(categoriasCubiertas(mazo).sort()).toEqual(['dosCromaticos', 'neutros', 'rojoAcento']);
    }
    // Con el modelo ya caliente no se fuerza nada.
    expect(categoriasCubiertas(buildDeck(ranked, { count: 10, seed: 1, model: caliente }))).toEqual([]);
  });

  it('si falta una categoría, no inventa y rellena con lo mejor', () => {
    const ranked = Array.from({ length: 12 }, (_, i) => carta(i, 0.5, i === 8 ? { neutralOnly: true, chromatic: 0 } : {}));
    const mazo = buildDeck(ranked, { count: 10, seed: 1, model: null });
    expect(mazo).toHaveLength(10);
    expect(categoriasCubiertas(mazo)).toEqual(['neutros']);
  });

  it('con tandas pequeñas reserva solo las que caben', () => {
    const ranked: ScoredOutfit[] = [carta(0), carta(1, 0.5, { neutralOnly: true }), carta(2, 0.5, { redAccent: true }), carta(3, 0.5, { harmonicPair: true })];
    expect(buildDeck(ranked, { count: 2, model: null })).toHaveLength(2);
  });

  it('con un armario real: el mazo frío cubre las tres categorías cuando existen y reproduce con la semilla', () => {
    const g = armarioSintetico(61);
    const r = generate(g, { mode: 'today' }, ctx());
    const existentes = new Set(categoriasCubiertas(r.outfits));
    const mazo = buildDeck(r.outfits, { count: 10, seed: 3, model: null });
    expect(new Set(categoriasCubiertas(mazo))).toEqual(existentes);
    expect(buildDeck(r.outfits, { count: 10, seed: 3, model: null })).toEqual(mazo);
  });
});
