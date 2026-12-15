// Apuntes del Diario (tabla `wears`). Al marcar un día como «Me lo puse» se suma un uso a cada
// prenda y se actualiza su `lastWorn`; al deshacerlo, se resta. Las cuentas están en ./usos.ts
// y aquí se aplican dentro de una transacción.
import { db, type Garment } from '../../db';
import { sumarUsoAPrendas } from '../../db/sumarUso';
import { hoyIso } from './fechas';
import { deltaDeUso, prendasDeOutfit, restarUso, type Estado } from './usos';

export type { Estado } from './usos';
export { prendasDeOutfit } from './usos';

/** Error con un mensaje listo para enseñar a la usuaria. */
export class ErrorDiario extends Error {}

function comprobarFecha(fecha: string, estado: Estado, hoy: string): void {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) throw new ErrorDiario('La fecha no es válida. Elige un día de la semana.');
  if (estado === 'puesto' && fecha > hoy) {
    throw new ErrorDiario('Ese día aún no ha llegado. Apúntalo como planeado y márcalo cuando te lo pongas.');
  }
}

async function aplicarDelta(garmentIds: readonly string[], fecha: string, delta: -1 | 0 | 1, sinWearId?: number) {
  if (delta === 0) return;
  if (delta > 0) return sumarUsoAPrendas(garmentIds, fecha);
  const prendas = (await db.garments.bulkGet([...garmentIds])).filter((g): g is Garment => g !== undefined);
  const quedan = (await db.wears.where('status').equals('puesto').toArray()).filter((w) => w.id !== sinWearId);
  for (const g of prendas) await db.garments.update(g.id, restarUso(g, fecha, quedan));
}

const tablas = () => [db.wears, db.garments, db.outfits];

/**
 * Apunta un outfit guardado en un día. Si ese outfit ya estaba apuntado ese día, solo cambia su
 * estado (así no se cuenta dos veces). Devuelve qué ha pasado.
 */
export async function apuntar(
  { fecha, outfitId, estado }: { fecha: string; outfitId: string; estado: Estado },
  hoy: string = hoyIso(),
): Promise<'nuevo' | 'cambiado' | 'igual'> {
  comprobarFecha(fecha, estado, hoy);
  return db.transaction('rw', tablas(), async () => {
    const outfit = await db.outfits.get(outfitId);
    if (!outfit) throw new ErrorDiario('Ese outfit ya no existe. Elige otro de la lista.');
    const previo = (await db.wears.where('date').startsWith(fecha).toArray()).find((w) => w.outfitId === outfitId);
    if (previo?.id !== undefined) {
      if (previo.status === estado) return 'igual';
      await db.wears.update(previo.id, { status: estado });
      await aplicarDelta(previo.garmentIds, fecha, deltaDeUso(previo.status, estado), previo.id);
      return 'cambiado';
    }
    const existentes = new Set(
      (await db.garments.bulkGet(Object.values(outfit.items).filter((id): id is string => !!id)))
        .filter((g): g is Garment => g !== undefined)
        .map((g) => g.id),
    );
    const garmentIds = prendasDeOutfit(outfit, existentes);
    if (garmentIds.length === 0) throw new ErrorDiario('Las prendas de ese outfit ya no están en tu armario. Elige otro.');
    await db.wears.add({ date: fecha, outfitId, garmentIds, status: estado });
    await aplicarDelta(garmentIds, fecha, deltaDeUso(null, estado));
    return 'nuevo';
  });
}

/** Cambia un apunte de «Planeado» a «Me lo puse» o al revés. */
export async function cambiarEstado(wearId: number, estado: Estado, hoy: string = hoyIso()): Promise<void> {
  await db.transaction('rw', tablas(), async () => {
    const w = await db.wears.get(wearId);
    if (!w) throw new ErrorDiario('Ese apunte ya no está en el diario.');
    comprobarFecha(w.date.slice(0, 10), estado, hoy);
    if (w.status === estado) return;
    await db.wears.update(wearId, { status: estado });
    await aplicarDelta(w.garmentIds, w.date, deltaDeUso(w.status, estado), wearId);
  });
}

/** Quita un apunte del diario y, si era «Me lo puse», devuelve el uso a sus prendas. */
export async function quitar(wearId: number): Promise<void> {
  await db.transaction('rw', tablas(), async () => {
    const w = await db.wears.get(wearId);
    if (!w) return;
    await db.wears.delete(wearId);
    await aplicarDelta(w.garmentIds, w.date, deltaDeUso(w.status, null), wearId);
  });
}
