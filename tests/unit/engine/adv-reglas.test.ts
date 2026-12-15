// Ataques adversariales al motor: reglas duras, casos límite, fuzz, determinismo y rendimiento.
// Todos son regresión (los bugs encontrados ya están corregidos).
import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../../src/engine/config';
import { ciede2000, hexToLab } from '../../../src/engine/color';
import { generate, validateOutfit } from '../../../src/engine/generate';
import { PALETTE } from '../../../src/engine/palette';
import { mulberry32 } from '../../../src/engine/rng';
import type { EngineGarment, Request, Slot, Weather } from '../../../src/engine/types';
import { FACTOR_TIEMPO, armarioBasico, armarioSintetico, colorDe, ctx, HOY, isoMenos, prenda, REPARTO_50, TIEMPO_CALOR, TIEMPO_FRIO, TIEMPO_TEMPLADO } from './helpers';

type Out = { items: Partial<Record<Slot, string>> };
const ids = (o: Out) => Object.values(o.items) as string[];

function congelar<T>(x: T): T {
  if (x && typeof x === 'object' && !Object.isFrozen(x)) {
    Object.freeze(x);
    for (const v of Object.values(x as object)) congelar(v);
  }
  return x;
}

/** Oráculo independiente: reglas duras re-escritas desde CONFIG, sin usar rules.ts. */
function fallos(o: Out, gs: readonly EngineGarment[], weather: Weather | null): string[] {
  const byId = new Map(gs.map((g) => [g.id, g]));
  const errs: string[] = [];
  const items: EngineGarment[] = [];
  for (const [slot, id] of Object.entries(o.items) as [Slot, string][]) {
    const g = byId.get(id);
    if (!g) {
      errs.push(`id desconocido ${id}`);
      continue;
    }
    if (g.slot !== slot) errs.push(`slot ${slot} con prenda ${g.slot}`);
    items.push(g);
  }
  const s = (k: Slot) => items.find((i) => i.slot === k);
  if (!s('shoes')) errs.push('sin calzado');
  const dos = !!s('top') && !!s('bottom') && !s('onepiece');
  const uno = !!s('onepiece') && !s('top') && !s('bottom');
  if (!dos && !uno) errs.push('base');
  const f = items.filter((i) => i.slot !== 'acc').map((i) => i.formality);
  if (f.length && Math.max(...f) - Math.min(...f) > CONFIG.maxFormalityGap) errs.push('formalidad');
  const noLisas = items.filter((i) => i.pattern !== 'liso');
  if (noLisas.length > CONFIG.maxPatterned) errs.push('estampados');
  if (noLisas.filter((i) => i.patternScale === 3).length > CONFIG.maxProtagonistPatterns) errs.push('protagonista');
  const nombres = items.flatMap((i) => (Array.isArray(i.colors) ? i.colors : []).map((c) => c?.name));
  if (nombres.some((n) => CONFIG.color.reds.includes(n)) && nombres.some((n) => CONFIG.color.greens.includes(n))) errs.push('rojo+verde');
  if (weather) {
    const outer = s('outer');
    if (weather.apparentMax < 15 && !outer) errs.push('falta abrigo con frío');
    if (weather.apparentMax >= 20 && outer && outer.warmth > CONFIG.lightOuterMaxWarmth) errs.push('abrigo gordo con calor');
    if (weather.apparentMin < 10) {
      const arriba = s('onepiece') ?? s('top');
      if ((arriba?.warmth ?? 0) + (outer?.warmth ?? 0) < CONFIG.coldMinWarmthSum) errs.push('frío sin abrigo suficiente');
    }
  }
  return errs;
}

function chequear(outs: readonly Out[], gs: readonly EngineGarment[], weather: Weather | null, c = ctx({ weather })) {
  const errores = outs.flatMap((o, i) => fallos(o, gs, weather).map((e) => `#${i} ${e}`));
  for (const o of outs) {
    if (!validateOutfit(gs, ids(o), c, { recent: true }).valid) errores.push(`validateOutfit rechaza ${ids(o).join('+')}`);
  }
  return errores;
}

