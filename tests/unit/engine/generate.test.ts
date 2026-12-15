// Generación (PLAN §6.5): modos, diversidad, determinismo, dislikes y casos límite.
import { describe, expect, it } from 'vitest';
import { generate, validateOutfit } from '../../../src/engine/generate';
import { prepararArmario } from '../../../src/engine/prepare';
import { outfitKey } from '../../../src/engine/outfit';
import { contarPalabras } from '../../../src/engine/explain';
import type { EngineGarment, Slot } from '../../../src/engine/types';
import { armarioBasico, armarioSintetico, ctx, HOY, isoMenos, prenda, TIEMPO_CALOR, TIEMPO_FRIO } from './helpers';

const ids = (o: { items: Partial<Record<Slot, string>> }) => Object.values(o.items) as string[];

/** Armario con mucho donde elegir: 6 arriba × 5 abajo × 4 calzados, más abrigos, bolsos y accesorios. */
function armarioAmplio(): EngineGarment[] {
  const neutros = ['blanco', 'negro', 'gris', 'crudo', 'azul marino', 'camel'];
  const g: EngineGarment[] = [];
  neutros.forEach((c, i) => g.push(prenda({ id: `t${i}`, slot: 'top', color: c, warmth: 2, volume: i % 2 ? 'holgado' : 'ajustado' })));
  ['denim', 'negro', 'beige', 'gris marengo', 'blanco'].forEach((c, i) => g.push(prenda({ id: `b${i}`, slot: 'bottom', color: c, warmth: 3 })));
  ['blanco', 'negro', 'marrón', 'beige'].forEach((c, i) => g.push(prenda({ id: `s${i}`, slot: 'shoes', color: c })));
  ['camel', 'negro'].forEach((c, i) => g.push(prenda({ id: `o${i}`, slot: 'outer', color: c, warmth: 3 })));
  g.push(prenda({ id: 'bag0', slot: 'bag', color: 'marrón' }), prenda({ id: 'acc0', slot: 'acc', color: 'rojo' }));
  return g;
}

/** Armario grande para llegar a 30: la diversidad (2 usos por prenda principal) pide 15 arriba y 15 abajo. */
function armarioGrande(): EngineGarment[] {
  const neutros = ['blanco', 'negro', 'gris', 'crudo', 'azul marino', 'camel', 'beige', 'gris marengo', 'denim', 'marrón'];
  const g: EngineGarment[] = [];
  for (let i = 0; i < 16; i++) g.push(prenda({ id: `t${i}`, slot: 'top', color: neutros[i % neutros.length], warmth: 2, volume: i % 2 ? 'holgado' : 'ajustado', texture: i % 3 ? 'lisa' : 'punto' }));
  for (let i = 0; i < 16; i++) g.push(prenda({ id: `b${i}`, slot: 'bottom', color: neutros[(i * 3 + 1) % neutros.length], warmth: 3 }));
  for (let i = 0; i < 6; i++) g.push(prenda({ id: `s${i}`, slot: 'shoes', color: neutros[(i * 2) % neutros.length] }));
  return g;
}

