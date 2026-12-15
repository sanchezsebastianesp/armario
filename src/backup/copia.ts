// Copia de seguridad (H7): construir, validar y fusionar. Sin acceso a Dexie: todo puro y probable en Node.
import { base64ABlob, blobABase64 } from './blobs';
import {
  copiaSchema,
  FORMATO_APP,
  FORMATO_VERSION,
  sobreSchema,
  type CopiaArchivo,
} from './format';
import type { Garment, ModelRow, Outfit, SettingRow, Swipe, Wear } from '../db/schema';

/** Las tablas tal como viven en Dexie (con Blob). */
export type Tablas = {
  garments: Garment[];
  outfits: Outfit[];
  swipes: Swipe[];
  wears: Wear[];
  model: ModelRow[];
  settings: SettingRow[];
};

export const CLAVE_ULTIMA_COPIA = 'lastBackup';

export async function tablasAArchivo(tablas: Tablas, ahora = new Date()): Promise<CopiaArchivo> {
  const garments = await Promise.all(
    tablas.garments.map(async (g) => ({
      ...g,
      photo: await blobABase64(g.photo),
      cutout: g.cutout ? await blobABase64(g.cutout) : null,
    })),
  );
  return {
    app: FORMATO_APP,
    version: FORMATO_VERSION,
    exportedAt: ahora.toISOString(),
    tables: { ...tablas, garments },
  };
}

export function archivoATablas(copia: CopiaArchivo): Tablas {
  const t = copia.tables;
  return {
    ...t,
    garments: t.garments.map((g) => ({
      ...g,
      photo: base64ABlob(g.photo),
      cutout: g.cutout ? base64ABlob(g.cutout) : null,
    })),
  };
}

export function serializar(copia: CopiaArchivo): string {
  return JSON.stringify(copia);
}

export type Lectura = { ok: true; copia: CopiaArchivo } | { ok: false; mensaje: string; /** Dónde falla, para quien depure; no se enseña a la usuaria. */ detalle?: string };

const NO_ES_COPIA = 'Este archivo no parece una copia de Armario. Elige el .json que guardaste desde Ajustes.';

/** Valida el texto entero antes de que nadie toque la base de datos. */
export function leerCopia(texto: string): Lectura {
  let json: unknown;
  try {
    json = JSON.parse(texto);
  } catch {
    return { ok: false, mensaje: 'No se puede leer este archivo: está dañado o no es una copia de Armario.' };
  }
  const sobre = sobreSchema.safeParse(json);
  if (!sobre.success) return { ok: false, mensaje: NO_ES_COPIA };
  const { version } = sobre.data;
  if (version > FORMATO_VERSION) {
    return {
      ok: false,
      mensaje: `Esta copia se hizo con una versión más nueva de Armario (formato ${version}). Actualiza la app y vuelve a intentarlo.`,
    };
  }
  if (version < 1) {
    return { ok: false, mensaje: `No reconozco el formato ${version} de esta copia, así que no la he importado.` };
  }
  const completa = copiaSchema.safeParse(json);
  if (!completa.success) {
    const fallo = completa.error.issues[0];
    const donde = fallo?.path.join(' › ') ?? 'desconocido';
    return { ok: false, mensaje: 'La copia está dañada o incompleta. No he cambiado nada.', detalle: `falla en: ${donde}` };
  }
  return { ok: true, copia: completa.data };
}

export function resumen(copia: CopiaArchivo) {
  return {
    prendas: copia.tables.garments.length,
    outfits: copia.tables.outfits.length,
    fecha: copia.exportedAt,
  };
}

// --- Fusión ---------------------------------------------------------------------------------

export type Plan = {
  garments: Garment[];
  outfits: Outfit[];
  swipes: Swipe[];
  wears: Wear[];
  model: ModelRow[];
  settings: SettingRow[];
  /** Cuántas filas ya estaban y se han dejado como están. */
  omitidas: number;
};

const firmaSwipe = (s: Swipe) => `${s.outfitKey}|${s.at}|${s.liked}`;
const firmaWear = (w: Wear) => `${w.date}|${w.outfitId ?? ''}|${[...w.garmentIds].sort().join(',')}|${w.status}`;

const sinId = <T extends { id?: number }>(fila: T): T => {
  const { id: _id, ...resto } = fila;
  return resto as T;
};

/** Qué hay que añadir al fusionar: lo local manda, sin duplicar ids. */
export function planFusion(local: Tablas, entrante: Tablas): Plan {
  const idsPrendas = new Set(local.garments.map((g) => g.id));
  const idsOutfits = new Set(local.outfits.map((o) => o.id));
  const firmasSwipes = new Set(local.swipes.map(firmaSwipe));
  const firmasWears = new Set(local.wears.map(firmaWear));
  const clavesAjustes = new Set(local.settings.map((s) => s.key));
  let omitidas = 0;

  const nuevos = <T>(filas: T[], yaEsta: (f: T) => boolean): T[] =>
    filas.filter((f) => {
      if (yaEsta(f)) {
        omitidas++;
        return false;
      }
      return true;
    });

  const plan: Plan = {
    garments: nuevos(entrante.garments, (g) => idsPrendas.has(g.id)),
    outfits: nuevos(entrante.outfits, (o) => idsOutfits.has(o.id)),
    swipes: nuevos(entrante.swipes, (s) => firmasSwipes.has(firmaSwipe(s))).map(sinId),
    wears: nuevos(entrante.wears, (w) => firmasWears.has(firmaWear(w))).map(sinId),
    model: local.model.length ? [] : entrante.model,
    settings: nuevos(entrante.settings, (s) => clavesAjustes.has(s.key) || s.key === CLAVE_ULTIMA_COPIA),
    omitidas: 0,
  };
  plan.omitidas = omitidas;
  return plan;
}

/** La fecha de copia más reciente entre la local y la del archivo importado. */
export function ultimaCopiaTras(local: unknown, delArchivo: string): string {
  return typeof local === 'string' && local > delArchivo ? local : delArchivo;
}
