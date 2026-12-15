// Ayuda de color de Crear: frases a partir de lo que calcula el motor, siempre con el nombre del color.
import { describe, expect, it } from 'vitest';
import { hexToLab } from '../../../src/engine/color';
import { paresConfundibles, validateOutfit } from '../../../src/engine';
import type { EngineGarment, Slot } from '../../../src/engine/types';
import { ayudaDeColor } from '../../../src/features/builder/ayudaColor';
import { armarioSintetico, HOY, prenda } from '../engine/helpers';

const conjunto = (arriba: string | string[], abajo: string | string[], calzado: string | string[] = 'negro', extra: EngineGarment[] = []) => [
  prenda({ id: 't', slot: 'top', color: arriba }),
  prenda({ id: 'b', slot: 'bottom', color: abajo }),
  prenda({ id: 's', slot: 'shoes', color: calzado }),
  ...extra,
];

const textos = (g: EngineGarment[]) => ayudaDeColor(g, HOY).map((c) => c.texto);
const claves = (g: EngineGarment[]) => ayudaDeColor(g, HOY).map((c) => c.clave);

describe('ayuda de color', () => {
  it('sin prendas, invita a elegir', () => {
    expect(ayudaDeColor([], HOY)).toEqual([{ clave: 'vacio', tono: 'info', texto: 'Elige prendas y te digo si los colores combinan.' }]);
  });

  it('con una sola prenda aún no juzga', () => {
    const r = ayudaDeColor([prenda({ id: 't', slot: 'top', color: 'rojo' })], HOY);
    expect(r).toHaveLength(1);
    expect(r[0].tono).toBe('info');
  });

  it('"Rojo con neutros: combina bien"', () => {
    expect(ayudaDeColor(conjunto('rojo', 'negro'), HOY)).toEqual([{ clave: 'unColor', tono: 'ok', texto: 'Rojo con neutros: combina bien' }]);
  });

  it('"Rojo y verde oliva juntos: suele chocar", sin veredicto positivo', () => {
    const r = ayudaDeColor(conjunto('rojo', 'negro', 'negro', [prenda({ id: 'a', slot: 'acc', color: 'verde oliva' })]), HOY);
    expect(r[0]).toEqual({ clave: 'rojoVerde', tono: 'aviso', texto: 'Rojo y verde oliva juntos: suele chocar' });
    expect(r.some((c) => c.tono === 'ok')).toBe(false);
  });

  it('nombra todos los rojos y verdes que chocan', () => {
    const g = conjunto('rojo', 'verde botella', 'negro', [prenda({ id: 'a', slot: 'acc', color: ['burdeos', 'verde salvia'] })]);
    expect(textos(g)[0]).toBe('Rojo, burdeos, verde botella y verde salvia juntos: suele chocar');
  });

  it('rojo con un rosa parecido: avisa de que se parecen demasiado', () => {
    const rosaRojizo = { name: 'rosa', lab: hexToLab('#C04A5C'), share: 1 };
    const g = [...conjunto('rojo', 'negro'), { ...prenda({ id: 'a', slot: 'acc' }), colors: [rosaRojizo] }];
    expect(validateOutfit(g, g.map((x) => x.id), { now: HOY }).violations).toContain('redPink');
    expect(textos(g)).toContain('Rojo y rosa: se parecen demasiado y chocan');
  });

  it('dos colores fuertes a la vez: "Naranja y azul a la vez: demasiado color fuerte"', () => {
    expect(textos(conjunto('naranja', 'azul'))).toContain('Naranja y azul a la vez: demasiado color fuerte');
  });

  it('solo neutros', () => {
    expect(textos(conjunto('blanco', 'denim', 'blanco'))).toEqual(['Solo neutros: combinan bien']);
  });

  it('trío clásico', () => {
    expect(textos(conjunto('azul marino', 'blanco', 'rojo'))).toEqual(['Azul marino, blanco y rojo: un clásico que combina']);
  });

  it('pareja armónica de la misma temperatura (y que ella puede confundir)', () => {
    expect(textos(conjunto('celeste', 'lila', 'blanco'))).toEqual([
      'Celeste y lila, los dos fríos: combinan bien',
      'Celeste y lila: aunque te parezcan el mismo tono, se ven como colores distintos',
    ]);
  });

  it('todo de un mismo color', () => {
    expect(textos(conjunto('rojo', 'rojo', 'rojo'))).toEqual(['Todo en rojo: combina bien']);
  });

  it('tres colores o más: demasiados a la vez', () => {
    const r = ayudaDeColor(conjunto('celeste', 'lila', 'rosa palo'), HOY);
    expect(r[0]).toEqual({ clave: 'muchos', tono: 'aviso', texto: 'Celeste, lila y rosa palo a la vez: demasiados colores' });
  });

  it('avisa de los pares que ella puede confundir y el resto ve distintos', () => {
    const [a, b] = paresConfundibles()[0];
    const r = ayudaDeColor(conjunto(a, 'negro', 'negro', [prenda({ id: 'a', slot: 'acc', color: b })]), HOY);
    const info = r.find((c) => c.clave.startsWith('confundibles'));
    expect(info?.tono).toBe('info');
    expect(info?.texto.toLowerCase()).toContain(a);
    expect(info?.texto).toContain(b);
  });

  it('cada consejo dice el color en texto (nunca solo color) y es una frase corta', () => {
    const colores = ['rojo', 'verde oliva', 'celeste', 'lila', 'mostaza', 'negro', 'blanco', 'naranja', 'azul'];
    for (const x of colores) {
      for (const y of colores) {
        for (const c of ayudaDeColor(conjunto(x, y), HOY)) {
          expect(['ok', 'aviso', 'info']).toContain(c.tono);
          expect(c.texto.length).toBeGreaterThan(10);
          expect(c.texto).not.toMatch(/[!¡]/);
          if (c.clave !== 'neutros') {
            const nombrados = [x, y].filter((n) => c.texto.toLowerCase().includes(n));
            expect(nombrados.length, c.texto).toBeGreaterThan(0);
          }
        }
      }
    }
  });

  it('usa las reglas del motor: avisa de rojo y verde exactamente cuando el motor lo prohíbe', () => {
    const armario = [
      ...armarioSintetico(7),
      prenda({ id: 'rojo', slot: 'top', color: 'rojo' }),
      prenda({ id: 'oliva', slot: 'acc', color: 'verde oliva' }),
    ];
    const por = (s: Slot) => armario.filter((g) => g.slot === s);
    let casos = 0;
    let choques = 0;
    for (const top of por('top')) {
      for (const bottom of por('bottom')) {
        for (const acc of por('acc')) {
          const g = [top, bottom, por('shoes')[0], acc];
          const motor = validateOutfit(g, g.map((x) => x.id), { now: HOY }).violations;
          const ayuda = claves(g);
          expect(ayuda.includes('rojoVerde'), `${g.map((x) => x.colors.map((c) => c.name)).join(' | ')}`).toBe(motor.includes('redGreen'));
          expect(ayuda.includes('fuertes')).toBe(motor.includes('strongColors'));
          if (motor.includes('redGreen')) choques += 1;
          casos += 1;
        }
      }
    }
    expect(casos).toBeGreaterThan(100);
    expect(choques).toBeGreaterThan(0);
  });
});