describe('modo today', () => {
  it('devuelve como mucho 30 outfits, ordenados por nota, sin repetir, con motivo corto', () => {
    const r = generate(armarioGrande(), { mode: 'today' }, ctx());
    expect(r.outfits.length).toBe(30);
    const claves = r.outfits.map((o) => o.key);
    expect(new Set(claves).size).toBe(claves.length);
    for (let i = 1; i < r.outfits.length; i++) expect(r.outfits[i - 1].score).toBeGreaterThanOrEqual(r.outfits[i].score);
    for (const o of r.outfits) {
      expect(o.key).toBe(outfitKey(ids(o)));
      expect(contarPalabras(o.reason)).toBeLessThanOrEqual(10);
      expect(o.reason.length).toBeGreaterThan(0);
      for (const v of Object.values(o.parts)) expect(v).toBeGreaterThanOrEqual(0);
      for (const v of Object.values(o.parts)) expect(v).toBeLessThanOrEqual(1);
      expect(o.score).toBeLessThanOrEqual(1);
    }
  });

  it('es determinista: mismos datos y semilla, mismo resultado (con prendas o con el armario preparado)', () => {
    const g = armarioSintetico(7, undefined, { conUso: true });
    const a = generate(g, { mode: 'today' }, ctx({ seed: 99 }));
    const b = generate(g, { mode: 'today' }, ctx({ seed: 99 }));
    const c = generate(prepararArmario(g), { mode: 'today' }, ctx({ seed: 99 }));
    expect(b).toEqual(a);
    expect(c).toEqual(a);
  });

  it('no depende del orden de las prendas', () => {
    const g = armarioSintetico(8);
    const invertido = [...g].reverse();
    expect(generate(invertido, { mode: 'today' }, ctx()).outfits.map((o) => o.key)).toEqual(generate(g, { mode: 'today' }, ctx()).outfits.map((o) => o.key));
  });

  it('diversidad: una prenda principal sale en 2 outfits como mucho', () => {
    const r = generate(armarioGrande(), { mode: 'today' }, ctx());
    const usos = new Map<string, number>();
    for (const o of r.outfits) for (const slot of ['top', 'bottom', 'onepiece'] as const) {
      const id = o.items[slot];
      if (id) usos.set(id, (usos.get(id) ?? 0) + 1);
    }
    expect(r.outfits.length).toBe(30);
    expect(Math.max(...usos.values())).toBeLessThanOrEqual(2);
  });

  it('con una sola opción en un hueco, la diversidad no la capa', () => {
    const g = [
      prenda({ id: 't', slot: 'top', color: 'blanco' }),
      prenda({ id: 'b1', slot: 'bottom', color: 'denim', warmth: 3 }),
      prenda({ id: 'b2', slot: 'bottom', color: 'negro', warmth: 3 }),
      prenda({ id: 'b3', slot: 'bottom', color: 'beige', warmth: 3 }),
      prenda({ id: 's', slot: 'shoes', color: 'blanco' }),
    ];
    expect(generate(g, { mode: 'today' }, ctx()).outfits).toHaveLength(3);
  });

  it('descarta los outfits con dislike de los últimos 30 días, no los más viejos ni los likes', () => {
    const g = armarioAmplio();
    const primero = generate(g, { mode: 'today' }, ctx()).outfits[0].key;
    const con = (liked: boolean, dias: number) =>
      generate(g, { mode: 'today' }, ctx({ swipes: [{ outfitKey: primero, liked, at: isoMenos(HOY, dias) }] })).outfits.map((o) => o.key);
    expect(con(false, 0)).not.toContain(primero);
    expect(con(false, 29)).not.toContain(primero);
    expect(con(false, 30)).toContain(primero);
    expect(con(false, 90)).toContain(primero);
    expect(con(true, 1)).toContain(primero);
  });

  it('el orden de las prendas fijas del outfit no cambia su clave', () => {
    expect(outfitKey(['b', 'a', 'c'])).toBe('a+b+c');
  });

  it('frío: todos llevan abrigo y cumplen la suma de warmth; calor: nada de abrigo gordo', () => {
    const g = armarioSintetico(3);
    const frio = generate(g, { mode: 'today' }, ctx({ weather: TIEMPO_FRIO }));
    expect(frio.outfits.length).toBeGreaterThan(0);
    for (const o of frio.outfits) {
      expect(o.items.outer).toBeDefined();
      expect(validateOutfit(g, ids(o), ctx({ weather: TIEMPO_FRIO }), { recent: true }).valid).toBe(true);
    }
    const calor = generate(g, { mode: 'today' }, ctx({ weather: TIEMPO_CALOR }));
    for (const o of calor.outfits) {
      const outer = g.find((x) => x.id === o.items.outer);
      if (outer) expect(outer.warmth).toBeLessThanOrEqual(2);
    }
  });

  it('el frío cambia la propuesta frente al calor (Open-Meteo mockeado)', () => {
    const g = armarioAmplio();
    const frio = generate(g, { mode: 'today' }, ctx({ weather: TIEMPO_FRIO })).outfits.map((o) => o.key);
    const calor = generate(g, { mode: 'today' }, ctx({ weather: TIEMPO_CALOR })).outfits.map((o) => o.key);
    expect(frio).not.toEqual(calor);
    expect(generate(g, { mode: 'today' }, ctx({ weather: TIEMPO_FRIO })).outfits.every((o) => o.items.outer)).toBe(true);
  });

  it('con lluvia, el abrigo impermeable gana y el motivo lo dice', () => {
    const g = [
      ...armarioBasico(),
      prenda({ id: 'seco', slot: 'outer', color: 'negro', warmth: 3 }),
      prenda({ id: 'lluvia', slot: 'outer', color: 'negro', warmth: 3, tags: ['impermeable'] }),
    ];
    const r = generate(g, { mode: 'today' }, ctx({ weather: { apparentMax: 13, apparentMin: 10, rainProb: 80 } }));
    expect(r.outfits[0].items.outer).toBe('lluvia');
    expect(r.outfits[0].reason).toBe('Impermeable por si llueve');
  });

  it('sin datos del tiempo sigue funcionando y lo avisa en diagnostics', () => {
    const r = generate(armarioAmplio(), { mode: 'today' }, ctx({ weather: null }));
    expect(r.outfits.length).toBeGreaterThan(0);
    expect(r.diagnostics.noWeather).toBe(true);
    for (const o of r.outfits) expect(o.parts.weather).toBe(0.5);
  });

  it('los umbrales de temperatura de Ajustes se respetan', () => {
    const tiempo = { apparentMax: 17, apparentMin: 12 };
    expect(generate(armarioBasico(), { mode: 'today' }, ctx({ weather: tiempo })).outfits).toHaveLength(1);
    const exigente = generate(armarioBasico(), { mode: 'today' }, ctx({ weather: tiempo, temperature: { outerRequiredBelow: 18 } }));
    expect(exigente.outfits).toHaveLength(0);
    expect(exigente.diagnostics.messages[0]).toMatch(/abrigo/);
  });
});

