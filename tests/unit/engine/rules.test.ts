// Restricciones duras (PLAN §6.1): cada regla con un caso que la rompe y otro que la cumple.
import { describe, expect, it } from 'vitest';
import { generate, validateOutfit } from '../../../src/engine/generate';
import type { EngineGarment, EngineContext, RuleCode, Weather } from '../../../src/engine/types';
import { colorDe, ctx, HOY, isoMenos, prenda, TIEMPO_TEMPLADO } from './helpers';

/** Base válida con tiempo templado: camiseta + vaquero + zapatillas. */
function base(over: Partial<Record<'top' | 'bottom' | 'shoes', Partial<EngineGarment>>> = {}): EngineGarment[] {
  return [
    prenda({ id: 't', slot: 'top', color: 'blanco', ...over.top }),
    prenda({ id: 'b', slot: 'bottom', color: 'denim', warmth: 3, ...over.bottom }),
    prenda({ id: 's', slot: 'shoes', color: 'blanco', ...over.shoes }),
  ];
}

function comprobar(prendas: EngineGarment[], c: EngineContext = ctx()): RuleCode[] {
  return validateOutfit(prendas, prendas.map((p) => p.id), c).violations;
}
const tiempo = (apparentMax: number, apparentMin: number): EngineContext => ctx({ weather: { apparentMax, apparentMin } });

describe('base del outfit', () => {
  it('top + bottom + calzado es válido; con vestido, también', () => {
    expect(comprobar(base())).toEqual([]);
    expect(comprobar([prenda({ id: 'v', slot: 'onepiece', warmth: 2 }), prenda({ id: 's', slot: 'shoes' })])).toEqual([]);
  });
  it('sin calzado, sin arriba o sin abajo no vale', () => {
    expect(comprobar(base().filter((p) => p.slot !== 'shoes'))).toContain('base');
    expect(comprobar(base().filter((p) => p.slot !== 'top'))).toContain('base');
    expect(comprobar(base().filter((p) => p.slot !== 'bottom'))).toContain('base');
  });
  it('un vestido no se mezcla con arriba o abajo, y no hay dos prendas en el mismo hueco', () => {
    expect(comprobar([...base(), prenda({ id: 'v', slot: 'onepiece' })])).toContain('base');
    expect(comprobar([...base(), prenda({ id: 't2', slot: 'top' })])).toContain('base');
  });
  it('un id que no existe invalida el outfit', () => {
    expect(validateOutfit(base(), ['t', 'b', 'fantasma'], ctx()).valid).toBe(false);
  });
});

describe('abrigo según el tiempo', () => {
  const abrigo = (warmth: 1 | 2 | 3 | 4 | 5) => prenda({ id: 'o', slot: 'outer', warmth });
  it('obligatorio si la aparente máxima es menor de 15', () => {
    expect(comprobar(base(), tiempo(14.9, 12))).toContain('outerRequired');
    expect(comprobar([...base(), abrigo(3)], tiempo(14.9, 12))).not.toContain('outerRequired');
  });
  it('en el límite (15) ya no es obligatorio', () => {
    expect(comprobar(base(), tiempo(15, 12))).not.toContain('outerRequired');
  });
  it('con 20 o más solo cabe un abrigo ligero (warmth ≤ 2)', () => {
    expect(comprobar([...base(), abrigo(3)], tiempo(20, 14))).toContain('outerTooWarm');
    expect(comprobar([...base(), abrigo(2)], tiempo(20, 14))).not.toContain('outerTooWarm');
    expect(comprobar([...base(), abrigo(3)], tiempo(19.9, 14))).not.toContain('outerTooWarm');
  });
  it('sin datos del tiempo no hay reglas de abrigo', () => {
    expect(comprobar(base(), ctx({ weather: null }))).toEqual([]);
    expect(comprobar([...base(), abrigo(5)], ctx({ weather: null }))).toEqual([]);
  });
  it('los umbrales se pueden cambiar desde Ajustes', () => {
    const c = ctx({ weather: { apparentMax: 17, apparentMin: 12 }, temperature: { outerRequiredBelow: 18 } });
    expect(comprobar(base(), c)).toContain('outerRequired');
  });
});

