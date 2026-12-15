import { describe, expect, it } from 'vitest';
import { generate, prepararArmario } from '../../src/engine';
import { armarioDePrueba, respuestaPronostico } from '../fixtures/armario';

const HOY = '2026-12-15';
const FRIO = { apparentMax: 5, apparentMin: 0, rainProb: 10 };
const TEMPLADO = { apparentMax: 22, apparentMin: 14, rainProb: 5 };

describe('armario de prueba de Hoy', () => {
  const closet = prepararArmario(armarioDePrueba());

  it('da al menos 12 propuestas sin tiempo (hacen falta 10 swipes)', () => {
    const r = generate(closet, { mode: 'today' }, { now: HOY, weather: null, seed: 1 });
    expect(r.outfits.length).toBeGreaterThanOrEqual(12);
  });

  it('con frío, todas llevan abrigo; con 22 °C, ninguna lleva un abrigo gordo', () => {
    const frio = generate(closet, { mode: 'today' }, { now: HOY, weather: FRIO, seed: 1 });
    expect(frio.outfits.length).toBeGreaterThanOrEqual(10);
    for (const o of frio.outfits) expect(o.items.outer).toBeDefined();
    const calido = generate(closet, { mode: 'today' }, { now: HOY, weather: TEMPLADO, seed: 1 });
    expect(calido.outfits.length).toBeGreaterThanOrEqual(10);
    for (const o of calido.outfits) expect(['abr-camel', 'abr-gabardina']).not.toContain(o.items.outer);
  });

  it('la respuesta simulada de Open-Meteo lleva la fecha pedida', () => {
    expect(respuestaPronostico(HOY, { actual: 3, max: 5, min: 0, lluvia: 10 }).daily.time).toEqual([HOY]);
  });
});