describe('modo anchor', () => {
  const g = armarioAmplio().concat([prenda({ id: 'v1', slot: 'onepiece', color: 'negro', formality: 3 })]);
  it('la prenda ancla siempre está incluida, sea del hueco que sea', () => {
    for (const anchorId of ['t0', 'b1', 's2', 'o0', 'bag0', 'acc0', 'v1']) {
      const r = generate(g, { mode: 'anchor', anchorId }, ctx());
      expect(r.outfits.length, anchorId).toBeGreaterThan(0);
      for (const o of r.outfits) expect(ids(o), anchorId).toContain(anchorId);
    }
  });
  it('el ancla no se capa por la diversidad (sale en todos los outfits, más de 2)', () => {
    expect(generate(g, { mode: 'anchor', anchorId: 't0' }, ctx()).outfits.length).toBeGreaterThan(2);
  });
  it('un ancla que no existe da un mensaje, no un fallo', () => {
    const r = generate(g, { mode: 'anchor', anchorId: 'fantasma' }, ctx());
    expect(r.outfits).toHaveLength(0);
    expect(r.diagnostics.messages[0]).toMatch(/prenda/);
  });
  it('un ancla de otra estación avisa de la temporada', () => {
    const r = generate([...g, prenda({ id: 'sandalia', slot: 'shoes', seasons: ['verano'] })], { mode: 'anchor', anchorId: 'sandalia' }, ctx());
    expect(r.outfits).toHaveLength(0);
    expect(r.diagnostics.messages.join(' ')).toMatch(/temporada/);
  });
  it('un ancla de abrigo gordo con calor no produce nada (la regla dura manda)', () => {
    const r = generate(g, { mode: 'anchor', anchorId: 'o0' }, ctx({ weather: TIEMPO_CALOR }));
    expect(r.outfits).toHaveLength(0);
  });
});