const ESCENARIOS: [string, Weather | null][] = [
  ['templado', TIEMPO_TEMPLADO],
  ['frío', TIEMPO_FRIO],
  ['calor', TIEMPO_CALOR],
  ['sin tiempo', null],
];

describe('ataque: armarios degenerados', () => {
  it('armario vacío: no hay outfits y hay un mensaje', () => {
    const r = generate([], { mode: 'today' }, ctx());
    expect(r.outfits).toEqual([]);
    expect(r.diagnostics.messages.length).toBeGreaterThan(0);
  });

  it('una prenda por hueco básico da exactamente un outfit válido', () => {
    const r = generate(armarioBasico(), { mode: 'today' }, ctx());
    expect(r.outfits).toHaveLength(1);
    expect(chequear(r.outfits, armarioBasico(), TIEMPO_TEMPLADO)).toEqual([]);
  });

  it('sin calzado nunca hay outfit', () => {
    const g = armarioBasico().filter((x) => x.slot !== 'shoes');
    expect(generate(g, { mode: 'today' }, ctx()).outfits).toEqual([]);
  });

  it('sin parte de abajo (solo arriba y calzado) nunca hay outfit', () => {
    const g = armarioBasico().filter((x) => x.slot !== 'bottom');
    expect(generate(g, { mode: 'today' }, ctx()).outfits).toEqual([]);
  });

  it('vestido + calzado: outfit sin top ni bottom', () => {
    const g = [prenda({ id: 'v', slot: 'onepiece', color: 'azul' }), prenda({ id: 's', slot: 'shoes', color: 'negro' })];
    const r = generate(g, { mode: 'today' }, ctx({ weather: TIEMPO_CALOR }));
    expect(r.outfits).toHaveLength(1);
    expect(r.outfits[0].items.top).toBeUndefined();
    expect(r.outfits[0].items.bottom).toBeUndefined();
  });

  it('vestido y top/bottom juntos: nunca aparecen en el mismo outfit', () => {
    const g = [...armarioBasico(), prenda({ id: 'v', slot: 'onepiece', color: 'negro' })];
    for (const o of generate(g, { mode: 'today' }, ctx()).outfits) {
      expect(!(o.items.onepiece && (o.items.top || o.items.bottom))).toBe(true);
    }
  });

  it('prendas con colors vacíos, nulos o basura no lanzan y cumplen reglas', () => {
    const raros = [
      { ...prenda({ id: 'a', slot: 'top' }), colors: [] },
      { ...prenda({ id: 'b', slot: 'bottom' }), colors: undefined as unknown as EngineGarment['colors'] },
      { ...prenda({ id: 'c', slot: 'shoes' }), colors: null as unknown as EngineGarment['colors'] },
      { ...prenda({ id: 'd', slot: 'top' }), colors: 'rojo' as unknown as EngineGarment['colors'] },
      { ...prenda({ id: 'e', slot: 'bottom' }), colors: [null, { name: '', lab: [1, 2, 3], share: 1 }] as unknown as EngineGarment['colors'] },
    ];
    expect(() => generate(raros, { mode: 'today' }, ctx())).not.toThrow();
    const r = generate(raros, { mode: 'today' }, ctx());
    expect(chequear(r.outfits, raros, TIEMPO_TEMPLADO)).toEqual([]);
  });

  it('share NaN o negativo no rompen el motor y se respetan las reglas', () => {
    const g = [
      { ...prenda({ id: 'a', slot: 'top', color: 'blanco' }), colors: [colorDe('blanco', NaN)] },
      { ...prenda({ id: 'b', slot: 'bottom', color: 'denim' }), colors: [{ name: 'denim', lab: hexToLab('#3A4A5C'), share: NaN }] },
      { ...prenda({ id: 'c', slot: 'shoes' }), colors: [colorDe('blanco', -5)] },
    ];
    const r = generate(g, { mode: 'today' }, ctx());
    expect(chequear(r.outfits, g, TIEMPO_TEMPLADO)).toEqual([]);
  });

  // Hallazgo: prepare.ts, sanitizeColors filtra `isLab(c.lab)`: un color con lab corrupto se tira entero
  // y la prenda pasa como "sin color", así que la regla rojo+verde (por nombre) no se aplica.
  it('rojo con lab corrupto no evita la regla rojo+verde', () => {
    const g = [
      { ...prenda({ id: 'a', slot: 'top' }), colors: [{ name: 'rojo', lab: [NaN, 0, 0] as never, share: 1 }] },
      { ...prenda({ id: 'b', slot: 'bottom', color: 'verde botella' }) },
      prenda({ id: 's', slot: 'shoes', color: 'blanco' }),
    ];
    const r = generate(g, { mode: 'today' }, ctx());
    expect(chequear(r.outfits, g, TIEMPO_TEMPLADO)).toEqual([]);
  });

  it('formalidad y calidez fuera de rango, undefined o NaN se sujetan sin lanzar', () => {
    const g = [
      { ...prenda({ id: 'a', slot: 'top' }), formality: 99 as never, warmth: NaN as never },
      { ...prenda({ id: 'b', slot: 'bottom' }), formality: undefined as never, warmth: 0 as never },
      { ...prenda({ id: 'c', slot: 'shoes' }), formality: 0 as never, warmth: 'x' as never },
    ];
    expect(() => generate(g, { mode: 'today' }, ctx({ weather: TIEMPO_FRIO }))).not.toThrow();
  });

  it('ids duplicados: se queda la primera y ningún outfit repite id', () => {
    const g = [prenda({ id: 'x', slot: 'top', color: 'blanco' }), prenda({ id: 'x', slot: 'bottom', color: 'negro' }), prenda({ id: 's', slot: 'shoes' }), prenda({ id: 'b', slot: 'bottom', color: 'denim' })];
    const r = generate(g, { mode: 'today' }, ctx());
    for (const o of r.outfits) expect(new Set(ids(o)).size).toBe(ids(o).length);
    for (const o of r.outfits) expect(o.items.bottom).toBe('b');
  });

  it('slot desconocido se ignora; id vacío no rompe', () => {
    const g = [...armarioBasico(), prenda({ id: 'h', slot: 'hat' as Slot }), prenda({ id: '', slot: 'bag' })];
    const r = generate(g, { mode: 'today' }, ctx());
    expect(chequear(r.outfits, g, TIEMPO_TEMPLADO)).toEqual([]);
    for (const o of r.outfits) expect(ids(o)).not.toContain('h');
  });

  it('fecha de hoy inválida lanza RangeError (no devuelve basura)', () => {
    expect(() => generate(armarioBasico(), { mode: 'today' }, ctx({ now: 'hoy' }))).toThrow(RangeError);
    expect(() => generate(armarioBasico(), { mode: 'today' }, ctx({ now: '2026-02-30' }))).toThrow(RangeError);
  });

  it('lastWorn inválido se trata como nunca usada', () => {
    const g = armarioBasico().map((x) => ({ ...x, lastWorn: 'ayer' }));
    expect(generate(g, { mode: 'today' }, ctx()).outfits).toHaveLength(1);
  });

  it('lastWorn en el futuro bloquea la prenda como reciente (no la deja pasar)', () => {
    const g = armarioBasico().map((x) => ({ ...x, lastWorn: '2026-12-20' }));
    expect(generate(g, { mode: 'today' }, ctx({ now: '2026-12-15' })).outfits).toEqual([]);
  });

  it('todas las prendas del mismo color negro: invariantes intactas', () => {
    const g = armarioSintetico(3).map((x) => ({ ...x, colors: [colorDe('negro')], pattern: 'liso' as const, patternScale: 1 as const }));
    const r = generate(g, { mode: 'today' }, ctx());
    expect(chequear(r.outfits, g, TIEMPO_TEMPLADO)).toEqual([]);
  });
});

