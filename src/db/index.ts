// Acceso a IndexedDB (Dexie). Todo local: ninguna prenda sale del dispositivo.
import { useLiveQuery } from 'dexie-react-hooks';
import { ArmarioDB, type Garment } from './schema';

export * from './schema';

export const db = new ArmarioDB();

/** Pide al navegador que no borre los datos ante presión de almacenamiento. Best effort. */
export async function pedirAlmacenamientoPersistente(): Promise<boolean> {
  try {
    if (await navigator.storage?.persisted?.()) return true; // ya concedido: no se vuelve a pedir
    if (navigator.storage?.persist) return await navigator.storage.persist();
  } catch {
    /* sin soporte o denegado: la app sigue funcionando */
  }
  return false;
}

export async function guardarPrenda(garment: Garment): Promise<void> {
  await db.garments.put(garment);
}

export async function cambiarFavorita(id: string, favorite: boolean): Promise<void> {
  await db.garments.update(id, { favorite });
}

export async function borrarPrenda(id: string): Promise<void> {
  await db.garments.delete(id);
}

/** Todas las prendas, más nuevas primero. */
export function useGarments(): Garment[] | undefined {
  return useLiveQuery(async () => {
    const all = await db.garments.toArray();
    return all.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, []);
}

export function useGarmentCount(): number | undefined {
  return useLiveQuery(() => db.garments.count(), []);
}