describe('modo constraints', () => {
  const g = [
    ...armarioAmplio(),
    prenda({ id: 'falda-roja', slot: 'bottom', sub: 'falda', color: 'rojo', warmth: 2 }),
    prenda({ id: 'camisa', slot: 'top', sub: 'camisa de lino', color: 'blanco', formality: 3 }),
  ];
  it('include por hueco, tipo y color', () => {
    const r = generate(g, { mode: 'constraints', constraints: { include: [{ slot: 'bottom', sub: 'falda', color: 'rojo' }] } }, ctx());
    expect(r.outfits.length).toBeGreaterThan(0);
    for (const o of r.outfits) expect(o.items.bottom).toBe('falda-roja');
  });
  it('el tipo se compara palabra a palabra: "camisa" encuentra "camisa de lino" pero no "camiseta"', () => {
    const r = generate(g, { mode: 'constraints', constraints: { include: [{ sub: 'camisa' }] } }, ctx());
    expect(r.outfits.length).toBeGreaterThan(0);
    for (const o of r.outfits) expect(o.items.top).toBe('camisa');
  });
  it('excludeColors saca esos colores, incluidos los del grupo "verde"', () => {
    const verdes = [...g, prenda({ id: 'blusa-verde', slot: 'top', color: 'verde salvia' })];
    const sinVerde = generate(verdes, { mode: 'constraints', constraints: { excludeColors: ['verde'] } }, ctx());
    for (const o of sinVerde.outfits) expect(ids(o)).not.toContain('blusa-verde');
    const sinNegro = generate(g, { mode: 'constraints', constraints: { excludeColors: ['negro'] } }, ctx());
    expect(sinNegro.outfits.length).toBeGreaterThan(0);
    for (const o of sinNegro.outfits) for (const id of ids(o)) expect(g.find((x) => x.id === id)!.colors.some((c) => c.name === 'negro')).toBe(false);
  });
  it('preferColor sube esos outfits sin descartar el resto', () => {
    const sin = generate(g, { mode: 'constraints', constraints: {} }, ctx());
    const con = generate(g, { mode: 'constraints', constraints: { preferColor: 'rojo' } }, ctx());
    const conRojo = (r: typeof sin) => r.outfits.slice(0, 10).filter((o) => ids(o).some((id) => g.find((x) => x.id === id)!.colors[0].name === 'rojo')).length;
    expect(conRojo(con)).toBeGreaterThanOrEqual(conRojo(sin));
    expect(con.outfits.length).toBeGreaterThan(0);
  });
  it('formalidad y abrigo pedidos filtran por banda', () => {
    const formal = [
      prenda({ id: 't', slot: 'top', formality: 5 }),
      prenda({ id: 'b', slot: 'bottom', formality: 5, warmth: 3 }),
      prenda({ id: 's', slot: 'shoes', formality: 5 }),
      prenda({ id: 't2', slot: 'top', color: 'blanco', formality: 2 }),
      prenda({ id: 'b2', slot: 'bottom', color: 'denim', formality: 2, warmth: 3 }),
      prenda({ id: 's2', slot: 'shoes', color: 'blanco', formality: 2 }),
    ];
    const dev = generate(formal, { mode: 'constraints', constraints: { formality: 'de vestir' } }, ctx());
    expect(dev.outfits.length).toBeGreaterThan(0);
    for (const o of dev.outfits) expect(ids(o).every((id) => ['t', 'b', 's'].includes(id))).toBe(true);
    const cas = generate(formal, { mode: 'constraints', constraints: { formality: 'casual' } }, ctx());
    for (const o of cas.outfits) expect(ids(o).every((id) => ['t2', 'b2', 's2'].includes(id))).toBe(true);
  });
  it('si nada encaja, explica qué falta', () => {
    const r = generate(g, { mode: 'constraints', constraints: { include: [{ slot: 'top', sub: 'jersey', color: 'morado' }] } }, ctx());
    expect(r.outfits).toHaveLength(0);
    expect(r.diagnostics.messages[0]).toMatch(/jersey morado/);
  });
  it('un include sin slot lo cumple un abrigo, bolso o accesorio', () => {
    const r = generate(g, { mode: 'constraints', constraints: { include: [{ color: 'rojo', sub: 'pañuelo' }] } }, ctx());
    expect(r.outfits.length).toBeGreaterThan(0);
    for (const o of r.outfits) expect(o.items.acc).toBe('acc0');
  });
});

