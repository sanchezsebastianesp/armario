// Lecturas en vivo del Diario y de Estadísticas. Viven aquí (y no en src/db) para no chocar
// con otras ramas que también amplían la capa de datos.
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Garment, type Outfit, type Wear } from '../../db';

/**
 * Apuntes entre dos días incluidos, en orden de fecha. `date` puede llegar como 'AAAA-MM-DD' o
 * como ISO completo: se compara por prefijo para no perder los del último día.
 */
export function useWearsEntre(desde: string, hasta: string): Wear[] | undefined {
  return useLiveQuery(
    () => db.wears.where('date').between(desde, `${hasta}\uffff`, true, true).sortBy('date'),
    [desde, hasta],
  );
}

/** Día 'AAAA-MM-DD' de un apunte, venga como venga la fecha. */
export const diaDe = (w: Pick<Wear, 'date'>) => w.date.slice(0, 10);

/** Todo el diario (para las estadísticas). */
export function useWears(): Wear[] | undefined {
  return useLiveQuery(() => db.wears.toArray(), []);
}

/** Outfits guardados: favoritos primero y, dentro, los más nuevos antes. */
export function useOutfits(): Outfit[] | undefined {
  return useLiveQuery(async () => {
    const all = await db.outfits.toArray();
    return all.sort(
      (a, b) => Number(b.favorite) - Number(a.favorite) || b.createdAt.localeCompare(a.createdAt),
    );
  }, []);
}

export function porId<T extends { id: string }>(xs: readonly T[] | undefined): Map<string, T> {
  return new Map((xs ?? []).map((x) => [x.id, x]));
}

/** Prendas de una lista de ids que siguen existiendo, en el mismo orden. */
export function resolver(ids: readonly string[], prendas: ReadonlyMap<string, Garment>): Garment[] {
  return ids.map((id) => prendas.get(id)).filter((g): g is Garment => g !== undefined);
}
