// Ganancia de los básicos de «Qué me falta» con datos semilla: outfits nuevos con nota ≥ 0,7 que
// solo existen gracias al básico, con penalización si duplica un neutro que ya tienes.
import { describe, expect, it } from 'vitest';
import { BASICOS } from '../../../src/engine/basics';
import { queMeFalta, textoNuevos } from '../../../src/engine/missing';
import { crearCalculadora } from '../../../src/features/stats/falta';
import { aMotor } from '../../../src/features/stats/resumen';
import { armarioSintetico, colorDe, prenda } from '../engine/helpers';
import { aGarment, HOY } from './semilla';

const base = () => [
  prenda({ id: 't1', slot: 'top', color: 'blanco' }),
  prenda({ id: 't2', slot: 'top', sub: 'jersey', color: 'gris', warmth: 3 }),
  prenda({ id: 'b1', slot: 'bottom', sub: 'vaquero', color: 'denim', warmth: 3 }),
  prenda({ id: 's1', slot: 'shoes', color: 'blanco' }),
  prenda({ id: 's2', slot: 'shoes', sub: 'botín', color: 'marrón', formality: 3 }),
];
const pantalon = (color: string, neutral = true) =>
  prenda({ id: 'p', slot: 'bottom', sub: 'pantalón', color, neutral, formality: 3, warmth: 3 });
const ganancia = (garments: ReturnType<typeof base>, id: string) =>
  queMeFalta(garments, HOY).todas.find((s) => s.id === id)?.nuevos ?? 0;

describe('ganancia de un básico', () => {
  it('duplicar un neutro que ya tienes (mismo hueco y color, otro tipo) vale la mitad', () => {
    const conMarengo = ganancia([...base(), pantalon('gris marengo')], 'basico-falda-midi');
    const conOliva = ganancia([...base(), pantalon('verde oliva', false)], 'basico-falda-midi');
    const conNegro = ganancia([...base(), pantalon('negro')], 'basico-falda-midi');
    expect(conMarengo).toBeGreaterThan(1);
    // La falda negra nunca coincide en un outfit con el otro pantalón: sin penalización contaría igual.
    expect(conOliva).toBe(conMarengo);
    expect(conNegro).toBe(Math.floor(conMarengo / 2));
  });

  it('lo que ya tienes (mismo tipo y color) no se sugiere', () => {
    const conCamisa = [...base(), prenda({ id: 'cb', slot: 'top', sub: 'camisa', color: 'blanco', formality: 4 })];
    expect(queMeFalta(conCamisa, HOY).todas.map((s) => s.id)).not.toContain('basico-camisa-blanca');
  });

  describe.each([3, 17, 42])('armario semilla %i', (seed) => {
    const garments = armarioSintetico(seed);
    const f = queMeFalta(garments, HOY);

    it('top 3 de mayor a menor, con cifra positiva y el texto «Una camisa blanca: 14 outfits nuevos»', () => {
      expect(f.top.length).toBeGreaterThan(0);
      expect(f.top.length).toBeLessThanOrEqual(3);
      expect(f.top).toEqual(f.todas.slice(0, 3));
      for (let i = 1; i < f.todas.length; i++) expect(f.todas[i - 1].nuevos).toBeGreaterThanOrEqual(f.todas[i].nuevos);
      for (const s of f.top) {
        expect(s.nuevos).toBeGreaterThan(0);
        const b = BASICOS.find((x) => x.id === s.id)!;
        expect(s.texto).toBe(`${b.etiqueta}: ${textoNuevos(s.nuevos)}`);
      }
    });

    it('los outfits nuevos solo existen gracias al básico: una vez lo tienes, deja de sugerirse', () => {
      const [mejor] = f.top;
      const b = BASICOS.find((x) => x.id === mejor.id)!;
      const conElBasico = [...garments, { ...b.prenda, id: 'ya-lo-tengo' }];
      expect(queMeFalta(conElBasico, HOY).todas.map((s) => s.id)).not.toContain(mejor.id);
    });
  });
});

describe('cálculo memoizado (lo que usa la pantalla)', () => {
  const garments = armarioSintetico(17).map(aGarment);
  const contar = () => {
    const llamadas: number[] = [];
    const calc = crearCalculadora(async (gs, now) => {
      llamadas.push(gs.length);
      return queMeFalta(gs, now);
    });
    return { calc, llamadas };
  };

  it('da lo mismo que el motor directamente', async () => {
    const { calc } = contar();
    expect(await calc.calcular(garments, HOY)).toEqual(queMeFalta(garments.map(aMotor), HOY));
  });

  it('las prendas viajan al worker sin fotos', () => {
    const m = aMotor(garments[0]) as Record<string, unknown>;
    expect(m.photo).toBeUndefined();
    expect(m.cutout).toBeUndefined();
    expect(() => structuredClone(m)).not.toThrow();
  });

  it('apuntar usos, cambiar favoritas o la foto no recalcula; cambiar un atributo sí', async () => {
    const { calc, llamadas } = contar();
    await calc.calcular(garments, HOY);
    const usadas = garments.map((g, i) => ({ ...g, wears: g.wears + i, lastWorn: HOY, favorite: !g.favorite, photo: new Blob(['x']) }));
    await calc.calcular(usadas, HOY);
    await calc.calcular(garments, '2026-01-02'); // mismo año
    expect(llamadas).toHaveLength(1);

    const recoloreada = garments.map((g, i) => (i === 0 ? { ...g, colors: [colorDe('rojo')] } : g));
    await calc.calcular(recoloreada, HOY);
    await calc.calcular(garments.slice(1), HOY);
    expect(llamadas).toHaveLength(3);
  });

  it('dos pantallas que piden a la vez comparten el mismo cálculo', async () => {
    const { calc, llamadas } = contar();
    const [a, b] = await Promise.all([calc.calcular(garments, HOY), calc.calcular(garments, HOY)]);
    expect(a).toBe(b);
    expect(llamadas).toHaveLength(1);
  });

  it('un fallo no se guarda: el siguiente intento vuelve a calcular', async () => {
    let veces = 0;
    const calc = crearCalculadora(async (gs, now) => {
      veces += 1;
      if (veces === 1) throw new Error('worker caído');
      return queMeFalta(gs, now);
    });
    await expect(calc.calcular(garments, HOY)).rejects.toThrow('worker caído');
    await expect(calc.calcular(garments, HOY)).resolves.toBeDefined();
    expect(veces).toBe(2);
  });
});
