// Armario sintético de las pruebas de Hoy: 22 prendas con colores de la paleta (sin fotos reales).
// Sirve para el E2E (que lo siembra en IndexedDB) y para tests/unit/fixture-armario.test.ts, que
// comprueba que da propuestas suficientes con frío, templado y sin tiempo.
import { hexToLab } from '../../src/engine/color';
import { PALETTE } from '../../src/engine/palette';
import type { EngineGarment, Slot } from '../../src/engine/types';

type Def = {
  id: string;
  slot: Slot;
  sub: string;
  color: string;
  warmth?: 1 | 2 | 3 | 4 | 5;
  formality?: 1 | 2 | 3 | 4 | 5;
  tags?: string[];
  volume?: EngineGarment['volume'];
  texture?: EngineGarment['texture'];
};

const DEFS: Def[] = [
  // Arriba
  { id: 'top-blanca', slot: 'top', sub: 'camiseta', color: 'blanco', warmth: 2 },
  { id: 'top-negra', slot: 'top', sub: 'camiseta', color: 'negro', warmth: 2, volume: 'ajustado' },
  { id: 'top-gris', slot: 'top', sub: 'jersey', color: 'gris', warmth: 4, texture: 'punto', formality: 3 },
  { id: 'top-marino', slot: 'top', sub: 'jersey', color: 'azul marino', warmth: 4, texture: 'punto', formality: 3 },
  { id: 'top-roja', slot: 'top', sub: 'blusa', color: 'rojo', warmth: 2, formality: 3 },
  { id: 'top-crudo', slot: 'top', sub: 'camisa', color: 'crudo', warmth: 2, formality: 3 },
  // Abajo
  { id: 'bot-denim', slot: 'bottom', sub: 'vaquero', color: 'denim', warmth: 3 },
  { id: 'bot-negro', slot: 'bottom', sub: 'pantalón', color: 'negro', warmth: 3, formality: 3 },
  { id: 'bot-beige', slot: 'bottom', sub: 'pantalón', color: 'beige', warmth: 3, formality: 3, volume: 'holgado' },
  { id: 'bot-camel', slot: 'bottom', sub: 'falda', color: 'camel', warmth: 2, formality: 3 },
  { id: 'bot-gris', slot: 'bottom', sub: 'pantalón', color: 'gris marengo', warmth: 3, formality: 3 },
  { id: 'bot-marron', slot: 'bottom', sub: 'pantalón', color: 'marrón', warmth: 3, formality: 3 },
  // Vestidos
  { id: 'vest-negro', slot: 'onepiece', sub: 'vestido', color: 'negro', warmth: 2, formality: 3 },
  { id: 'vest-marino', slot: 'onepiece', sub: 'vestido', color: 'azul marino', warmth: 2, formality: 3 },
  // Abrigos
  { id: 'abr-camel', slot: 'outer', sub: 'abrigo', color: 'camel', warmth: 5, formality: 3 },
  { id: 'abr-gabardina', slot: 'outer', sub: 'gabardina', color: 'beige', warmth: 3, formality: 3, tags: ['impermeable'] },
  { id: 'abr-cazadora', slot: 'outer', sub: 'cazadora', color: 'negro', warmth: 2, formality: 2 },
  // Calzado
  { id: 'cal-blancas', slot: 'shoes', sub: 'zapatillas', color: 'blanco', warmth: 2 },
  { id: 'cal-botin', slot: 'shoes', sub: 'botín', color: 'marrón', warmth: 3, formality: 3 },
  { id: 'cal-negras', slot: 'shoes', sub: 'bailarinas', color: 'negro', warmth: 2, formality: 3 },
  // Bolsos y complementos
  { id: 'bol-marron', slot: 'bag', sub: 'bolso', color: 'marrón', warmth: 2, formality: 3 },
  { id: 'acc-panuelo', slot: 'acc', sub: 'pañuelo', color: 'rojo', warmth: 1, formality: 3 },
];

const nombre = (n: string) => {
  const p = PALETTE.find((x) => x.name === n);
  if (!p) throw new Error(`Color fuera de la paleta: ${n}`);
  return p;
};

export type PrendaSembrada = EngineGarment & { hex: string };

export function armarioDePrueba(): PrendaSembrada[] {
  return DEFS.map((d) => {
    const p = nombre(d.color);
    return {
      id: d.id,
      slot: d.slot,
      sub: d.sub,
      colors: [{ name: p.name, lab: hexToLab(p.hex), share: 1 }],
      neutral: p.family === 'neutro',
      pattern: 'liso',
      patternScale: 1,
      formality: d.formality ?? 2,
      warmth: d.warmth ?? 2,
      seasons: [],
      volume: d.volume ?? 'regular',
      texture: d.texture ?? 'lisa',
      tags: d.tags ?? [],
      favorite: false,
      wears: 0,
      hex: p.hex,
    };
  });
}

/** Respuesta de Open-Meteo (forma real de la API) con la fecha de hoy y las temperaturas pedidas. */
export function respuestaPronostico(hoy: string, o: { actual: number; max: number; min: number; lluvia: number; codigo?: number }) {
  return {
    current: { temperature_2m: o.actual, apparent_temperature: o.actual, weather_code: o.codigo ?? 3 },
    daily: {
      time: [hoy],
      temperature_2m_max: [o.max],
      temperature_2m_min: [o.min],
      apparent_temperature_max: [o.max],
      apparent_temperature_min: [o.min],
      precipitation_probability_max: [o.lluvia],
      weather_code: [o.codigo ?? 3],
    },
  };
}

/** Resultado de la geocodificación de Open-Meteo con un lugar inventado (coordenadas sin relación con ningún sitio real). */
export const CIUDAD_DE_PRUEBA = {
  results: [{ id: 1, name: 'Ciudad de Prueba', latitude: 12.5, longitude: 34.5, timezone: 'UTC', country: 'País de Prueba', admin1: 'Región de Prueba' }],
};
