// Cota de tiempo (PLAN §6.5): menos de 150 ms con 50 prendas.
import { describe, expect, it } from 'vitest';
import { generate } from '../../../src/engine/generate';
import { featuresOf, newModel, update } from '../../../src/engine/learn';
import { queMeFalta } from '../../../src/engine/missing';
import { prepararArmario } from '../../../src/engine/prepare';
import { FACTOR_TIEMPO, armarioSintetico, ctx, HOY, REPARTO_50, TIEMPO_CALOR, TIEMPO_FRIO, TIEMPO_TEMPLADO } from './helpers';

const COTA_MS = 150 * FACTOR_TIEMPO;

function medir(fn: () => unknown, veces = 9): number[] {
  const ts: number[] = [];
  for (let i = 0; i < veces; i++) {
    const t0 = performance.now();
    fn();
    ts.push(performance.now() - t0);
  }
  return ts;
}

describe('rendimiento con 50 prendas', () => {
  for (const [nombre, weather] of [['templado', TIEMPO_TEMPLADO], ['frío', TIEMPO_FRIO], ['calor', TIEMPO_CALOR]] as const) {
    it(`today (${nombre}): preparar + generar en menos de ${COTA_MS} ms, también la primera vez`, () => {
      const g = armarioSintetico(50, REPARTO_50, { conUso: true });
      expect(g).toHaveLength(50);
      const ts = medir(() => generate(g, { mode: 'today' }, ctx({ weather })));
      expect(Math.max(...ts)).toBeLessThan(COTA_MS);
    });
  }

  it('con el armario ya preparado y un modelo aprendido sigue por debajo de la cota', () => {
    const g = armarioSintetico(51, REPARTO_50, { conUso: true });
    const closet = prepararArmario(g);
    let m = newModel();
    const r0 = generate(closet, { mode: 'today' }, ctx());
    for (const o of r0.outfits.slice(0, 20)) m = update(m, featuresOf((Object.values(o.items) as string[]).map((id) => closet.byId.get(id)!)), o.score > 0.7);
    const ts = medir(() => generate(closet, { mode: 'today' }, ctx({ model: m })));
    expect(Math.max(...ts)).toBeLessThan(COTA_MS);
  });

  it('ancla, texto libre y completar también', () => {
    const g = armarioSintetico(52, REPARTO_50);
    for (const req of [
      { mode: 'anchor', anchorId: 'top-3' },
      { mode: 'constraints', constraints: { formality: 'casual', preferColor: 'rojo' } },
      { mode: 'complete', partial: { top: 'top-1' } },
    ] as const) {
      const ts = medir(() => generate(g, req, ctx()), 5);
      expect(Math.max(...ts), req.mode).toBeLessThan(COTA_MS);
    }
  });

  it('peor caso: 17 arriba × 17 abajo × 16 calzados (4 624 núcleos)', () => {
    const g = armarioSintetico(53, { top: 17, bottom: 17, shoes: 16 });
    const ts = medir(() => generate(g, { mode: 'today' }, ctx()), 5);
    expect(Math.max(...ts)).toBeLessThan(COTA_MS);
  });

  it('"qué me falta" con 50 prendas (pantalla del Diario, no va en el bucle de Hoy): menos de 3 s', () => {
    const g = armarioSintetico(54, REPARTO_50);
    const ts = medir(() => queMeFalta(g, HOY), 2);
    expect(Math.max(...ts)).toBeLessThan(3000 * FACTOR_TIEMPO);
  });
});
