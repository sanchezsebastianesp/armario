// Texto libre → restricciones (PLAN §6.6).
import { describe, expect, it } from 'vitest';
import { generate } from '../../../src/engine/generate';
import { parsearTexto, restriccionesSchema, validarRestricciones } from '../../../src/engine/freetext';
import { mismoTipo } from '../../../src/engine/lexicon';
import { FACTOR_TIEMPO, armarioSintetico, ctx, prenda } from './helpers';

describe('parser de palabras clave', () => {
  const casos: [string, Record<string, unknown>][] = [
    ['quiero una falda roja para una cena', { include: [{ slot: 'bottom', sub: 'falda', color: 'rojo' }], formality: 'arreglado', occasion: 'cena' }],
    ['vestido negro elegante', { include: [{ slot: 'onepiece', sub: 'vestido', color: 'negro' }], formality: 'de vestir' }],
    ['camiseta blanca y vaquero, nada de verde', { include: [{ slot: 'top', sub: 'camiseta', color: 'blanco' }, { slot: 'bottom', sub: 'vaquero' }], excludeColors: ['verde'] }],
    ['jersey azul marino y zapatillas blancas', { include: [{ slot: 'top', sub: 'jersey', color: 'azul marino' }, { slot: 'shoes', sub: 'zapatilla', color: 'blanco' }] }],
    ['algo de abrigo', { warmth: 'abrigo' }],
    ['algo fresquito para clase', { warmth: 'fresco', formality: 'casual', occasion: 'clase' }],
    ['una boda', { formality: 'de vestir', occasion: 'boda' }],
    ['con rojo', { preferColor: 'rojo' }],
    ['sin rojo ni rosa', { excludeColors: ['rojo', 'rosa'] }],
    ['unos vaqueros negros y un jersey granate', { include: [{ slot: 'bottom', sub: 'vaquero', color: 'negro' }, { slot: 'top', sub: 'jersey', color: 'burdeos' }] }],
    ['la gabardina beige', { include: [{ slot: 'outer', sub: 'gabardina', color: 'beige' }] }],
    ['quiero ponerme el pañuelo', { include: [{ slot: 'acc', sub: 'panuelo' }] }],
  ];
  for (const [texto, esperado] of casos) {
    it(`«${texto}»`, () => {
      const r = parsearTexto(texto);
      expect(r.ok, r.mensaje).toBe(true);
      expect(r.constraints).toEqual(esperado);
      expect(restriccionesSchema.safeParse(r.constraints).success).toBe(true);
    });
  }

  it('distingue "de abrigo" (calor de la ropa) de "abrigo negro" (la prenda)', () => {
    expect(parsearTexto('algo de abrigo').constraints.warmth).toBe('abrigo');
    expect(parsearTexto('abrigo negro').constraints).toEqual({ include: [{ slot: 'outer', sub: 'abrigo', color: 'negro' }] });
  });
  it('acepta femeninos, plurales, mayúsculas y acentos', () => {
    expect(parsearTexto('FALDA ROJA').constraints.include).toEqual([{ slot: 'bottom', sub: 'falda', color: 'rojo' }]);
    expect(parsearTexto('pantalón marrón').constraints.include).toEqual([{ slot: 'bottom', sub: 'pantalon', color: 'marrón' }]);
    expect(parsearTexto('pantalon marron').constraints.include).toEqual([{ slot: 'bottom', sub: 'pantalon', color: 'marrón' }]);
    expect(parsearTexto('botines').constraints.include).toEqual([{ slot: 'shoes', sub: 'botin' }]);
    expect(parsearTexto('mocasines marrones').constraints.include).toEqual([{ slot: 'shoes', sub: 'mocasin', color: 'marrón' }]);
  });
  it('si nada encaja, explica qué no se entendió', () => {
    const r = parsearTexto('zzz qwerty');
    expect(r.ok).toBe(false);
    expect(r.noEntendido).toEqual(['zzz', 'qwerty']);
    expect(r.mensaje).toMatch(/No he entendido «zzz qwerty»/);
    expect(parsearTexto('').ok).toBe(false);
    expect(parsearTexto('   ').mensaje).toMatch(/Cuéntame/);
  });
  it('si entiende solo una parte, la usa y avisa del resto', () => {
    const r = parsearTexto('falda roja con purpurina');
    expect(r.ok).toBe(true);
    expect(r.constraints.include).toEqual([{ slot: 'bottom', sub: 'falda', color: 'rojo' }]);
    expect(r.noEntendido).toEqual(['purpurina']);
    expect(r.mensaje).toMatch(/purpurina/);
  });
  it('detecta contradicciones: pedir y descartar el mismo color', () => {
    const r = parsearTexto('falda roja sin rojo');
    expect(r.ok).toBe(false);
    expect(r.mensaje).toMatch(/rojo/);
  });
  it('descartar un tipo de prenda no está soportado y lo dice', () => {
    const r = parsearTexto('nada de falda');
    expect(r.ok).toBe(false);
    expect(r.mensaje).toMatch(/colores/);
  });
  it('más de un color preferido: usa el primero y avisa', () => {
    const r = parsearTexto('con rojo y azul');
    expect(r.constraints.preferColor).toBe('rojo');
    expect(r.noEntendido.join(' ')).toMatch(/azul/);
  });
  it('aguanta entradas absurdas sin romperse', () => {
    for (const t of ['a'.repeat(100_000), '¿¿¿???!!!', '\u0000\u202e', '😀 falda 😀', 'falda '.repeat(500), 'DROP TABLE; --', '{"include":[]}', '__proto__ constructor']) {
      const r = parsearTexto(t);
      expect(typeof r.ok).toBe('boolean');
      expect(restriccionesSchema.safeParse(r.constraints).success).toBe(true);
      expect(r.constraints.include?.length ?? 0).toBeLessThanOrEqual(6);
    }
    expect(parsearTexto(undefined as never).ok).toBe(false);
    expect(parsearTexto(42 as never).ok).toBe(false);
  });
  it('tarda poco con texto largo', () => {
    const t0 = performance.now();
    parsearTexto('falda roja y camiseta blanca, nada de verde '.repeat(200));
    expect(performance.now() - t0).toBeLessThan(100 * FACTOR_TIEMPO);
  });
});

