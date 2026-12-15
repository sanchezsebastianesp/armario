// Pruebas que matan mutantes concretos del motor (mutation testing manual): cada una fija un
// comportamiento que antes no estaba protegido (cota de pesos, semilla del mazo, armonía, etc.).
import { describe, expect, it } from 'vitest';
import { ciede2000 } from '../../../src/engine/color';
import { CONFIG } from '../../../src/engine/config';
import { buildDeck } from '../../../src/engine/deck';
import { generate, validateOutfit } from '../../../src/engine/generate';
import { makeLearned, newModel, outfitFeatures, update } from '../../../src/engine/learn';
import { paresConfundibles } from '../../../src/engine/daltonismo';
import { prepararPrenda } from '../../../src/engine/prepare';
import { analyzeColor, formalityTerm } from '../../../src/engine/score';
import type { EngineGarment, OutfitMeta, ScoredOutfit } from '../../../src/engine/types';
import { armarioSintetico, colorDe, ctx, HOY, prenda } from './helpers';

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
  } as unknown as ScoredOutfit;
}

const pg = (g: EngineGarment, idx = 0) => prepararPrenda(g, idx);

describe('mutantes: base del outfit', () => {
  it('vestido + pantalón sin top no es un outfit válido', () => {
    const gs = [prenda({ id: 'v', slot: 'onepiece', warmth: 2 }), prenda({ id: 'p', slot: 'bottom' }), prenda({ id: 's', slot: 'shoes' })];
    expect(validateOutfit(gs, gs.map((g) => g.id), ctx()).violations).toContain('base');
  });
});

describe('mutantes: aprendizaje', () => {
  it('el peso aprendido se recorta a ±maxWeight aunque un rasgo repetido empuje mucho', () => {
    const rasgos = Array<string>(1000).fill('f');
    expect(update(newModel(), rasgos, true).w.f).toBeLessThanOrEqual(CONFIG.learn.maxWeight);
    expect(update(newModel(), rasgos, false).w.f).toBeGreaterThanOrEqual(-CONFIG.learn.maxWeight);
  });

  it('los rasgos de combinación (outfitFeatures) cuentan en el término aprendido', () => {
    const items = [prenda({ id: 't', slot: 'top' }), prenda({ id: 'b', slot: 'bottom' }), prenda({ id: 's', slot: 'shoes' })].map((g, i) => pg(g, i));
    expect(outfitFeatures(items)).toContain('form:2');
    const aprendido = makeLearned({ n: 20, w: { 'form:2': 4 } });
    expect(aprendido(items)).toBeGreaterThan(0.9);
  });
});

describe('mutantes: mazo', () => {
  it('sin semilla el mazo es determinista (misma entrada, misma salida)', () => {
    const ranked = Array.from({ length: 40 }, (_, i) => carta(i));
    const salidas = new Set(Array.from({ length: 20 }, () => buildDeck(ranked, { count: 10, model: null }).map((c) => c.key).join(',')));
    expect(salidas.size).toBe(1);
  });
});

describe('mutantes: dislikes', () => {
  it('un dislike con fecha futura no excluye la combinación', () => {
    const g = armarioSintetico(5);
    const base = generate(g, { mode: 'today' }, ctx({ now: HOY }));
    const key = base.outfits[0].key;
    const r = generate(g, { mode: 'today' }, ctx({ now: HOY, swipes: [{ outfitKey: key, liked: false, at: '2026-04-17' }] }));
    expect(r.outfits.map((o) => o.key)).toContain(key);
  });
});

describe('mutantes: color', () => {
  it('un par de colores confundibles resta puntos (factor confusablePenalty)', () => {
    const pares = paresConfundibles().filter(([a, b]) => [a, b].every((n) => !pg(prenda({ id: 'x', slot: 'top', color: n })).colors[0].neutral));
    const [a, b] = pares[0];
    const items = [prenda({ id: 't', slot: 'top', color: a }), prenda({ id: 'b', slot: 'bottom', color: b }), prenda({ id: 's', slot: 'shoes', color: 'negro' })].map((g, i) => pg(g, i));
    const con = analyzeColor(items).score;
    const cfg = CONFIG.color as { confusablePenalty: number };
    const guardado = cfg.confusablePenalty;
    cfg.confusablePenalty = 1;
    let sin: number;
    try {
      sin = analyzeColor(items).score;
    } finally {
      cfg.confusablePenalty = guardado;
    }
    expect(sin).toBeGreaterThan(0);
    // Factor fijado a mano (PLAN §6): 0,85. Con CONFIG como referencia el test sería tautológico.
    expect(con / sin).toBeCloseTo(0.85, 6);
  });

  it('la armonía de dos cromáticos sigue la gaussiana con harmonyWidth', () => {
    const items = [prenda({ id: 't', slot: 'top', color: 'azul' }), prenda({ id: 'b', slot: 'bottom', color: 'naranja' }), prenda({ id: 's', slot: 'shoes', color: 'negro' })].map((g, i) => pg(g, i));
    const a = analyzeColor(items);
    expect(a.chromatic).toHaveLength(2);
    const dE = ciede2000(a.chromatic[0].lab, a.chromatic[1].lab);
    // Ancho fijado a mano (30): con CONFIG como referencia el test sería tautológico.
    const esperada = Math.exp(-(((dE - CONFIG.color.harmonyCenter) / 30) ** 2));
    expect(a.harmony).toBeCloseTo(esperada, 10);
  });

  it('un color sin nombre se descarta al preparar la prenda', () => {
    const g = { ...prenda({ id: 't', slot: 'top' }), colors: [{ name: '', lab: [50, 0, 0] as [number, number, number], share: 1 }] } as EngineGarment;
    expect(pg(g).colors.map((c) => c.name)).not.toContain('');
  });

  it('un color con cuota normalizada 0,25 es significativo (umbral 0,15)', () => {
    const g = { ...prenda({ id: 't', slot: 'top' }), colors: [colorDe('negro', 0.75), colorDe('azul', 0.25)] } as EngineGarment;
    expect(pg(g).colors.map((c) => c.name)).toContain('azul');
  });
});

describe('mutantes: formalidad y top-K', () => {
  it('la nota de formalidad nunca baja de 0', () => {
    const items = [prenda({ id: 'a', slot: 'top', formality: 1 }), prenda({ id: 'b', slot: 'bottom', formality: 5 })].map((g, i) => pg(g, i));
    expect(formalityTerm(items)).toBeGreaterThanOrEqual(0);
  });

  it('el top-K devuelve exactamente topK outfits con armario grande', () => {
    // 24 arribas y 24 abajos neutros: con el tope de 2 usos por prenda hay más de 35 candidatos.
    const colores = ['blanco', 'negro', 'beige', 'denim', 'gris', 'camel', 'arena', 'marrón'];
    const armario = [
      ...Array.from({ length: 24 }, (_, i) => prenda({ id: `t${i}`, slot: 'top', color: colores[i % colores.length] })),
      ...Array.from({ length: 24 }, (_, i) => prenda({ id: `b${i}`, slot: 'bottom', color: colores[(i + 3) % colores.length] })),
      prenda({ id: 's0', slot: 'shoes', color: 'negro' }),
      prenda({ id: 's1', slot: 'shoes', color: 'marrón' }),
    ];
    const r = generate(armario, { mode: 'today' }, ctx());
    expect(r.outfits.length).toBe(CONFIG.generate.topK);
  });
});
