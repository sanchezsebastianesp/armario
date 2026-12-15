// "Qué me falta" (PLAN §6.8) y estadísticas (PLAN §6.9).
import { describe, expect, it } from 'vitest';
import { BASICOS } from '../../../src/engine/basics';
import { queMeFalta, textoNuevos } from '../../../src/engine/missing';
import { estadisticas } from '../../../src/engine/stats';
import { armarioBasico, armarioSintetico, HOY, isoMenos, prenda } from './helpers';

describe('catálogo de básicos', () => {
  it('unos 25 con atributos completos y ids únicos', () => {
    expect(BASICOS.length).toBeGreaterThanOrEqual(25);
    expect(new Set(BASICOS.map((b) => b.id)).size).toBe(BASICOS.length);
    for (const b of BASICOS) {
      expect(b.prenda.id).toBe(b.id);
      expect(b.prenda.colors.length).toBeGreaterThan(0);
      expect(b.prenda.colors.reduce((s, c) => s + c.share, 0)).toBeCloseTo(1, 10);
      expect(b.etiqueta).toMatch(/^(Un|Una|Unos|Unas) /);
    }
    const slots = new Set(BASICOS.map((b) => b.prenda.slot));
    expect([...slots].sort()).toEqual(['acc', 'bag', 'bottom', 'onepiece', 'outer', 'shoes', 'top']);
  });
});

describe('qué me falta', () => {
  it('avisa de los huecos básicos que faltan del todo', () => {
    const f = queMeFalta([], HOY);
    expect(f.estructura.join(' ')).toMatch(/zapatos/);
    expect(f.top).toEqual([]);
    expect(queMeFalta(armarioBasico().filter((p) => p.slot !== 'shoes'), HOY).estructura[0]).toMatch(/zapatos/);
  });

  it('un armario sin calzado: los zapatos básicos abren outfits y salen primero', () => {
    const sinZapatos = [
      prenda({ id: 't', slot: 'top', color: 'blanco' }),
      prenda({ id: 'b', slot: 'bottom', color: 'denim', warmth: 3 }),
    ];
    const f = queMeFalta(sinZapatos, HOY);
    expect(f.top.length).toBeGreaterThan(0);
    for (const s of f.top) expect(s.slot).toBe('shoes');
  });

  it('el texto sigue el formato «Una camisa blanca: N outfits nuevos»', () => {
    const f = queMeFalta(armarioSintetico(80), HOY);
    expect(f.top.length).toBeGreaterThan(0);
    expect(f.top.length).toBeLessThanOrEqual(3);
    for (const s of f.top) {
      expect(s.texto).toBe(`${s.etiqueta}: ${textoNuevos(s.nuevos)}`);
      expect(s.nuevos).toBeGreaterThan(0);
    }
    for (let i = 1; i < f.top.length; i++) expect(f.top[i - 1].nuevos).toBeGreaterThanOrEqual(f.top[i].nuevos);
    expect(textoNuevos(1)).toBe('1 outfit nuevo');
    expect(textoNuevos(14)).toBe('14 outfits nuevos');
  });

  it('no sugiere lo que ya tienes: con una camiseta blanca, la camiseta blanca no sale', () => {
    const g = [
      ...armarioBasico(),
      prenda({ id: 'tb', slot: 'top', sub: 'camiseta', color: 'blanco', warmth: 1 }),
    ];
    const f = queMeFalta(g, HOY);
    expect(f.todas.map((s) => s.id)).not.toContain('basico-camiseta-blanca');
  });

  it('un bolso solo se sugiere si no tienes ninguno', () => {
    const base = armarioSintetico(81, { top: 6, bottom: 5, shoes: 4 });
    const conBolso = [...base, prenda({ id: 'bg', slot: 'bag', color: 'negro' })];
    expect(queMeFalta(base, HOY).todas.some((s) => s.slot === 'bag')).toBe(true);
    expect(queMeFalta(conBolso, HOY).todas.some((s) => s.slot === 'bag')).toBe(false);
  });

  it('es determinista y no depende del uso reciente', () => {
    const g = armarioSintetico(82, undefined, { conUso: true });
    expect(queMeFalta(g, HOY)).toEqual(queMeFalta(g, HOY));
    expect(queMeFalta(g.map((x) => ({ ...x, lastWorn: isoMenos(HOY, 1) })), HOY)).toEqual(queMeFalta(g.map((x) => ({ ...x, lastWorn: undefined })), HOY));
  });
});

