import { describe, expect, it } from 'vitest';
import { CONFIG, featuresOf, newModel, prepararArmario, update } from '../../../src/engine';
import { aplicarDecision, crearMazo, hoyISO, peticion, prendasDe, type Modo } from '../../../src/features/today/session';
import { armarioDePrueba } from '../../fixtures/armario';

const HOY = '2026-12-15';
const FRIO = { apparentMax: 5, apparentMin: 0, rainProb: 10 };
const closet = prepararArmario(armarioDePrueba());
const base = { closet, modo: { tipo: 'hoy' } as Modo, ahora: HOY, weather: null, swipes: [], model: newModel(), vistas: new Set<string>() };

describe('crearMazo', () => {
  it('da 10 cartas distintas y es determinista', () => {
    const a = crearMazo(base);
    const b = crearMazo(base);
    expect(a.cartas).toHaveLength(10);
    expect(new Set(a.cartas.map((c) => c.key)).size).toBe(10);
    expect(a.cartas.map((c) => c.key)).toEqual(b.cartas.map((c) => c.key));
    expect(a.agotado).toBe(false);
  });

  it('no repite lo ya visto y mantiene las cartas fijas en su sitio', () => {
    const primero = crearMazo(base);
    const [c0, c1, c2] = primero.cartas;
    const siguiente = crearMazo({ ...base, vistas: new Set([c0.key]), fijas: [c1, c2] });
    expect(siguiente.cartas.slice(0, 2).map((c) => c.key)).toEqual([c1.key, c2.key]);
    expect(siguiente.cartas.map((c) => c.key)).not.toContain(c0.key);
    expect(new Set(siguiente.cartas.map((c) => c.key)).size).toBe(siguiente.cartas.length);
  });

  it('conservar mantiene la carta de delante si sigue siendo válida y la suelta si no', () => {
    const [c0, c1] = crearMazo(base).cartas;
    // Cambia solo el tiempo: la carta de delante se queda aunque ya no fuera la mejor.
    const igual = crearMazo({ ...base, conservar: [c1.key] });
    expect(igual.cartas[0].key).toBe(c1.key);
    expect(new Set(igual.cartas.map((c) => c.key)).size).toBe(igual.cartas.length);
    // Si ya se vio, no se conserva.
    const vista = crearMazo({ ...base, vistas: new Set([c0.key]), conservar: [c0.key] });
    expect(vista.cartas.map((c) => c.key)).not.toContain(c0.key);
    // Si con el tiempo nuevo ya no es válida (sin abrigo con frío), se rehace sin ella.
    const sinAbrigo = crearMazo(base).cartas.find((c) => c.items.outer === undefined)!;
    const frio = crearMazo({ ...base, weather: FRIO, conservar: [sinAbrigo.key] });
    expect(frio.cartas.map((c) => c.key)).not.toContain(sinAbrigo.key);
    for (const c of frio.cartas) expect(c.items.outer).toBeDefined();
  });

  it('con todo visto, avisa de que está agotado', () => {
    const todo = crearMazo({ ...base, total: 100 });
    const vistas = new Set(todo.cartas.map((c) => c.key));
    const r = crearMazo({ ...base, vistas, total: 100 });
    expect(r.cartas.length).toBeLessThan(todo.cartas.length);
    const final = crearMazo({ ...base, vistas: new Set([...vistas, ...r.cartas.map((c) => c.key)]), total: 100 });
    expect(final.cartas).toHaveLength(0);
    expect(final.agotado).toBe(true);
  });

  it('con frío (tiempo mockeado) todas las cartas llevan abrigo', () => {
    const frio = crearMazo({ ...base, weather: FRIO });
    expect(frio.cartas.length).toBeGreaterThan(0);
    for (const c of frio.cartas) expect(c.items.outer).toBeDefined();
  });

  it('modo ancla: todas incluyen la prenda; modo texto: respeta lo pedido', () => {
    const ancla = crearMazo({ ...base, modo: { tipo: 'ancla', garmentId: 'top-roja' } });
    expect(ancla.cartas.length).toBeGreaterThan(0);
    for (const c of ancla.cartas) expect(Object.values(c.items)).toContain('top-roja');
    const texto = crearMazo({
      ...base,
      modo: { tipo: 'texto', texto: 'falda camel', constraints: { include: [{ slot: 'bottom', sub: 'falda' }] }, entendido: ['falda'], mensaje: '' },
    });
    expect(texto.cartas.length).toBeGreaterThan(0);
    for (const c of texto.cartas) expect(c.items.bottom).toBe('bot-camel');
  });

  it('una ancla desconocida explica por qué no hay propuestas', () => {
    const r = crearMazo({ ...base, modo: { tipo: 'ancla', garmentId: 'no-existe' } });
    expect(r.cartas).toHaveLength(0);
    expect(r.diagnostics.messages.length).toBeGreaterThan(0);
  });

  it('el motivo de cada carta tiene como mucho 10 palabras', () => {
    for (const c of crearMazo({ ...base, weather: FRIO }).cartas) {
      expect(c.reason.split(/\s+/).filter(Boolean).length).toBeLessThanOrEqual(10);
    }
  });
});