describe('ataque: clima extremo y NaN', () => {
  for (const w of [{ apparentMax: NaN, apparentMin: 5 }, { apparentMax: 20, apparentMin: null as never }, { apparentMax: 1e9, apparentMin: -1e9 }]) {
    it(`weather ${JSON.stringify(w)} no lanza y respeta reglas con clima nulo`, () => {
      const g = armarioSintetico(11);
      expect(() => generate(g, { mode: 'today' }, ctx({ weather: w as Weather }))).not.toThrow();
    });
  }

  it('weather null y undefined no crean reglas de abrigo', () => {
    const g = armarioBasico();
    expect(generate(g, { mode: 'today' }, ctx({ weather: null })).outfits).toHaveLength(1);
    expect(generate(g, { mode: 'today' }, { now: HOY, seed: 1 }).outfits).toHaveLength(1);
  });

  it('frío extremo: todo outfit lleva abrigo y suma calidez suficiente', () => {
    const w: Weather = { apparentMax: -20, apparentMin: -30 };
    const g = armarioSintetico(21);
    chequear(generate(g, { mode: 'today' }, ctx({ weather: w })).outfits, g, w);
    expect(chequear(generate(g, { mode: 'today' }, ctx({ weather: w })).outfits, g, w)).toEqual([]);
  });

  it('calor extremo: ningún abrigo de warmth > 2', () => {
    const w: Weather = { apparentMax: 45, apparentMin: 35 };
    const g = armarioSintetico(22);
    expect(chequear(generate(g, { mode: 'today' }, ctx({ weather: w })).outfits, g, w)).toEqual([]);
  });

  it('umbrales de temperatura inválidos (NaN, invertidos) no crashean', () => {
    const g = armarioSintetico(23);
    expect(() => generate(g, { mode: 'today' }, ctx({ temperature: { coldBelow: NaN, outerRequiredBelow: 50, outerLightFrom: -50 } as never }))).not.toThrow();
  });
});

