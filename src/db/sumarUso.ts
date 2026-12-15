// Única vía de escritura para sumar un uso a las prendas (`wears` + `lastWorn`). La usan «Me lo pongo hoy»
// (./hoy.ts) y el Diario (features/calendar/registro.ts): así un outfit puesto no se cuenta dos veces.
// Las cuentas puras están en ./usos.ts. Debe llamarse dentro de una transacción que incluya `garments`.
import { db } from './index';
import { sumarUso } from './usos';

export async function sumarUsoAPrendas(garmentIds: readonly string[], fecha: string): Promise<void> {
  const prendas = await db.garments.bulkGet([...garmentIds]);
  for (const g of prendas) {
    if (g) await db.garments.update(g.id, sumarUso(g, fecha));
  }
}
