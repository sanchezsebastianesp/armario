// Estadísticas de la pantalla, con un caso a mano y con datos semilla comprobados por otra vía.
import { describe, expect, it } from 'vitest';
import { proporciones, resumir, textoUsos } from '../../../src/features/stats/resumen';
import { isoMenos } from '../engine/helpers';
import { HOY, outfit, prendaDb, semilla } from './semilla';

describe('estadísticas: caso a mano', () => {
  const garments = [
    prendaDb({ id: 'cam', slot: 'top', color: 'blanco', wears: 4 }),
    prendaDb({ id: 'vaq', slot: 'bottom', sub: 'vaquero', color: 'denim', wears: 1 }),
    prendaDb({ id: 'zap', slot: 'shoes', color: 'blanco' }),
    prendaDb({ id: 'jer', slot: 'top', sub: 'jersey', color: ['gris', 'blanco'] }),
  ];
  const outfits = [outfit('fav', { top: 'cam', bottom: 'vaq', shoes: 'zap' }, true), outfit('otro', { top: 'jer', bottom: 'vaq' })];
  const wears = [
    { id: 1, date: isoMenos(HOY, 0), outfitId: 'fav', garmentIds: ['cam', 'vaq', 'zap'], status: 'puesto' as const },
    { id: 2, date: isoMenos(HOY, 3), outfitId: 'fav', garmentIds: ['cam', 'vaq', 'zap'], status: 'puesto' as const },
    { id: 3, date: isoMenos(HOY, 45), garmentIds: ['cam'], status: 'puesto' as const },
    { id: 4, date: isoMenos(HOY, -1), outfitId: 'otro', garmentIds: ['jer', 'vaq'], status: 'planeado' as const },
  ];
  const r = resumir(garments, wears, outfits, HOY);

  it('lo más usado en 30 días cuenta solo el diario reciente', () => {
    expect(r.masUsadas30.map((f) => [f.id, f.valor, f.texto])).toEqual([
      ['cam', 2, '2 usos'],
      ['vaq', 2, '2 usos'],
      ['zap', 2, '2 usos'],
    ]);
    expect(r.masUsadas30[0].etiqueta).toBe('camiseta · blanco');
    expect(r.masUsadas30.every((f) => f.proporcion === 1)).toBe(true);
  });

  it('lo más usado en total: manda el mayor entre el contador y el diario', () => {
    expect(r.masUsadasTotal.map((f) => [f.id, f.valor])).toEqual([
      ['cam', 4],
      ['vaq', 2],
      ['zap', 2],
    ]);
    expect(r.masUsadasTotal.map((f) => f.proporcion)).toEqual([1, 0.5, 0.5]);
  });

  it('nunca usadas: lo planeado no cuenta', () => {
    expect(r.nuncaUsadas.map((g) => g.id)).toEqual(['jer']);
  });

  it('uso por categoría, de más a menos, con su texto', () => {
    expect(r.porCategoria.map((f) => [f.etiqueta, f.valor, f.texto])).toEqual([
      ['Parte de arriba', 4, '4 usos · 2 prendas · 1 sin usar'],
      ['Parte de abajo', 2, '2 usos · 1 prenda'],
      ['Calzado', 2, '2 usos · 1 prenda'],
    ]);
  });

  it('outfits favoritos más repetidos, descritos por sus prendas', () => {
    expect(r.favoritosRepetidos).toHaveLength(1);
    expect(r.favoritosRepetidos[0]).toMatchObject({
      id: 'fav',
      valor: 2,
      texto: '2 usos',
      etiqueta: 'camiseta · blanco + vaquero · denim + zapatilla · blanco',
    });
    expect(r.favoritosRepetidos[0].prendas.map((g) => g.id)).toEqual(['cam', 'vaq', 'zap']);
  });

  it('textos y proporciones', () => {
    expect(textoUsos(1)).toBe('1 uso');
    expect(textoUsos(0)).toBe('0 usos');
    expect(proporciones([0, 0])).toEqual([0, 0]);
    expect(proporciones([5, 2, 0])).toEqual([1, 0.4, 0]);
    expect(proporciones([])).toEqual([]);
  });

  it('un armario vacío no rompe nada', () => {
    const v = resumir([], [], [], HOY);
    expect(v).toMatchObject({ masUsadas30: [], masUsadasTotal: [], nuncaUsadas: [], porCategoria: [], favoritosRepetidos: [], totalPrendas: 0 });
  });
});

describe.each([3, 17, 42])('estadísticas con datos semilla %i', (seed) => {
  const { garments, outfits, wears } = semilla(seed);
  const r = resumir(garments, wears, outfits, HOY);
  const puestos = wears.filter((w) => w.status === 'puesto' && w.date <= HOY);
  const cuenta = (desde: string) => {
    const m = new Map<string, number>();
    for (const w of puestos) if (w.date > desde) for (const id of new Set(w.garmentIds)) m.set(id, (m.get(id) ?? 0) + 1);
    return m;
  };
  const reciente = cuenta(isoMenos(HOY, 30));
  const total = cuenta('0000-00-00');

  it('las barras van de mayor a menor, como mucho 5, y la primera es la más larga', () => {
    for (const filas of [r.masUsadas30, r.masUsadasTotal]) {
      expect(filas.length).toBeGreaterThan(0);
      expect(filas.length).toBeLessThanOrEqual(5);
      expect(filas[0].proporcion).toBe(1);
      for (let i = 1; i < filas.length; i++) expect(filas[i - 1].valor).toBeGreaterThanOrEqual(filas[i].valor);
      for (const f of filas) expect(f.texto).toBe(textoUsos(f.valor));
    }
  });

  it('30 días: coincide con un recuento independiente del diario', () => {
    const esperado = [...reciente.values()].sort((a, b) => b - a).slice(0, 5);
    expect(r.masUsadas30.map((f) => f.valor)).toEqual(esperado);
    for (const f of r.masUsadas30) expect(f.valor).toBe(reciente.get(f.id));
  });

  it('en total: el mayor entre el contador de la prenda y el diario', () => {
    for (const f of r.masUsadasTotal) {
      const g = garments.find((x) => x.id === f.id)!;
      expect(f.valor).toBe(Math.max(g.wears, total.get(g.id) ?? 0));
    }
  });

  it('nunca usadas: sin contador ni «Me lo puse» en el diario', () => {
    const esperado = garments.filter((g) => g.wears === 0 && !total.has(g.id)).map((g) => g.id);
    expect(r.nuncaUsadas.map((g) => g.id).sort()).toEqual(esperado.sort());
  });

  it('por categoría: las sumas cuadran con las prendas', () => {
    const prendas = r.porCategoria.reduce((s, f) => s + Number(/(\d+) prendas?/.exec(f.texto)![1]), 0);
    expect(prendas).toBe(garments.length);
    const usos = garments.reduce((s, g) => s + Math.max(g.wears, total.get(g.id) ?? 0), 0);
    expect(r.porCategoria.reduce((s, f) => s + f.valor, 0)).toBe(usos);
  });

  it('favoritos más repetidos: solo favoritos y con sus usos del diario', () => {
    for (const f of r.favoritosRepetidos) {
      expect(outfits.find((o) => o.id === f.id)!.favorite).toBe(true);
      expect(f.valor).toBe(puestos.filter((w) => w.outfitId === f.id).length);
    }
  });
});