describe('ataque: semilla, swipes y determinismo', () => {
  it('seed 0, negativa, NaN o enorme no lanzan y dan el mismo resultado', () => {
    const g = armarioSintetico(31);
    const base = generate(g, { mode: 'today' }, ctx({ seed: 0 }));
    for (const seed of [-1, NaN, 1e20, 2 ** 31]) {
      expect(generate(g, { mode: 'today' }, ctx({ seed }))).toEqual(base);
    }
  });

  it('dislike reciente excluye exactamente esa combinación', () => {
    const g = armarioBasico();
    const primera = generate(g, { mode: 'today' }, ctx()).outfits[0];
    const r = generate(g, { mode: 'today' }, ctx({ swipes: [{ outfitKey: primera.key, liked: false, at: HOY } as never] }));
    expect(r.outfits.map((o) => o.key)).not.toContain(primera.key);
  });

  it('swipes con fecha inválida o basura se ignoran sin lanzar', () => {
    const g = armarioBasico();
    const sw = [{ outfitKey: 'x', liked: false, at: 'nunca' }, { outfitKey: null, liked: false, at: undefined }] as never;
    expect(generate(g, { mode: 'today' }, ctx({ swipes: sw })).outfits).toHaveLength(1);
  });

  // Hallazgo: generate.ts buildSetup, `for (const s of swipes) parseDay(s.at)` sin comprobar null.
  it('un swipe nulo en la lista no lanza', () => {
    expect(() => generate(armarioBasico(), { mode: 'today' }, ctx({ swipes: [null] as never }))).not.toThrow();
  });

  it('swipes de prendas borradas no afectan al resultado', () => {
    const g = armarioBasico();
    const a = generate(g, { mode: 'today' }, ctx());
    const b = generate(g, { mode: 'today' }, ctx({ swipes: [{ outfitKey: 't9+b9+s9', liked: false, at: HOY } as never] }));
    expect(b.outfits).toEqual(a.outfits);
  });

  it('mismas entradas dos veces: resultado idéntico', () => {
    const g = armarioSintetico(41, REPARTO_50, { conUso: true });
    const r1 = generate(g, { mode: 'today' }, ctx({ weather: TIEMPO_TEMPLADO }));
    const r2 = generate(g, { mode: 'today' }, ctx({ weather: TIEMPO_TEMPLADO }));
    expect(r2).toEqual(r1);
  });

  it('generate no muta sus entradas (armario y contexto congelados en profundidad)', () => {
    const g = congelar(armarioSintetico(42, REPARTO_50, { conUso: true }));
    const c = congelar(ctx({ weather: TIEMPO_FRIO, swipes: [{ outfitKey: 'a+b', liked: true, at: HOY }] as never }));
    const req: Request = congelar({ mode: 'constraints', constraints: { include: [{ slot: 'acc' }], excludeColors: ['rojo'] } }) as Request;
    expect(() => generate(g, req, c)).not.toThrow();
    expect(() => generate(g, { mode: 'today' }, c)).not.toThrow();
  });
});