describe('modo complete', () => {
  const g = armarioAmplio();
  it('mantiene lo fijado y rellena los huecos vacíos, bolso y accesorio incluidos', () => {
    const r = generate(g, { mode: 'complete', partial: { top: 't1', shoes: 's0' } }, ctx());
    expect(r.outfits.length).toBeGreaterThan(0);
    for (const o of r.outfits) {
      expect(o.items.top).toBe('t1');
      expect(o.items.shoes).toBe('s0');
      expect(o.items.bottom).toBeDefined();
      expect(o.items.bag).toBe('bag0');
      expect(o.items.acc).toBe('acc0');
    }
  });
  it('con fill: false, bolso y accesorio solo entran si suman', () => {
    const lleno = generate(g, { mode: 'complete', partial: { top: 't1' } }, ctx());
    const justo = generate(g, { mode: 'complete', partial: { top: 't1' }, fill: false }, ctx());
    expect(lleno.outfits.every((o) => o.items.bag)).toBe(true);
    expect(justo.outfits.filter((o) => o.items.bag).length).toBeLessThanOrEqual(lleno.outfits.length);
  });
  it('un outfit ya completo devuelve ese mismo outfit', () => {
    const r = generate(armarioBasico(), { mode: 'complete', partial: { top: 't1', bottom: 'b1', shoes: 's1' } }, ctx());
    expect(r.outfits).toHaveLength(1);
    expect(r.outfits[0].items).toEqual({ top: 't1', bottom: 'b1', shoes: 's1' });
  });
  it('fijar un vestido con una camiseta es un error explicado', () => {
    const r = generate([...g, prenda({ id: 'v', slot: 'onepiece' })], { mode: 'complete', partial: { top: 't0', onepiece: 'v' } }, ctx());
    expect(r.outfits).toHaveLength(0);
    expect(r.diagnostics.messages[0]).toMatch(/vestido/);
  });
  it('prendas fijadas que chocan entre sí se explican', () => {
    const c = [prenda({ id: 'r', slot: 'top', color: 'rojo' }), prenda({ id: 'v', slot: 'bottom', color: 'verde oliva', warmth: 3 }), prenda({ id: 's', slot: 'shoes' })];
    const r = generate(c, { mode: 'complete', partial: { top: 'r', bottom: 'v' } }, ctx());
    expect(r.outfits).toHaveLength(0);
    expect(r.diagnostics.messages[0]).toMatch(/rojo y verde/);
  });
  it('un id fijado en el hueco equivocado o inexistente no rompe nada', () => {
    expect(generate(g, { mode: 'complete', partial: { top: 'b0' } }, ctx()).outfits).toHaveLength(0);
    expect(generate(g, { mode: 'complete', partial: { top: 'nada' } }, ctx()).outfits).toHaveLength(0);
    expect(generate(g, { mode: 'complete', partial: {} }, ctx()).outfits.length).toBeGreaterThan(0);
  });
});