describe('validación con zod (salida de la IA)', () => {
  it('acepta el esquema del PLAN', () => {
    const ok = validarRestricciones({
      include: [{ slot: 'bottom', sub: 'falda', color: 'rojo' }],
      excludeColors: ['verde', 'rosa palo'],
      preferColor: 'burdeos',
      formality: 'arreglado',
      warmth: 'entretiempo',
      occasion: 'cena',
    });
    expect(ok.ok).toBe(true);
  });
  it('rechaza lo que no encaja: colores inventados, huecos o enums raros, tipos erróneos', () => {
    for (const malo of [
      { preferColor: 'turquesa' },
      { include: [{ slot: 'sombrero' }] },
      { formality: 'formal' },
      { warmth: 'calentito' },
      { excludeColors: 'rojo' },
      { include: Array.from({ length: 7 }, () => ({ sub: 'x' })) },
      { occasion: 'x'.repeat(41) },
      'rojo',
      null,
      [],
    ]) {
      const r = validarRestricciones(malo);
      expect(r.ok, JSON.stringify(malo)).toBe(false);
    }
  });
  it('descarta campos desconocidos (no llegan al motor)', () => {
    const r = validarRestricciones({ preferColor: 'rojo', rm: '-rf' });
    expect(r.ok && r.constraints).toEqual({ preferColor: 'rojo' });
  });
  it('un objeto vacío es válido (no restringe nada)', () => {
    expect(validarRestricciones({})).toEqual({ ok: true, constraints: {} });
  });
});

describe('léxico: "mismo tipo"', () => {
  it('compara palabra a palabra, con plurales y equivalentes', () => {
    expect(mismoTipo('pantalón vaquero', 'vaquero')).toBe(true);
    expect(mismoTipo('Vaqueros', 'jeans')).toBe(true);
    expect(mismoTipo('camisa de lino', 'camisa')).toBe(true);
    expect(mismoTipo('camiseta', 'camisa')).toBe(false);
    expect(mismoTipo('zapatillas', 'zapatilla')).toBe(true);
    expect(mismoTipo('bailarinas', 'zapato')).toBe(true);
    expect(mismoTipo('vaquero', 'pantalon')).toBe(true);
    expect(mismoTipo('falda', 'pantalon')).toBe(false);
    expect(mismoTipo('', 'falda')).toBe(false);
    expect(mismoTipo('falda', '')).toBe(false);
    expect(mismoTipo('pendientes', 'pendiente')).toBe(true);
  });
});

describe('de texto a outfits', () => {
  it('«camiseta blanca y vaquero» con el motor da outfits con esas prendas', () => {
    const g = [
      ...armarioSintetico(70),
      prenda({ id: 'camiseta-blanca', slot: 'top', sub: 'camiseta', color: 'blanco', warmth: 1 }),
      prenda({ id: 'vaquero-azul', slot: 'bottom', sub: 'vaquero', color: 'denim', warmth: 3 }),
      prenda({ id: 'zapas', slot: 'shoes', color: 'blanco' }),
    ];
    const r = parsearTexto('camiseta blanca y vaquero');
    const res = generate(g, { mode: 'constraints', constraints: r.constraints }, ctx());
    expect(res.outfits.length).toBeGreaterThan(0);
    for (const o of res.outfits) {
      const top = g.find((x) => x.id === o.items.top)!;
      const bottom = g.find((x) => x.id === o.items.bottom)!;
      expect(mismoTipo(top.sub, 'camiseta') && top.colors.some((c) => c.name === 'blanco')).toBe(true);
      expect(mismoTipo(bottom.sub, 'vaquero')).toBe(true);
    }
  });
});