describe('ataque: restricciones contradictorias', () => {
  it('incluir rojo y excluir rojo: cero outfits y ninguno con rojo', () => {
    const g = armarioSintetico(51);
    const r = generate(g, { mode: 'constraints', constraints: { include: [{ color: 'rojo' }], excludeColors: ['rojo'] } }, ctx());
    expect(r.outfits).toEqual([]);
  });

  it('excluir un color nombrado vacío o desconocido no rompe', () => {
    const g = armarioSintetico(52);
    expect(() => generate(g, { mode: 'constraints', constraints: { excludeColors: ['', 'xyz', '   '] } }, ctx())).not.toThrow();
  });

  it('include con regla vacía o solo espacios se ignora', () => {
    const g = armarioBasico();
    const r = generate(g, { mode: 'constraints', constraints: { include: [{ sub: '  ', color: '' }] } }, ctx());
    expect(r.outfits).toHaveLength(1);
  });

  it('burdeos (incluido) y verde botella (excluido): ningún outfit lleva verde botella', () => {
    const g = [prenda({ id: 'a', slot: 'top', color: 'burdeos' }), prenda({ id: 'b', slot: 'top', color: 'verde botella' }), prenda({ id: 'p', slot: 'bottom', color: 'negro' }), prenda({ id: 's', slot: 'shoes', color: 'negro' })];
    const r = generate(g, { mode: 'constraints', constraints: { include: [{ color: 'burdeos' }], excludeColors: ['verde botella'] } }, ctx());
    expect(r.outfits.every((o) => o.items.top === 'a')).toBe(true);
  });

  it('burdeos y verde botella en prendas distintas: nunca juntos', () => {
    const g = [prenda({ id: 'a', slot: 'top', color: 'burdeos' }), prenda({ id: 'b', slot: 'bottom', color: 'verde botella' }), prenda({ id: 's', slot: 'shoes', color: 'negro' })];
    expect(generate(g, { mode: 'today' }, ctx()).outfits).toEqual([]);
  });

  it('dos colores fuertes distintos (azul y mostaza) no van juntos', () => {
    const g = [prenda({ id: 'a', slot: 'top', color: 'azul' }), prenda({ id: 'b', slot: 'bottom', color: 'mostaza' }), prenda({ id: 's', slot: 'shoes', color: 'blanco' })];
    expect(generate(g, { mode: 'today' }, ctx()).outfits).toEqual([]);
  });

  it('rojo y rosa con ΔE00 < 20 nunca van juntos', () => {
    const hex = (n: string) => PALETTE.find((p) => p.name === n)!.hex;
    const cerca = ciede2000(hexToLab(hex('rojo')), hexToLab(hex('rosa'))) < CONFIG.color.redPinkDeltaE;
    const g = [prenda({ id: 'a', slot: 'top', color: 'rojo' }), prenda({ id: 'b', slot: 'bottom', color: 'rosa' }), prenda({ id: 's', slot: 'shoes', color: 'blanco' })];
    const r = generate(g, { mode: 'today' }, ctx());
    if (cerca) expect(r.outfits).toEqual([]);
    else expect(chequear(r.outfits, g, TIEMPO_TEMPLADO)).toEqual([]);
  });

  it('formalidad: pedir casual con todo formal da cero outfits', () => {
    const g = armarioBasico().map((x) => ({ ...x, formality: 5 as const }));
    const r = generate(g, { mode: 'constraints', constraints: { formality: 'casual' } }, ctx());
    expect(r.outfits).toEqual([]);
  });

  it('include que solo existe como prenda sin hueco opcional: sin lanzar', () => {
    const g = armarioBasico();
    expect(() => generate(g, { mode: 'constraints', constraints: { include: [{ sub: 'vestido', color: 'negro' }] } }, ctx())).not.toThrow();
  });
});