describe('casos límite', () => {
  it('armario vacío', () => {
    const r = generate([], { mode: 'today' }, ctx());
    expect(r.outfits).toEqual([]);
    expect(r.diagnostics.messages[0]).toMatch(/vacío/);
  });
  it('una sola prenda', () => {
    const r = generate([prenda({ id: 't', slot: 'top' })], { mode: 'today' }, ctx());
    expect(r.outfits).toEqual([]);
    expect(r.diagnostics.messages.join(' ')).toMatch(/calzado/);
  });
  it('sin calzado explica que falta calzado', () => {
    const r = generate(armarioBasico().filter((p) => p.slot !== 'shoes'), { mode: 'today' }, ctx());
    expect(r.outfits).toEqual([]);
    expect(r.diagnostics.messages[0]).toMatch(/calzado/);
  });
  it('sin parte de abajo ni vestido explica qué falta', () => {
    const r = generate(armarioBasico().filter((p) => p.slot !== 'bottom'), { mode: 'today' }, ctx());
    expect(r.outfits).toEqual([]);
    expect(r.diagnostics.messages.join(' ')).toMatch(/de abajo/);
  });
  it('lo justo para un outfit: arriba, abajo y calzado dan exactamente uno', () => {
    const r = generate(armarioBasico(), { mode: 'today' }, ctx());
    expect(r.outfits).toHaveLength(1);
    expect(r.outfits[0].items).toEqual({ top: 't1', bottom: 'b1', shoes: 's1' });
    expect(r.outfits[0].reason).not.toBe('');
  });
  it('hace frío y no hay abrigo: lo dice', () => {
    const r = generate(armarioBasico(), { mode: 'today' }, ctx({ weather: TIEMPO_FRIO }));
    expect(r.outfits).toEqual([]);
    expect(r.diagnostics.messages[0]).toMatch(/abrigo/);
  });
  it('todo usado hace poco: lo explica', () => {
    const g = armarioBasico().map((p) => (p.slot === 'shoes' ? p : { ...p, lastWorn: isoMenos(HOY, 1) }));
    const r = generate(g, { mode: 'today' }, ctx());
    expect(r.outfits).toEqual([]);
    expect(r.diagnostics.messages.join(' ')).toMatch(/3 días/);
  });
  it('una fecha de hoy no válida lanza RangeError (error de programación)', () => {
    expect(() => generate(armarioBasico(), { mode: 'today' }, ctx({ now: 'ayer' }))).toThrow(RangeError);
    expect(() => generate(armarioBasico(), { mode: 'today' }, ctx({ now: '2026-02-31' }))).toThrow(RangeError);
  });
  it('datos rotos en las prendas no tumban el motor', () => {
    const roto = [
      ...armarioBasico(),
      { ...prenda({ id: 'x1', slot: 'top' }), colors: [] },
      { ...prenda({ id: 'x2', slot: 'top' }), colors: undefined as never, seasons: undefined as never, tags: undefined as never },
      { ...prenda({ id: 'x3', slot: 'bottom' }), warmth: Number.NaN as never, formality: 99 as never, patternScale: 7 as never, wears: -4, lastWorn: 'nunca' },
      { ...prenda({ id: 'x4', slot: 'shoes' }), colors: [{ name: 'rojo', lab: [Number.NaN, 0, 0], share: 1 }] as never },
      { ...prenda({ id: 'x5', slot: 'marciano' as never }) },
      { ...prenda({ id: 't1', slot: 'acc' }) }, // id repetido: gana la primera
    ] as EngineGarment[];
    const r = generate(roto, { mode: 'today' }, ctx({ weather: { apparentMax: Number.NaN, apparentMin: 3 } }));
    expect(r.outfits.length).toBeGreaterThan(0);
    expect(r.diagnostics.noWeather).toBe(true);
    for (const o of r.outfits) expect(Number.isFinite(o.score)).toBe(true);
  });
  it('si la mínima es mayor que la máxima se arregla sola', () => {
    const a = generate(armarioAmplio(), { mode: 'today' }, ctx({ weather: { apparentMax: 8, apparentMin: 16 } }));
    const b = generate(armarioAmplio(), { mode: 'today' }, ctx({ weather: { apparentMax: 16, apparentMin: 8 } }));
    expect(a.outfits.map((o) => o.key)).toEqual(b.outfits.map((o) => o.key));
  });
});
