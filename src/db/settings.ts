// Ajustes del dispositivo (tabla `settings`): ubicación para el tiempo y su caché.
// La ubicación vive solo aquí, en IndexedDB de este móvil: nunca en el código ni en el repo.
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './index';

export const AJUSTE_UBICACION = 'location';
export const AJUSTE_TIEMPO = 'weatherCache';

export async function leerAjuste<T>(key: string): Promise<T | undefined> {
  const fila = await db.settings.get(key);
  return fila?.value as T | undefined;
}

export async function guardarAjuste(key: string, value: unknown): Promise<void> {
  await db.settings.put({ key, value });
}

export async function borrarAjuste(key: string): Promise<void> {
  await db.settings.delete(key);
}

/** Valor de un ajuste en vivo: `undefined` mientras carga y `null` si no existe. */
export function useAjuste<T>(key: string): T | null | undefined {
  return useLiveQuery(async () => ((await db.settings.get(key))?.value as T | undefined) ?? null, [key]);
}
