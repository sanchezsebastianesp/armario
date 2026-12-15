// Modelo de datos (PLAN §4, Dexie v1). Las fotos son Blob: viven en IndexedDB, no en la red.
import Dexie, { type EntityTable } from 'dexie';
import { temporadasDesde } from './temporadas';

export const SLOTS = ['top', 'bottom', 'onepiece', 'outer', 'shoes', 'bag', 'acc'] as const;
export type Slot = (typeof SLOTS)[number];

export type Lab = [number, number, number];
export type ColorInfo = { name: string; lab: Lab; share: number };
export type Formality = 1 | 2 | 3 | 4 | 5;
export type Warmth = 1 | 2 | 3 | 4 | 5;
export type Season = 'primavera' | 'verano' | 'otoño' | 'invierno';

export type Garment = {
  id: string;
  slot: Slot;
  sub: string;
  photo: Blob;
  cutout: Blob | null;
  colors: ColorInfo[];
  neutral: boolean;
  pattern: 'liso' | 'rayas' | 'cuadros' | 'floral' | 'topos' | 'otro';
  patternScale: 1 | 2 | 3;
  formality: Formality;
  warmth: Warmth;
  seasons: Season[];
  volume: 'ajustado' | 'regular' | 'holgado';
  texture: 'lisa' | 'punto' | 'densa' | 'brillante';
  tags: string[];
  favorite: boolean;
  /** `'ia'` queda reservado para copias antiguas: la v1 etiqueta siempre a mano. */
  tagStatus: 'manual' | 'ia' | 'pendiente';
  wears: number;
  lastWorn?: string;
  createdAt: string;
};

export type Outfit = {
  id: string;
  items: Partial<Record<Slot, string>>;
  tags: string[];
  favorite: boolean;
  source: 'manual' | 'motor' | 'texto' | 'ancla';
  reason?: string;
  createdAt: string;
};

/** `peso`: 1,5 si fue "me lo pongo hoy" (el motor no lo aplica solo); ausente = 1. */
export type Swipe = { id?: number; outfitKey: string; liked: boolean; at: string; features: string[]; peso?: number };
export type Wear = { id?: number; date: string; outfitId?: string; garmentIds: string[]; status: 'puesto' | 'planeado' };
export type ModelRow = { key: 'model'; w: Record<string, number>; n: number };
export type SettingRow = { key: string; value: unknown };

export class ArmarioDB extends Dexie {
  garments!: EntityTable<Garment, 'id'>;
  outfits!: EntityTable<Outfit, 'id'>;
  swipes!: EntityTable<Swipe, 'id'>;
  wears!: EntityTable<Wear, 'id'>;
  model!: EntityTable<ModelRow, 'key'>;
  settings!: EntityTable<SettingRow, 'key'>;

  constructor(name = 'armario') {
    super(name);
    this.version(1).stores({
      garments: 'id, slot, favorite, *tags, tagStatus, lastWorn',
      outfits: 'id, favorite, *tags, createdAt',
      swipes: '++id, outfitKey, at',
      wears: '++id, date, status',
      model: 'key',
      settings: 'key',
    });
    // v2 (H9): las temporadas de «Entretiempo» dejaban fuera el invierno. Se recalculan con la regla nueva
    // (el usuario nunca las edita, así que no se pierde nada).
    this.version(2)
      .stores({})
      .upgrade((tx) =>
        tx
          .table<Garment, string>('garments')
          .toCollection()
          .modify((g) => {
            g.seasons = temporadasDesde(g.warmth, g.slot);
          }),
      );
  }
}
