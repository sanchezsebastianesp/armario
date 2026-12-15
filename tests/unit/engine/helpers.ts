// Ayudas de las pruebas del motor: prendas sintéticas y armarios aleatorios con semilla.
import { hexToLab } from '../../../src/engine/color';
import { PALETTE } from '../../../src/engine/palette';
import { mulberry32, type Rng } from '../../../src/engine/rng';
import type { EngineContext, EngineGarment, Season, Slot, Weather } from '../../../src/engine/types';

export function colorDe(nombre: string, share = 1) {
  const p = PALETTE.find((x) => x.name === nombre);
  if (!p) throw new Error(`Color fuera de la paleta: ${nombre}`);
  return { name: nombre, lab: hexToLab(p.hex), share };
}

const SUB: Record<Slot, string> = {
  top: 'camiseta',
  bottom: 'pantalón',
  onepiece: 'vestido',
  outer: 'chaqueta',
  shoes: 'zapatilla',
  bag: 'bolso',
  acc: 'pañuelo',
};

type Opts = Partial<Omit<EngineGarment, 'colors'>> & { id: string; slot: Slot; color?: string | string[] };

/** Prenda de prueba: lisa, regular, informal (formalidad 2), todo el año. */
export function prenda(o: Opts): EngineGarment {
  const nombres = Array.isArray(o.color) ? o.color : [o.color ?? 'negro'];
  const { color: _c, ...resto } = o;
  void _c;
  return {
    sub: SUB[o.slot],
    colors: nombres.map((n) => colorDe(n, 1 / nombres.length)),
    neutral: true,
    pattern: 'liso',
    patternScale: 1,
    formality: 2,
    warmth: 2,
    seasons: [],
    volume: 'regular',
    texture: 'lisa',
    tags: [],
    favorite: false,
    wears: 0,
    ...resto,
  };
}

export const HOY = '2026-04-15'; // primavera
export const TIEMPO_TEMPLADO: Weather = { apparentMax: 18, apparentMin: 11, rainProb: 10 };
export const TIEMPO_FRIO: Weather = { apparentMax: 9, apparentMin: 3, rainProb: 10 };
export const TIEMPO_CALOR: Weather = { apparentMax: 31, apparentMin: 21, rainProb: 0 };

export function ctx(parcial: Partial<EngineContext> = {}): EngineContext {
  return { now: HOY, weather: TIEMPO_TEMPLADO, seed: 1, ...parcial };
}

/** Armario mínimo que da un outfit válido en primavera con tiempo templado. */
export function armarioBasico(): EngineGarment[] {
  return [
    prenda({ id: 't1', slot: 'top', color: 'blanco' }),
    prenda({ id: 'b1', slot: 'bottom', color: 'denim', warmth: 3 }),
    prenda({ id: 's1', slot: 'shoes', color: 'blanco' }),
  ];
}

const NEUTROS = ['blanco', 'crudo', 'beige', 'camel', 'marrón', 'gris claro', 'gris', 'gris marengo', 'negro', 'azul marino', 'denim claro', 'denim'];
const CROMATICOS = ['azul', 'celeste', 'verde salvia', 'verde oliva', 'verde botella', 'rojo', 'burdeos', 'rosa palo', 'rosa', 'mostaza', 'naranja', 'lila', 'morado'];
const PATRONES = ['liso', 'liso', 'liso', 'liso', 'rayas', 'cuadros', 'floral', 'topos', 'otro'] as const;
const VOLUMENES = ['ajustado', 'regular', 'holgado'] as const;
const TEXTURAS = ['lisa', 'lisa', 'punto', 'densa', 'brillante'] as const;
const ESTACIONES: Season[] = ['primavera', 'verano', 'otoño', 'invierno'];

const pick = <T,>(rng: Rng, xs: readonly T[]): T => xs[Math.floor(rng() * xs.length)];
const entre = (rng: Rng, a: number, b: number) => a + Math.floor(rng() * (b - a + 1));

export type Reparto = Partial<Record<Slot, number>>;
export const REPARTO_50: Reparto = { top: 12, bottom: 9, onepiece: 4, outer: 6, shoes: 8, bag: 5, acc: 6 };

/** Armario aleatorio pero realista: mucho neutro, algo de color, estampados raros. */
export function armarioSintetico(seed: number, reparto: Reparto = REPARTO_50, extra: { hoy?: string; conUso?: boolean } = {}): EngineGarment[] {
  const rng = mulberry32(seed);
  const out: EngineGarment[] = [];
  for (const [slot, n] of Object.entries(reparto) as [Slot, number][]) {
    for (let i = 0; i < n; i++) {
      const cromatica = rng() < 0.3;
      const principal = cromatica ? pick(rng, CROMATICOS) : pick(rng, NEUTROS);
      const segundo = pick(rng, rng() < 0.5 ? NEUTROS : CROMATICOS);
      const colores = rng() < 0.15 && segundo !== principal ? [principal, segundo] : [principal];
      const patron = pick(rng, PATRONES);
      const abrigo = slot === 'outer' ? entre(rng, 2, 5) : slot === 'top' ? entre(rng, 1, 4) : slot === 'onepiece' ? entre(rng, 1, 4) : entre(rng, 1, 4);
      const todoElAno = rng() < 0.5;
      const sinUsar = rng() < 0.3;
      out.push({
        id: `${slot}-${i}`,
        slot,
        sub: `${SUB[slot]} ${i}`,
        colors: colores.map((c) => colorDe(c, 1 / colores.length)),
        neutral: !cromatica,
        pattern: patron,
        patternScale: patron === 'liso' ? 1 : (entre(rng, 1, 3) as 1 | 2 | 3),
        formality: entre(rng, 1, 5) as 1 | 2 | 3 | 4 | 5,
        warmth: abrigo as 1 | 2 | 3 | 4 | 5,
        seasons: todoElAno ? [] : ESTACIONES.filter(() => rng() < 0.6),
        volume: pick(rng, VOLUMENES),
        texture: pick(rng, TEXTURAS),
        tags: rng() < 0.2 ? ['impermeable'] : [],
        favorite: rng() < 0.1,
        wears: sinUsar ? 0 : entre(rng, 1, 12),
        lastWorn: extra.conUso && !sinUsar ? isoMenos(extra.hoy ?? HOY, entre(rng, 0, 40)) : undefined,
      });
    }
  }
  return out;
}

export function isoMenos(iso: string, dias: number): string {
  const d = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - dias);
  return d.toISOString().slice(0, 10);
}

/** Las cotas de tiempo se relajan en CI (máquinas compartidas y lentas); en local valen tal cual. */
export const FACTOR_TIEMPO = process.env.CI ? 5 : 1;
