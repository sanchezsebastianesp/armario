import { describe, expect, it } from 'vitest';
import { CONFIG, DEFAULT_TEMPERATURE, W, resolveTemperature } from '../../../src/engine/config';
import { PALETTE } from '../../../src/engine/palette';
import { TERMS } from '../../../src/engine/types';

describe('config del motor', () => {
  it('los pesos son los del PLAN y suman 1', () => {
    expect(W).toEqual({ color: 0.3, formality: 0.15, silhouette: 0.12, texture: 0.08, weather: 0.1, novelty: 0.1, learned: 0.15 });
    expect(Object.keys(W).sort()).toEqual([...TERMS].sort());
    expect(Object.values(W).reduce((s, v) => s + v, 0)).toBeCloseTo(1, 10);
  });

  it('los números de la sección 6 están donde toca', () => {
    expect(DEFAULT_TEMPERATURE).toEqual({ outerRequiredBelow: 15, outerLightFrom: 20, coldBelow: 10 });
    expect(CONFIG.coldMinWarmthSum).toBe(5);
    expect(CONFIG.maxFormalityGap).toBe(2);
    expect(CONFIG.recentDays).toBe(3);
    expect(CONFIG.color.strongChroma).toBe(35);
    expect(CONFIG.color.redPinkDeltaE).toBe(20);
    expect(CONFIG.generate).toMatchObject({ core: 200, topK: 30, maxPerMainGarment: 2, optionalMinGain: 0.02 });
    expect(CONFIG.learn).toMatchObject({ coldStartSwipes: 15, epsilon: 0.15, todayWeight: 1.5, learningRate: 0.1, l2: 0.01, dislikeDays: 30 });
    expect(CONFIG.maxReasonWords).toBe(10);
    expect(CONFIG.color.target6030).toEqual([0.6, 0.3, 0.1]);
  });

  it('la paleta curada tiene 26 colores únicos y los nombres de las familias existen', () => {
    expect(PALETTE).toHaveLength(26);
    const nombres = PALETTE.map((p) => p.name);
    expect(new Set(nombres).size).toBe(26);
    for (const n of [...CONFIG.color.reds, ...CONFIG.color.greens, ...CONFIG.color.pinks, ...CONFIG.color.accents]) {
      expect(nombres).toContain(n);
    }
    for (const trio of CONFIG.classicTrios) for (const n of trio) expect(nombres).toContain(n);
    for (const grupo of CONFIG.toneGroups) for (const n of grupo) expect(nombres).toContain(n);
  });

  it('los verdes son exactamente los tres de la paleta', () => {
    expect([...CONFIG.color.greens].sort()).toEqual(['verde botella', 'verde oliva', 'verde salvia']);
  });

  it('resolveTemperature mezcla solo números finitos', () => {
    expect(resolveTemperature({ coldBelow: 8 })).toEqual({ ...DEFAULT_TEMPERATURE, coldBelow: 8 });
    expect(resolveTemperature({ coldBelow: Number.NaN, outerRequiredBelow: 12 })).toEqual({ ...DEFAULT_TEMPERATURE, outerRequiredBelow: 12 });
    expect(resolveTemperature(null)).toEqual(DEFAULT_TEMPERATURE);
    expect(resolveTemperature({ coldBelow: '5' as unknown as number })).toEqual(DEFAULT_TEMPERATURE);
  });
});