describe('frío', () => {
  it('con aparente mínima < 10, warmth(top) + warmth(abrigo) ≥ 5', () => {
    const frio = tiempo(16, 9.9);
    expect(comprobar([...base({ top: { warmth: 2 } }), prenda({ id: 'o', slot: 'outer', warmth: 2 })], frio)).toContain('cold');
    expect(comprobar([...base({ top: { warmth: 3 } }), prenda({ id: 'o', slot: 'outer', warmth: 2 })], frio)).not.toContain('cold');
  });
  it('con exactamente 10 no cuenta como frío', () => {
    expect(comprobar([...base({ top: { warmth: 1 } }), prenda({ id: 'o', slot: 'outer', warmth: 1 })], tiempo(16, 10))).not.toContain('cold');
  });
  it('un vestido hace de arriba', () => {
    const v = (warmth: 1 | 2 | 3 | 4 | 5) => [prenda({ id: 'v', slot: 'onepiece', warmth }), prenda({ id: 's', slot: 'shoes' }), prenda({ id: 'o', slot: 'outer', warmth: 2 })];
    expect(comprobar(v(2), tiempo(16, 5))).toContain('cold');
    expect(comprobar(v(3), tiempo(16, 5))).not.toContain('cold');
  });
  it('sin abrigo y con frío de verdad, tampoco vale (arriba solo suma menos de 5)', () => {
    expect(comprobar(base({ top: { warmth: 4 } }), tiempo(16, 5))).toContain('cold');
    expect(comprobar(base({ top: { warmth: 5 } }), tiempo(16, 5))).not.toContain('cold');
  });
});

describe('temporada', () => {
  it('una prenda de otra estación queda fuera; sin temporadas vale todo el año', () => {
    expect(comprobar(base({ top: { seasons: ['verano'] } }))).toContain('season');
    expect(comprobar(base({ top: { seasons: ['primavera', 'otoño'] } }))).toEqual([]);
    expect(comprobar(base({ top: { seasons: [] } }))).toEqual([]);
  });
  it('también cuenta para calzado, bolso y accesorio', () => {
    expect(comprobar([...base(), prenda({ id: 'bag', slot: 'bag', seasons: ['invierno'] })])).toContain('season');
    expect(comprobar([...base(), prenda({ id: 'acc', slot: 'acc', seasons: ['invierno'] })])).toContain('season');
    expect(comprobar(base({ shoes: { seasons: ['invierno'] } }))).toContain('season');
  });
  it('la estación sale de la fecha (hemisferio norte) y se puede forzar', () => {
    const invernal = base({ top: { seasons: ['invierno'] }, bottom: { seasons: ['invierno'] }, shoes: { seasons: ['invierno'] } });
    expect(comprobar(invernal, ctx({ now: '2026-12-21' }))).not.toContain('season');
    expect(comprobar(invernal, ctx({ now: '2026-07-01' }))).toContain('season');
    expect(comprobar(invernal, ctx({ now: '2026-07-01', season: 'invierno' }))).not.toContain('season');
  });
});

describe('formalidad', () => {
  it('la diferencia entre la más y la menos formal es 2 como mucho', () => {
    expect(comprobar(base({ top: { formality: 2 }, bottom: { formality: 4 }, shoes: { formality: 3 } }))).toEqual([]);
    expect(comprobar(base({ top: { formality: 2 }, bottom: { formality: 5 } }))).toContain('formality');
    expect(comprobar(base({ top: { formality: 1 }, shoes: { formality: 4 } }))).toContain('formality');
  });
  it('el accesorio no cuenta', () => {
    expect(comprobar([...base(), prenda({ id: 'a', slot: 'acc', formality: 5 })])).toEqual([]);
  });
  it('el bolso sí cuenta', () => {
    expect(comprobar([...base(), prenda({ id: 'bg', slot: 'bag', formality: 5 })])).toContain('formality');
  });
});

describe('estampados', () => {
  const est = (id: string, slot: EngineGarment['slot'], patternScale: 1 | 2 | 3, pattern: EngineGarment['pattern'] = 'rayas') =>
    prenda({ id, slot, color: 'blanco', pattern, patternScale });
  it('como mucho 2 prendas no lisas', () => {
    expect(comprobar([est('t', 'top', 1), est('b', 'bottom', 2, 'cuadros'), prenda({ id: 's', slot: 'shoes' })])).toEqual([]);
    expect(comprobar([est('t', 'top', 1), est('b', 'bottom', 1, 'cuadros'), est('s', 'shoes', 1, 'topos')])).toContain('patternCount');
  });
  it('como mucho 1 con escala 3', () => {
    expect(comprobar([est('t', 'top', 3), est('b', 'bottom', 2, 'cuadros'), prenda({ id: 's', slot: 'shoes' })])).toEqual([]);
    expect(comprobar([est('t', 'top', 3), est('b', 'bottom', 3, 'cuadros'), prenda({ id: 's', slot: 'shoes' })])).toContain('patternScale');
  });
  it('una prenda lisa no es un estampado aunque traiga escala 3', () => {
    const lisa3 = [est('t', 'top', 3, 'liso'), est('b', 'bottom', 3, 'rayas'), prenda({ id: 's', slot: 'shoes' })];
    expect(comprobar(lisa3)).toEqual([]);
  });
});

