// Tipos del motor de estilismo (PLAN §6). El motor es TypeScript puro: recibe datos y devuelve
// resultados, sin React ni IndexedDB. Los tipos son estructurales: un `Garment` de la base de
// datos (src/db/schema.ts) encaja aquí sin conversión (lo vigila tests/unit/engine/tipos.test.ts).
import type { Lab } from './color';

export const SLOTS = ['top', 'bottom', 'onepiece', 'outer', 'shoes', 'bag', 'acc'] as const;
export type Slot = (typeof SLOTS)[number];
export type Season = 'primavera' | 'verano' | 'otoño' | 'invierno';

export type EngineColor = { name: string; lab: Lab; share: number };

export type EngineGarment = {
  id: string;
  slot: Slot;
  sub: string;
  colors: EngineColor[];
  neutral: boolean;
  pattern: 'liso' | 'rayas' | 'cuadros' | 'floral' | 'topos' | 'otro';
  patternScale: 1 | 2 | 3;
  formality: 1 | 2 | 3 | 4 | 5;
  warmth: 1 | 2 | 3 | 4 | 5;
  seasons: Season[];
  volume: 'ajustado' | 'regular' | 'holgado';
  texture: 'lisa' | 'punto' | 'densa' | 'brillante';
  tags: string[];
  favorite: boolean;
  wears: number;
  lastWorn?: string;
};

/** Tiempo del día: temperaturas aparentes (°C) y probabilidad de lluvia (%). */
export type Weather = { apparentMax: number; apparentMin: number; rainProb?: number };

/** Umbrales de temperatura editables en Ajustes > Avanzado (PLAN §6.1). */
export type TemperatureThresholds = {
  /** Con una temperatura aparente máxima menor que esto, el abrigo es obligatorio. */
  outerRequiredBelow: number;
  /** Con una temperatura aparente máxima de esto o más, solo se admite un abrigo ligero. */
  outerLightFrom: number;
  /** Con una temperatura aparente mínima menor que esto, hace falta abrigo de verdad (warmth). */
  coldBelow: number;
};

export type SwipeLite = { outfitKey: string; liked: boolean; at: string };

/** Estado del modelo aprendido (la fila `model` de Dexie sin la clave). */
export type ModelState = { w: Record<string, number>; n: number };

export const TERMS = ['color', 'formality', 'silhouette', 'texture', 'weather', 'novelty', 'learned'] as const;
export type Term = (typeof TERMS)[number];

export type Formalidad = 'casual' | 'arreglado' | 'de vestir';
export type Abrigo = 'fresco' | 'entretiempo' | 'abrigo';

export type IncludeRule = { slot?: Slot; sub?: string; color?: string };
export type Constraints = {
  include?: IncludeRule[];
  excludeColors?: string[];
  preferColor?: string;
  formality?: Formalidad;
  warmth?: Abrigo;
  occasion?: string;
};

export type Request =
  | { mode: 'today' }
  | { mode: 'anchor'; anchorId: string }
  | { mode: 'constraints'; constraints: Constraints }
  /** `fill` (por defecto true) rellena también bolso y accesorio vacíos con lo mejor que encaje. */
  | { mode: 'complete'; partial: Partial<Record<Slot, string>>; fill?: boolean };

export type EngineContext = {
  /** Día de hoy, 'AAAA-MM-DD' (o ISO completo). */
  now: string;
  weather?: Weather | null;
  /** Por defecto, la estación del día `now`. */
  season?: Season;
  /** Semilla de las partes aleatorias (mazo, exploración). Por defecto 0. */
  seed?: number;
  /** Swipes recientes: los dislikes de los últimos 30 días excluyen esa combinación. */
  swipes?: readonly SwipeLite[];
  /** Modelo aprendido. Sin modelo (o con menos de 15 swipes) el término aprendido vale 0,5. */
  model?: ModelState | null;
  temperature?: Partial<TemperatureThresholds>;
};

export type RuleCode =
  | 'base'
  | 'outerRequired'
  | 'outerTooWarm'
  | 'cold'
  | 'season'
  | 'formality'
  | 'patternScale'
  | 'patternCount'
  | 'strongColors'
  | 'redGreen'
  | 'redPink'
  | 'anchor'
  | 'recent'
  | 'excludedColor'
  | 'include'
  | 'formalityBand'
  | 'warmthBand'
  | 'pinned'
  | 'disliked';

export type ReasonKind =
  | 'redAccent'
  | 'classicTrio'
  | 'sameTone'
  | 'coolTogether'
  | 'warmTogether'
  | 'silhouette'
  | 'coldWeather'
  | 'hotWeather'
  | 'rain'
  | 'longUnworn'
  | 'neverWorn'
  | 'anchor'
  | 'learned'
  | 'neutrals'
  | 'balanced';

export type OutfitMeta = {
  chromatic: number;
  neutralOnly: boolean;
  redAccent: boolean;
  /** Dos cromáticos con armonía alta (≥ 0,6). */
  harmonicPair: boolean;
};

export type ScoredOutfit = {
  /** Ids ordenados y unidos con «+» (PLAN §4). */
  key: string;
  items: Partial<Record<Slot, string>>;
  score: number;
  parts: Record<Term, number>;
  /** Probabilidad de gustar según el modelo (0,5 si aún está en arranque en frío). */
  p: number;
  reason: string;
  reasonKind: ReasonKind;
  colorNames: string[];
  meta: OutfitMeta;
};

export type Diagnostics = {
  garmentCount: number;
  /** Prendas elegibles por hueco tras los filtros por prenda. */
  candidates: Record<Slot, number>;
  coreCount: number;
  completed: number;
  /** Cuántas combinaciones descartó cada regla dura. */
  blockedBy: Partial<Record<RuleCode, number>>;
  coldStart: boolean;
  noWeather: boolean;
  /** Explicaciones en español de por qué no hay (más) propuestas. */
  messages: string[];
};

export type GenerateResult = { outfits: ScoredOutfit[]; diagnostics: Diagnostics };