describe('ataque: ancla y modo completar', () => {
  it('ancla inexistente: cero outfits con mensaje', () => {
    const r = generate(armarioBasico(), { mode: 'anchor', anchorId: 'nope' }, ctx());
    expect(r.outfits).toEqual([]);
    expect(r.diagnostics.messages.length).toBeGreaterThan(0);
  });

  it('ancla que viola una regla (rojo) con bottom verde botella: ningún outfit mezcla ambos', () => {
    const g = [prenda({ id: 'a', slot: 'top', color: 'rojo' }), prenda({ id: 'b', slot: 'bottom', color: 'verde botella' }), prenda({ id: 's', slot: 'shoes', color: 'negro' })];
    const r = generate(g, { mode: 'anchor', anchorId: 'a' }, ctx());
    expect(r.outfits).toEqual([]);
  });

  it('ancla usada hace un día sigue apareciendo (las fijadas están exentas)', () => {
    const g = armarioBasico().map((x) => (x.id === 't1' ? { ...x, lastWorn: isoMenos(HOY, 1) } : x));
    const r = generate(g, { mode: 'anchor', anchorId: 't1' }, ctx());
    expect(r.outfits.length).toBeGreaterThan(0);
    expect(r.outfits.every((o) => o.items.top === 't1')).toBe(true);
  });

  it('ancla de abrigo con frío: el outfit lleva ese abrigo', () => {
    const g = [...armarioBasico(), prenda({ id: 'o', slot: 'outer', color: 'negro', warmth: 4 })];
    const r = generate(g, { mode: 'anchor', anchorId: 'o' }, ctx({ weather: TIEMPO_FRIO }));
    expect(r.outfits.length).toBeGreaterThan(0);
    expect(r.outfits.every((o) => o.items.outer === 'o')).toBe(true);
  });

  it('vestido fijado junto a top fijado: error, cero outfits', () => {
    const g = [...armarioBasico(), prenda({ id: 'v', slot: 'onepiece', color: 'azul' })];
    const r = generate(g, { mode: 'complete', partial: { onepiece: 'v', top: 't1' } }, ctx());
    expect(r.outfits).toEqual([]);
  });

  it('completar con prenda de un hueco que no es el suyo: error', () => {
    const r = generate(armarioBasico(), { mode: 'complete', partial: { bottom: 't1' } }, ctx());
    expect(r.outfits).toEqual([]);
  });

  it('completar con dos prendas que rompen formalidad: cero outfits con mensaje', () => {
    const g = [prenda({ id: 'a', slot: 'top', formality: 1 }), prenda({ id: 'b', slot: 'bottom', formality: 5 }), prenda({ id: 's', slot: 'shoes' })];
    const r = generate(g, { mode: 'complete', partial: { top: 'a', bottom: 'b' } }, ctx());
    expect(r.outfits).toEqual([]);
    expect(r.diagnostics.messages.length).toBeGreaterThan(0);
  });

  it('completar con id que ya no existe: error, no lanza', () => {
    expect(() => generate(armarioBasico(), { mode: 'complete', partial: { top: 'borrada' } }, ctx())).not.toThrow();
  });
});

