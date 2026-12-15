// Cuentas de uso del Diario, puras (se prueban sin IndexedDB): al marcar un día como «Me lo puse»
// cada prenda suma un uso y su `lastWorn` avanza; al deshacerlo, se resta.
import { SLOTS, type Garment, type Outfit, type Wear } from '../../db/schema';

export type Estado = Wear['status'];
type PrendaUso = Pick<Garment, 'id' | 'wears' | 'lastWorn'>;
type UsoLite = Pick<Wear, 'date' | 'garmentIds' | 'status'>;

const dia = (iso: string | undefined) => (iso ?? '').slice(0, 10);

/** Ids de las prendas del outfit que siguen en el armario, en el orden de los huecos. */
export function prendasDeOutfit(outfit: Pick<Outfit, 'items'>, existentes: ReadonlySet<string>): string[] {
  const out: string[] = [];
  for (const slot of SLOTS) {
    const id = outfit.items[slot];
    if (id && existentes.has(id) && !out.includes(id)) out.push(id);
  }
  return out;
}

/** Un uso más: `wears` + 1 y `lastWorn` pasa a la fecha si es más reciente. */
export function sumarUso(g: PrendaUso, fecha: string): Pick<Garment, 'wears' | 'lastWorn'> {
  const wears = (Number.isFinite(g.wears) ? g.wears : 0) + 1;
  const lastWorn = dia(g.lastWorn) >= dia(fecha) ? g.lastWorn : dia(fecha);
  return { wears, lastWorn };
}

/**
 * Un uso menos al deshacer un «Me lo puse» de `fecha`. Si `lastWorn` era ese día, pasa al uso
 * puesto más reciente que queda en el diario (o se borra si no queda ninguno).
 */
export function restarUso(g: PrendaUso, fecha: string, quedan: readonly UsoLite[]): Pick<Garment, 'wears' | 'lastWorn'> {
  const wears = Math.max(0, (Number.isFinite(g.wears) ? g.wears : 0) - 1);
  if (dia(g.lastWorn) !== dia(fecha)) return { wears, lastWorn: g.lastWorn };
  let ultimo: string | undefined;
  for (const w of quedan) {
    if (w.status !== 'puesto' || !w.garmentIds.includes(g.id)) continue;
    if (ultimo === undefined || dia(w.date) > ultimo) ultimo = dia(w.date);
  }
  return { wears, lastWorn: ultimo };
}

/** Cuánto cambia el uso de cada prenda al pasar de un estado a otro (null = sin apunte). */
export function deltaDeUso(antes: Estado | null, despues: Estado | null): -1 | 0 | 1 {
  const a = antes === 'puesto' ? 1 : 0;
  const d = despues === 'puesto' ? 1 : 0;
  return (d - a) as -1 | 0 | 1;
}