describe('aplicarDecision (aprendizaje)', () => {
  const carta = crearMazo(base).cartas[0];
  const feats = featuresOf(prendasDe(closet, carta));

  it('like y dislike mueven los pesos en sentidos opuestos', () => {
    const si = aplicarDecision(newModel(), closet, carta, 'si')!;
    const no = aplicarDecision(newModel(), closet, carta, 'no')!;
    const clave = feats.find((f) => f.startsWith('slotItem:'))!;
    expect(si.model.w[clave]).toBeGreaterThan(0);
    expect(no.model.w[clave]).toBeLessThan(0);
    expect(si.liked).toBe(true);
    expect(no.liked).toBe(false);
    expect(si.model.n).toBe(1);
  });

  it('"me lo pongo hoy" cuenta como like con peso 1,5 (el motor no lo aplica solo)', () => {
    const hoy = aplicarDecision(newModel(), closet, carta, 'hoy')!;
    const si = aplicarDecision(newModel(), closet, carta, 'si')!;
    expect(hoy.peso).toBe(CONFIG.learn.todayWeight);
    expect(hoy.peso).toBe(1.5);
    expect(hoy.liked).toBe(true);
    expect(hoy.model).toEqual(update(newModel(), feats, true, 1.5));
    const clave = feats.find((f) => f.startsWith('slotItem:'))!;
    expect(hoy.model.w[clave]).toBeGreaterThan(si.model.w[clave]);
    expect(hoy.model.w[clave] / si.model.w[clave]).toBeCloseTo(1.5, 5);
  });

  it('diez swipes dejan n = 10 y pesos distintos de cero', () => {
    let modelo = newModel();
    const cartas = crearMazo({ ...base, total: 12 }).cartas;
    cartas.slice(0, 10).forEach((c, i) => {
      modelo = aplicarDecision(modelo, closet, c, i % 2 === 0 ? 'si' : 'no')!.model;
    });
    expect(modelo.n).toBe(10);
    expect(Object.values(modelo.w).some((v) => v > 0)).toBe(true);
    expect(Object.values(modelo.w).some((v) => v < 0)).toBe(true);
  });

  it('una carta con prendas que ya no existen no se aplica', () => {
    expect(aplicarDecision(newModel(), closet, { ...carta, items: { top: 'fantasma' } }, 'si')).toBeNull();
  });
});

describe('utilidades', () => {
  it('peticion traduce el modo al motor', () => {
    expect(peticion({ tipo: 'hoy' })).toEqual({ mode: 'today' });
    expect(peticion({ tipo: 'ancla', garmentId: 'x' })).toEqual({ mode: 'anchor', anchorId: 'x' });
  });

  it('hoyISO usa la fecha local', () => {
    expect(hoyISO(new Date(2026, 11, 5, 23, 59))).toBe('2026-12-05');
  });
});