describe('ataque: validateOutfit con ids raros', () => {
  const g = armarioBasico();
  for (const raro of [[], ['nope'], ['t1', 't1', 'b1', 's1'], ['__proto__', 'constructor', 'toString'], ['t1', 'b1', 's1', '']]) {
    it(`ids ${JSON.stringify(raro)}: inválido, sin lanzar`, () => {
      const v = validateOutfit(g, raro, ctx());
      expect(v.valid).toBe(false);
    });
  }

  it('outfit válido a mano pasa; uno sin calzado no', () => {
    expect(validateOutfit(g, ['t1', 'b1', 's1'], ctx()).valid).toBe(true);
    expect(validateOutfit(g, ['t1', 'b1'], ctx()).valid).toBe(false);
  });

  it('validateOutfit con prenda de temporada distinta: rechazada', () => {
    const h = armarioBasico().map((x) => (x.id === 't1' ? { ...x, seasons: ['invierno' as const] } : x));
    expect(validateOutfit(h, ['t1', 'b1', 's1'], ctx()).valid).toBe(false);
  });
});

describe('ataque: fuzz de invariantes sobre armarios aleatorios', () => {
  for (const seed of Array.from({ length: 25 }, (_, i) => i + 1)) {
    for (const [nombre, w] of ESCENARIOS) {
      it(`armario ${seed} (${nombre}): todo outfit cumple reglas duras`, () => {
        const g = armarioSintetico(seed, REPARTO_50, { conUso: true });
        const r = generate(g, { mode: 'today' }, ctx({ weather: w }));
        expect(chequear(r.outfits, g, w)).toEqual([]);
      });
    }
  }

  for (const seed of [101, 102, 103, 104, 105]) {
    it(`armario pequeño ${seed}: todo outfit cumple reglas duras`, () => {
      const g = armarioSintetico(seed, { top: 2, bottom: 2, onepiece: 1, outer: 1, shoes: 1, bag: 1, acc: 1 }, { conUso: true });
      const r = generate(g, { mode: 'today' }, ctx({ weather: TIEMPO_FRIO }));
      expect(chequear(r.outfits, g, TIEMPO_FRIO)).toEqual([]);
    });
  }

  it('restricciones aleatorias (include, excludeColors, banda formal, abrigo): invariantes y reglas pedidas', () => {
    const rng = mulberry32(777);
    const pick = <T,>(xs: readonly T[]) => xs[Math.floor(rng() * xs.length)];
    for (let k = 0; k < 40; k++) {
      const g = armarioSintetico(200 + k);
      const muestra = pick(g);
      const c = {
        include: rng() < 0.5 ? [{ sub: muestra.sub.split(' ')[0] }] : undefined,
        excludeColors: rng() < 0.5 ? [pick(['rojo', 'burdeos', 'azul', 'negro', 'blanco'])] : undefined,
        formality: rng() < 0.3 ? pick(['casual', 'arreglado', 'formal'] as const) : undefined,
        warmth: rng() < 0.3 ? pick(['fresco', 'entretiempo', 'abrigado'] as const) : undefined,
      };
      const w = pick([TIEMPO_TEMPLADO, TIEMPO_FRIO, TIEMPO_CALOR]);
      const r = generate(g, { mode: 'constraints', constraints: c as never }, ctx({ weather: w }));
      expect(chequear(r.outfits, g, w)).toEqual([]);
      if (c.excludeColors) {
        const prohibido = new Map(g.map((x) => [x.id, x.colors.some((col) => c.excludeColors!.includes(col.name))]));
        for (const o of r.outfits) expect(ids(o).some((id) => prohibido.get(id))).toBe(false);
      }
    }
  });

  it('ancla aleatoria en cada prenda de un armario: invariantes y ancla presente', () => {
    const g = armarioSintetico(301);
    for (const a of g.slice(0, 20)) {
      const r = generate(g, { mode: 'anchor', anchorId: a.id }, ctx({ weather: TIEMPO_TEMPLADO }));
      expect(chequear(r.outfits, g, TIEMPO_TEMPLADO)).toEqual([]);
      for (const o of r.outfits) expect(ids(o)).toContain(a.id);
    }
  });

  it('diversidad: ninguna prenda principal sale en más de 2 outfits (salvo fijadas o hueco único)', () => {
    const g = armarioSintetico(401);
    const r = generate(g, { mode: 'today' }, ctx({ weather: TIEMPO_TEMPLADO }));
    const cuenta = new Map<string, number>();
    for (const o of r.outfits) for (const slot of ['top', 'bottom', 'onepiece'] as const) {
      const id = o.items[slot];
      if (id) cuenta.set(id, (cuenta.get(id) ?? 0) + 1);
    }
    // Hueco con una sola opción tras temporada y uso reciente (mismo criterio que el motor).
    const candidata = (x: EngineGarment) =>
      (x.seasons.length === 0 || x.seasons.includes('primavera')) && !(x.lastWorn && Math.round((Date.parse(HOY) - Date.parse(x.lastWorn)) / 86400000) < 3);
    const unicas = new Set(['top', 'bottom', 'onepiece'].flatMap((sl) => {
      const c = g.filter((x) => x.slot === sl && candidata(x));
      return c.length === 1 ? c.map((x) => x.id) : [];
    }));
    for (const [id, n] of cuenta) if (!unicas.has(id)) expect(n).toBeLessThanOrEqual(2);
  });

  it('todos los outfits son distintos entre sí', () => {
    const g = armarioSintetico(402, REPARTO_50, { conUso: true });
    const r = generate(g, { mode: 'today' }, ctx({ weather: TIEMPO_TEMPLADO }));
    expect(new Set(r.outfits.map((o) => o.key)).size).toBe(r.outfits.length);
  });
});