describe('colores', () => {
  it('como mucho 1 cromático fuerte distinto', () => {
    expect(comprobar(base({ top: {}, bottom: {} }).map((p) => (p.id === 't' ? { ...p, colors: [colorDe('rojo')] } : p)))).toEqual([]);
    const dosFuertes = [prenda({ id: 't', slot: 'top', color: 'rojo' }), prenda({ id: 'b', slot: 'bottom', color: 'azul', warmth: 3 }), prenda({ id: 's', slot: 'shoes' })];
    expect(comprobar(dosFuertes)).toContain('strongColors');
    const mismo = [prenda({ id: 't', slot: 'top', color: 'rojo' }), prenda({ id: 'b', slot: 'bottom', color: 'negro', warmth: 3 }), prenda({ id: 's', slot: 'shoes', color: 'rojo' })];
    expect(comprobar(mismo)).not.toContain('strongColors');
  });
  it('mostaza + naranja son dos fuertes distintos', () => {
    const p = [prenda({ id: 't', slot: 'top', color: 'mostaza' }), prenda({ id: 'b', slot: 'bottom', color: 'naranja', warmth: 3 }), prenda({ id: 's', slot: 'shoes' })];
    expect(comprobar(p)).toContain('strongColors');
  });
  it('dos cromáticos suaves (celeste + lila) no son "fuertes"', () => {
    const p = [prenda({ id: 't', slot: 'top', color: 'celeste' }), prenda({ id: 'b', slot: 'bottom', color: 'lila', warmth: 3 }), prenda({ id: 's', slot: 'shoes' })];
    expect(comprobar(p)).toEqual([]);
  });
  it('el camel y el denim son neutros: no cuentan como fuertes', () => {
    const p = [prenda({ id: 't', slot: 'top', color: 'camel' }), prenda({ id: 'b', slot: 'bottom', color: 'denim', warmth: 3 }), prenda({ id: 's', slot: 'shoes', color: 'rojo' })];
    expect(comprobar(p)).toEqual([]);
  });
  it('rojo con verde, nunca, en cualquier tono', () => {
    for (const rojo of ['rojo', 'burdeos']) {
      for (const verde of ['verde salvia', 'verde oliva', 'verde botella']) {
        const p = [prenda({ id: 't', slot: 'top', color: rojo }), prenda({ id: 'b', slot: 'bottom', color: verde, warmth: 3 }), prenda({ id: 's', slot: 'shoes' })];
        expect(comprobar(p), `${rojo} + ${verde}`).toContain('redGreen');
      }
    }
  });
  it('rojo con verde en la misma prenda (floral) también cuenta', () => {
    const floral = prenda({ id: 'v', slot: 'onepiece', color: ['rojo', 'verde oliva'], pattern: 'floral' });
    expect(comprobar([floral, prenda({ id: 's', slot: 'shoes' })])).toContain('redGreen');
  });
  it('un verde sin rojo, o un rojo sin verde, valen', () => {
    const p = [prenda({ id: 't', slot: 'top', color: 'verde botella' }), prenda({ id: 'b', slot: 'bottom', color: 'negro', warmth: 3 }), prenda({ id: 's', slot: 'shoes' })];
    expect(comprobar(p)).toEqual([]);
  });
  it('rojo con un rosa a menos de ΔE00 20 está prohibido; con el rosa de la paleta (ΔE ≈ 27) no', () => {
    const cerca = [
      prenda({ id: 't', slot: 'top', color: 'rojo' }),
      { ...prenda({ id: 'b', slot: 'bottom', warmth: 3 }), colors: [{ ...colorDe('rosa'), lab: colorDe('rojo').lab.map((v, i) => (i === 0 ? v + 3 : v)) as [number, number, number] }] },
      prenda({ id: 's', slot: 'shoes' }),
    ];
    expect(comprobar(cerca)).toContain('redPink');
    const rosaPaleta = [prenda({ id: 't', slot: 'top', color: 'rojo' }), prenda({ id: 'b', slot: 'bottom', color: 'rosa palo', warmth: 3 }), prenda({ id: 's', slot: 'shoes' })];
    expect(comprobar(rosaPaleta)).not.toContain('redPink');
  });
  it('un color con poco peso en la prenda (< 15 %) no cuenta', () => {
    const casiVerde = { ...prenda({ id: 'b', slot: 'bottom', warmth: 3 }), colors: [{ ...colorDe('negro'), share: 0.9 }, { ...colorDe('verde oliva'), share: 0.1 }] };
    expect(comprobar([prenda({ id: 't', slot: 'top', color: 'rojo' }), casiVerde, prenda({ id: 's', slot: 'shoes' })])).toEqual([]);
  });
});