describe('estadísticas', () => {
  const garments = [
    prenda({ id: 'a', slot: 'top', wears: 5 }),
    prenda({ id: 'b', slot: 'bottom', wears: 3 }),
    prenda({ id: 'c', slot: 'shoes', wears: 0 }),
    prenda({ id: 'd', slot: 'top', wears: 0 }),
  ];
  const wears = [
    { date: isoMenos(HOY, 1), garmentIds: ['a', 'b'], status: 'puesto' as const, outfitId: 'o1' },
    { date: isoMenos(HOY, 5), garmentIds: ['a'], status: 'puesto' as const, outfitId: 'o1' },
    { date: isoMenos(HOY, 40), garmentIds: ['b'], status: 'puesto' as const, outfitId: 'o2' },
    { date: isoMenos(HOY, -3), garmentIds: ['d'], status: 'planeado' as const },
    { date: isoMenos(HOY, -3), garmentIds: ['c'], status: 'puesto' as const }, // en el futuro: no cuenta
    { date: isoMenos(HOY, 2), garmentIds: ['fantasma', 'a', 'a'], status: 'puesto' as const },
  ];
  const outfits = [
    { id: 'o1', favorite: true },
    { id: 'o2', favorite: false },
    { id: 'o3', favorite: true },
  ];
  const s = estadisticas(garments, wears, outfits, HOY);

  it('más usadas en 30 días: solo "puesto", dentro de la ventana, sin fantasmas ni duplicados', () => {
    expect(s.masUsadas30).toEqual([{ id: 'a', usos: 3 }, { id: 'b', usos: 1 }]);
  });
  it('más usadas en total: manda el mayor entre el contador y el diario', () => {
    expect(s.masUsadasTotal).toEqual([{ id: 'a', usos: 5 }, { id: 'b', usos: 3 }]);
  });
  it('nunca usadas: sin contador ni uso en el diario (lo planeado y lo futuro no cuentan)', () => {
    expect(s.nuncaUsadas).toEqual(['c', 'd']);
  });
  it('uso por hueco', () => {
    expect(s.porHueco.top).toEqual({ prendas: 2, usos: 5, sinUsar: 1 });
    expect(s.porHueco.shoes).toEqual({ prendas: 1, usos: 0, sinUsar: 1 });
    expect(s.porHueco.bag).toEqual({ prendas: 0, usos: 0, sinUsar: 0 });
  });
  it('outfits favoritos más repetidos: solo favoritos con usos', () => {
    expect(s.favoritosRepetidos).toEqual([{ id: 'o1', usos: 2 }]);
  });
  it('el límite de 30 días: 29 días atrás entra, 30 no', () => {
    const r = (dias: number) => estadisticas(garments, [{ date: isoMenos(HOY, dias), garmentIds: ['d'], status: 'puesto' }], [], HOY).masUsadas30;
    expect(r(29)).toEqual([{ id: 'd', usos: 1 }]);
    expect(r(30)).toEqual([]);
  });
  it('sin datos devuelve listas vacías y ceros', () => {
    const v = estadisticas([], [], [], HOY);
    expect(v.masUsadas30).toEqual([]);
    expect(v.nuncaUsadas).toEqual([]);
    expect(v.porHueco.top).toEqual({ prendas: 0, usos: 0, sinUsar: 0 });
  });
  it('desempata por id y una fecha mala lanza RangeError', () => {
    const g = [prenda({ id: 'z', slot: 'top', wears: 2 }), prenda({ id: 'a', slot: 'top', wears: 2 })];
    expect(estadisticas(g, [], [], HOY).masUsadasTotal.map((u) => u.id)).toEqual(['a', 'z']);
    expect(() => estadisticas(g, [], [], 'hoy')).toThrow(RangeError);
  });
});