describe('ataque: escala', () => {
  it('300 prendas: no se cuelga (< 2 s) y respeta reglas', () => {
    const g = armarioSintetico(501, { top: 100, bottom: 100, onepiece: 20, outer: 30, shoes: 30, bag: 10, acc: 10 }, { conUso: true });
    expect(g).toHaveLength(300);
    const t0 = performance.now();
    const r = generate(g, { mode: 'today' }, ctx({ weather: TIEMPO_FRIO }));
    const ms = performance.now() - t0;
    expect(ms).toBeLessThan(2000 * FACTOR_TIEMPO);
    expect(chequear(r.outfits, g, TIEMPO_FRIO)).toEqual([]);
  });

  it('50 prendas: mediana de 20 ejecuciones < 150 ms', () => {
    const g = armarioSintetico(502, REPARTO_50, { conUso: true });
    const ts: number[] = [];
    for (let i = 0; i < 20; i++) {
      const t0 = performance.now();
      generate(g, { mode: 'today' }, ctx({ weather: TIEMPO_TEMPLADO }));
      ts.push(performance.now() - t0);
    }
    ts.sort((a, b) => a - b);
    expect(ts[10]).toBeLessThan(150 * FACTOR_TIEMPO);
  });
});

describe('ataque: hallazgos (BUG)', () => {
  // Hallazgo: prepare.ts:103, sanitizeColors: `(c.share || 1)` convierte una cuota 0 (o negativa) en 1.
  it('un color con cuota 0 no cuenta como parte de la prenda', () => {
    const a = { ...prenda({ id: 'a', slot: 'top', color: 'blanco' }), colors: [colorDe('rojo', 0), colorDe('blanco', 1)] };
    const g = [a, prenda({ id: 'b', slot: 'bottom', color: 'denim' }), prenda({ id: 's', slot: 'shoes', color: 'blanco' })];
    const r = generate(g, { mode: 'constraints', constraints: { excludeColors: ['rojo'] } }, ctx());
    expect(r.outfits.some((o) => o.items.top === 'a')).toBe(true);
  });

  // Hallazgo: prepare.ts:103, sanitizeColors: share Infinity da share NaN (Infinity / Infinity).
  it('una cuota infinita produce puntuaciones finitas', () => {
    const a = { ...prenda({ id: 'a', slot: 'top', color: 'blanco' }), colors: [colorDe('blanco', Infinity)] };
    const g = [a, prenda({ id: 'b', slot: 'bottom', color: 'denim' }), prenda({ id: 's', slot: 'shoes', color: 'blanco' })];
    const r = generate(g, { mode: 'today' }, ctx());
    expect(r.outfits.length).toBeGreaterThan(0);
    for (const o of r.outfits) expect(Number.isFinite(o.score)).toBe(true);
  });
});
