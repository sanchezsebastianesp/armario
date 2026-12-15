// Outfit que se está montando en Crear. Sobrevive a cambiar de pestaña (por ejemplo, ir a Armario a
// añadir una prenda y volver) y a recargar la pestaña: se guarda en sessionStorage, no en la base de datos.
import { useSyncExternalStore } from 'react';
import { z } from 'zod';
import { SLOTS } from '../../db';
import type { Items } from './huecos';

export type Borrador = {
  items: Items;
  tags: string[];
  favorite: boolean;
  /** Id del outfit ya guardado que se está editando, o null si aún no se ha guardado. */
  guardadoId: string | null;
  /** Firma de lo guardado, para saber si hay cambios sin guardar. */
  guardadoFirma: string | null;
};

const CLAVE = 'armario.crear.borrador';

export const BORRADOR_VACIO: Borrador = { items: {}, tags: [], favorite: false, guardadoId: null, guardadoFirma: null };

const esquema = z.object({
  items: z.partialRecord(z.enum(SLOTS), z.string()),
  tags: z.array(z.string()),
  favorite: z.boolean(),
  guardadoId: z.string().nullable(),
  guardadoFirma: z.string().nullable(),
});

function cargar(): Borrador {
  try {
    const crudo = sessionStorage.getItem(CLAVE);
    if (!crudo) return BORRADOR_VACIO;
    const r = esquema.safeParse(JSON.parse(crudo));
    return r.success ? r.data : BORRADOR_VACIO;
  } catch {
    return BORRADOR_VACIO;
  }
}

let estado: Borrador | null = null;
const oyentes = new Set<() => void>();

function actual(): Borrador {
  estado ??= cargar();
  return estado;
}

export function actualizarBorrador(cambio: (b: Borrador) => Borrador): void {
  estado = cambio(actual());
  try {
    sessionStorage.setItem(CLAVE, JSON.stringify(estado));
  } catch {
    /* sin almacenamiento de sesión: el borrador vive solo en memoria */
  }
  oyentes.forEach((o) => o());
}

export function useBorrador(): Borrador {
  return useSyncExternalStore(
    (o) => {
      oyentes.add(o);
      return () => oyentes.delete(o);
    },
    actual,
    () => BORRADOR_VACIO,
  );
}

/** Lo que define el outfit guardado: prendas, etiquetas y favorito. */
export function firma(b: Pick<Borrador, 'items' | 'tags' | 'favorite'>): string {
  const items = SLOTS.filter((s) => b.items[s]).map((s) => `${s}:${b.items[s]}`);
  return JSON.stringify({ items, tags: b.tags, favorite: b.favorite });
}

export function hayCambios(b: Borrador): boolean {
  return b.guardadoFirma !== firma(b);
}
