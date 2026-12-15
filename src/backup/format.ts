// Formato de la copia de seguridad (H7): un único .json con todas las tablas de Dexie.
// Las fotos (Blob) viajan en base64. `version` cambia solo si el formato deja de ser compatible.
import { z } from 'zod';
import { SLOTS } from '../db/schema';

export const FORMATO_APP = 'armario';
export const FORMATO_VERSION = 1;

const BASE64 = /^[A-Za-z0-9+/]*={0,2}$/;
const blobSchema = z.object({
  type: z.string(),
  data: z.string().regex(BASE64, 'base64 no válido').refine((d) => d.length % 4 === 0, 'base64 no válido'),
});

const colorSchema = z.object({
  name: z.string(),
  lab: z.tuple([z.number(), z.number(), z.number()]),
  share: z.number(),
});
const slotSchema = z.enum(SLOTS);
const nivel = z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]);

export const garmentSchema = z.object({
  id: z.string().min(1),
  slot: slotSchema,
  sub: z.string(),
  photo: blobSchema,
  cutout: blobSchema.nullable(),
  colors: z.array(colorSchema),
  neutral: z.boolean(),
  pattern: z.enum(['liso', 'rayas', 'cuadros', 'floral', 'topos', 'otro']),
  patternScale: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  formality: nivel,
  warmth: nivel,
  seasons: z.array(z.enum(['primavera', 'verano', 'otoño', 'invierno'])),
  volume: z.enum(['ajustado', 'regular', 'holgado']),
  texture: z.enum(['lisa', 'punto', 'densa', 'brillante']),
  tags: z.array(z.string()),
  favorite: z.boolean(),
  tagStatus: z.enum(['manual', 'ia', 'pendiente']),
  wears: z.number(),
  lastWorn: z.string().optional(),
  createdAt: z.string(),
});

export const outfitSchema = z.object({
  id: z.string().min(1),
  items: z.partialRecord(slotSchema, z.string()),
  tags: z.array(z.string()),
  favorite: z.boolean(),
  source: z.enum(['manual', 'motor', 'texto', 'ancla']),
  reason: z.string().optional(),
  createdAt: z.string(),
});

export const swipeSchema = z.object({
  id: z.number().optional(),
  outfitKey: z.string(),
  liked: z.boolean(),
  at: z.string(),
  features: z.array(z.string()),
  /** 1,5 si fue «Me lo pongo hoy»; si falta, vale 1. Sin esto la importación lo borraba. */
  peso: z.number().optional(),
});

export const wearSchema = z.object({
  id: z.number().optional(),
  date: z.string(),
  outfitId: z.string().optional(),
  garmentIds: z.array(z.string()),
  status: z.enum(['puesto', 'planeado']),
});

export const modelSchema = z.object({
  key: z.literal('model'),
  w: z.record(z.string(), z.number()),
  n: z.number(),
});

export const settingSchema = z.object({ key: z.string().min(1), value: z.unknown() });

/** Solo el sobre: se mira antes que el resto para dar un mensaje claro si la versión no es la nuestra. */
export const sobreSchema = z.object({
  app: z.literal(FORMATO_APP),
  version: z.number().int(),
  exportedAt: z.string(),
});

export const copiaSchema = sobreSchema.extend({
  tables: z.object({
    garments: z.array(garmentSchema),
    outfits: z.array(outfitSchema),
    swipes: z.array(swipeSchema),
    wears: z.array(wearSchema),
    model: z.array(modelSchema),
    settings: z.array(settingSchema),
  }),
});

export type CopiaArchivo = z.infer<typeof copiaSchema>;
export type TablasArchivo = CopiaArchivo['tables'];