describe('uso reciente, ancla y huecos fijados', () => {
  const closet = [
    prenda({ id: 't1', slot: 'top', color: 'blanco', lastWorn: isoMenos(HOY, 1) }),
    prenda({ id: 't2', slot: 'top', color: 'negro', lastWorn: isoMenos(HOY, 2) }),
    prenda({ id: 't3', slot: 'top', color: 'crudo', lastWorn: isoMenos(HOY, 3) }),
    prenda({ id: 'b1', slot: 'bottom', color: 'denim', warmth: 3 }),
    prenda({ id: 's1', slot: 'shoes', color: 'blanco', lastWorn: isoMenos(HOY, 0) }),
  ];
  it('las prendas principales usadas hace menos de 3 días no salen; las de 3 o más sí', () => {
    const ids = generate(closet, { mode: 'today' }, ctx()).outfits.flatMap((o) => Object.values(o.items));
    expect(ids).not.toContain('t1');
    expect(ids).not.toContain('t2');
    expect(ids).toContain('t3');
  });
  it('el calzado usado hoy no se excluye (solo top, bottom y vestido)', () => {
    const ids = generate(closet, { mode: 'today' }, ctx()).outfits.flatMap((o) => Object.values(o.items));
    expect(ids).toContain('s1');
  });
  it('el ancla se salta la regla de uso reciente', () => {
    const r = generate(closet, { mode: 'anchor', anchorId: 't1' }, ctx());
    expect(r.outfits.length).toBeGreaterThan(0);
    for (const o of r.outfits) expect(Object.values(o.items)).toContain('t1');
  });
  it('un vestido usado ayer tampoco sale', () => {
    const c = [prenda({ id: 'v', slot: 'onepiece', lastWorn: isoMenos(HOY, 1) }), prenda({ id: 's', slot: 'shoes' })];
    expect(generate(c, { mode: 'today' }, ctx()).outfits).toHaveLength(0);
  });
  it('lo que fijas a mano en completar tampoco se descarta por reciente', () => {
    const r = generate(closet, { mode: 'complete', partial: { top: 't1' } }, ctx());
    expect(r.outfits.length).toBeGreaterThan(0);
    for (const o of r.outfits) expect(o.items.top).toBe('t1');
  });
  it('validateOutfit ignora el uso reciente salvo que se pida', () => {
    expect(validateOutfit(closet, ['t1', 'b1', 's1'], ctx()).valid).toBe(true);
    expect(validateOutfit(closet, ['t1', 'b1', 's1'], ctx(), { recent: true }).violations).toContain('recent');
  });
});

describe('garantías de generate', () => {
  const tiempos: Weather[] = [{ apparentMax: 6, apparentMin: 0 }, TIEMPO_TEMPLADO, { apparentMax: 33, apparentMin: 22 }];
  it('nunca devuelve un outfit que rompa una regla dura (armario con casos mezclados)', () => {
    const g = [
      prenda({ id: 't-rojo', slot: 'top', color: 'rojo', warmth: 3 }),
      prenda({ id: 't-verde', slot: 'top', color: 'verde salvia', warmth: 3 }),
      prenda({ id: 't-bco', slot: 'top', color: 'blanco', warmth: 4 }),
      prenda({ id: 'b-neg', slot: 'bottom', color: 'negro', warmth: 3 }),
      prenda({ id: 'b-azul', slot: 'bottom', color: 'azul', warmth: 3 }),
      prenda({ id: 's-neg', slot: 'shoes', color: 'negro' }),
      prenda({ id: 'o-1', slot: 'outer', color: 'camel', warmth: 4 }),
      prenda({ id: 'o-2', slot: 'outer', color: 'beige', warmth: 2 }),
    ];
    for (const w of tiempos) {
      const r = generate(g, { mode: 'today' }, ctx({ weather: w }));
      for (const o of r.outfits) {
        const ids = Object.values(o.items) as string[];
        expect(validateOutfit(g, ids, ctx({ weather: w }), { recent: true }), `${ids.join('+')} con ${JSON.stringify(w)}`).toEqual({ valid: true, violations: [] });
      }
    }
  });
});
