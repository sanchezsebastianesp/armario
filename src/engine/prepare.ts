// Prepara el armario para el motor: sanea los datos, resuelve la familia de cada color y deja
// las prendas indexadas por hueco. Se hace una vez al cargar o al cambiar el armario (PLAN §6.3).
import { CONFIG } from './config';
import { chroma, hexToLab, type Lab } from './color';
import { esNeutro } from './extractColor';
import { PALETTE, type Temperature } from './palette';
import { parseDay } from './time';
import { SLOTS, type EngineGarment, type Season, type Slot } from './types';

export type ColorRef = {
  name: string;
  lab: Lab;
  share: number;
  neutral: boolean;
  /** No neutro y con C* mayor que el umbral. */
  strong: boolean;
  chroma: number;
  temperature: Temperature;
  red: boolean;
  green: boolean;
  pink: boolean;
};

export type PG = {
  idx: number;
  id: string;
  slot: Slot;
  sub: string;
  subNorm: string;
  formality: number;
  warmth: number;
  seasons: readonly Season[];
  volume: EngineGarment['volume'];
  texture: EngineGarment['texture'];
  pattern: EngineGarment['pattern'];
  patternScale: number;
  wears: number;
  lastWornDay: number | null;
  nonSolid: boolean;
  /** Estampado protagonista (escala 3 en una prenda no lisa). */
  protagonist: boolean;
  /** Colores con peso suficiente; el primero es el principal. */
  colors: ColorRef[];
  main: ColorRef;
  tags: readonly string[];
  favorite: boolean;
};

export type Closet = {
  all: PG[];
  byId: Map<string, PG>;
  bySlot: Record<Slot, PG[]>;
};

const SEASONS: readonly Season[] = ['primavera', 'verano', 'otoño', 'invierno'];
const TEMPERATURE = new Map(PALETTE.map((p) => [p.name, p.temperature]));
const LAB_POR_NOMBRE = new Map<string, Lab>(PALETTE.map((p) => [p.name, hexToLab(p.hex)]));
const MAIN_SLOTS = new Set<Slot>(['top', 'bottom', 'onepiece']);

export const isMainSlot = (slot: Slot) => MAIN_SLOTS.has(slot);

const clampInt = (v: unknown, min: number, max: number, fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : fallback;

/** Minúsculas, sin acentos y sin espacios sobrantes: "Pantalón  Vaquero" → "pantalon vaquero". */
export function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function isLab(v: unknown): v is Lab {
  return Array.isArray(v) && v.length === 3 && v.every((n) => typeof n === 'number' && Number.isFinite(n));
}

function colorRef(name: string, lab: Lab, share: number): ColorRef {
  const c = chroma(lab);
  const neutral = esNeutro(name, lab);
  const { reds, greens, pinks } = CONFIG.color;
  return {
    name,
    lab,
    share,
    neutral,
    strong: !neutral && c > CONFIG.color.strongChroma,
    chroma: c,
    temperature: TEMPERATURE.get(name) ?? '—',
    red: reds.includes(name),
    green: greens.includes(name),
    pink: pinks.includes(name),
  };
}

function sanitizeColors(g: EngineGarment): ColorRef[] {
  const raw = (Array.isArray(g.colors) ? g.colors : [])
    .filter((c) => c && typeof c.name === 'string' && c.name !== '')
    .map((c) => ({
      name: c.name,
      // Lab corrupto: se recupera de la paleta por el nombre; si no existe, el color no cuenta.
      lab: isLab(c.lab) ? c.lab : (LAB_POR_NOMBRE.get(c.name) ?? null),
      share: typeof c.share === 'number' && Number.isFinite(c.share) && c.share > 0 ? c.share : 0,
    }))
    .filter((c): c is { name: string; lab: Lab; share: number } => c.lab !== null);
  if (raw.length === 0) return [colorRef('sin color', [50, 0, 0], 1)];
  // Si ninguna cuota es válida se reparten a partes iguales; si no, las de cuota 0 no cuentan.
  const sinCuotas = raw.every((c) => c.share === 0);
  const usable = sinCuotas ? raw.map((c) => ({ ...c, share: 1 })) : raw.filter((c) => c.share > 0);
  const total = usable.reduce((s, c) => s + c.share, 0);
  const refs = usable
    .map((c) => colorRef(c.name, c.lab, c.share / total))
    .sort((a, b) => b.share - a.share);
  // Mismo nombre repetido (p. ej. dos grupos "negro"): se funde en el primero.
  const merged: ColorRef[] = [];
  for (const c of refs) {
    const prev = merged.find((m) => m.name === c.name);
    if (prev) prev.share += c.share;
    else merged.push({ ...c });
  }
  merged.sort((a, b) => b.share - a.share);
  const significant = merged.filter((c, i) => i === 0 || c.share >= CONFIG.color.significantShare);
  return significant;
}

export function prepararPrenda(g: EngineGarment, idx: number): PG {
  const colors = sanitizeColors(g);
  const pattern = g.pattern ?? 'liso';
  const patternScale = clampInt(g.patternScale, 1, 3, 1);
  const nonSolid = pattern !== 'liso';
  return {
    idx,
    id: g.id,
    slot: g.slot,
    sub: typeof g.sub === 'string' ? g.sub : '',
    subNorm: normalizar(typeof g.sub === 'string' ? g.sub : ''),
    formality: clampInt(g.formality, 1, 5, 3),
    warmth: clampInt(g.warmth, 1, 5, 3),
    seasons: (Array.isArray(g.seasons) ? g.seasons : []).filter((s): s is Season => SEASONS.includes(s)),
    volume: g.volume ?? 'regular',
    texture: g.texture ?? 'lisa',
    pattern,
    patternScale,
    wears: typeof g.wears === 'number' && Number.isFinite(g.wears) && g.wears > 0 ? g.wears : 0,
    lastWornDay: parseDay(g.lastWorn),
    nonSolid,
    protagonist: nonSolid && patternScale === 3,
    colors,
    main: colors[0],
    tags: Array.isArray(g.tags) ? g.tags : [],
    favorite: g.favorite === true,
  };
}

/** Prepara el armario. Descarta prendas con hueco desconocido o ids repetidos (se queda con la primera). */
export function prepararArmario(garments: readonly EngineGarment[]): Closet {
  const bySlot = Object.fromEntries(SLOTS.map((s) => [s, [] as PG[]])) as Record<Slot, PG[]>;
  const byId = new Map<string, PG>();
  const all: PG[] = [];
  for (const g of garments) {
    if (!g || typeof g.id !== 'string' || byId.has(g.id) || !(SLOTS as readonly string[]).includes(g.slot)) continue;
    const pg = prepararPrenda(g, all.length);
    all.push(pg);
    byId.set(pg.id, pg);
    bySlot[pg.slot].push(pg);
  }
  return { all, byId, bySlot };
}
