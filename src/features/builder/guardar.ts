// Acceso a datos de Crear: guardar el outfit y pedir al motor que complete los huecos vacíos.
// No cambia el esquema: usa las tablas outfits, swipes y model de la v1 tal cual.
import { useLiveQuery } from 'dexie-react-hooks';
import { db, pedirAlmacenamientoPersistente, type Garment, type Outfit } from '../../db';
import { CONFIG, generate, type Slot } from '../../engine';
import { firma, type Borrador } from './borrador';
import type { Items } from './huecos';

/** Día de hoy en hora local, 'AAAA-MM-DD'. */
export function hoyIso(fecha = new Date()): string {
  return `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}-${String(fecha.getDate()).padStart(2, '0')}`;
}

/** Crea el outfit (source 'manual') o, si ya estaba guardado, guarda los cambios en el mismo. */
export async function guardarOutfit(b: Borrador): Promise<Borrador> {
  const previo = b.guardadoId ? await db.outfits.get(b.guardadoId) : undefined;
  const outfit: Outfit = {
    id: previo?.id ?? crypto.randomUUID(),
    items: { ...b.items },
    tags: [...b.tags],
    favorite: b.favorite,
    source: 'manual',
    createdAt: previo?.createdAt ?? new Date().toISOString(),
  };
  await pedirAlmacenamientoPersistente();
  await db.outfits.put(outfit);
  return { ...b, guardadoId: outfit.id, guardadoFirma: firma(b) };
}

/** Etiquetas ya usadas en otros outfits, para sugerirlas al escribir. */
export function useEtiquetasUsadas(): string[] {
  return (
    useLiveQuery(async () => {
      const claves = await db.outfits.orderBy('tags').uniqueKeys();
      return claves.filter((k): k is string => typeof k === 'string').sort((a, b) => a.localeCompare(b, 'es'));
    }, []) ?? []
  );
}

export type Completado = { items: Items; anadidos: Slot[] } | { error: string };

/**
 * «Completar huecos»: el motor rellena lo que falta respetando las prendas ya elegidas
 * (modo complete). Sin tiempo: Crear no depende de la previsión.
 */
export async function completarHuecos(garments: readonly Garment[], items: Items, fecha = new Date()): Promise<Completado> {
  const hoy = hoyIso(fecha);
  const desde = new Date(fecha.getTime() - CONFIG.learn.dislikeDays * 86_400_000).toISOString();
  const [model, swipes] = await Promise.all([
    db.model.get('model').catch(() => undefined),
    db.swipes.where('at').aboveOrEqual(desde).toArray().catch(() => []),
  ]);
  const r = generate(garments, { mode: 'complete', partial: items, fill: true }, { now: hoy, model: model ?? null, swipes });
  const mejor = r.outfits[0];
  if (!mejor) {
    return { error: r.diagnostics.messages[0] ?? 'No encuentro prendas que combinen con las que has elegido.' };
  }
  const anadidos = (Object.keys(mejor.items) as Slot[]).filter((s) => !items[s]);
  return { items: { ...mejor.items }, anadidos };
}
