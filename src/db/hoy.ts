// Escrituras de la pantalla Hoy: cada swipe y "me lo pongo hoy" (PLAN §6.4, §9 H4).
// Todo en una transacción: el swipe y el modelo no pueden quedar a medias.
import { db, type Outfit, type Slot } from './index';

export type SwipeGuardado = {
  outfitKey: string;
  liked: boolean;
  features: string[];
  /** 1 por defecto; 1,5 si fue "me lo pongo hoy". */
  peso: number;
  /** Modelo ya actualizado con este swipe. */
  model: { w: Record<string, number>; n: number };
  at?: string;
};

/** Guarda un swipe y el modelo resultante. */
export async function registrarSwipe(s: SwipeGuardado): Promise<void> {
  await db.transaction('rw', db.swipes, db.model, async () => {
    await db.swipes.add({ outfitKey: s.outfitKey, liked: s.liked, at: s.at ?? new Date().toISOString(), features: s.features, peso: s.peso });
    await db.model.put({ key: 'model', w: s.model.w, n: s.model.n });
  });
}

export type PuestaHoy = SwipeGuardado & {
  /** 'AAAA-MM-DD' del día. */
  fecha: string;
  items: Partial<Record<Slot, string>>;
  fuente: Outfit['source'];
  motivo?: string;
};

/**
 * "Me lo pongo hoy": guarda el outfit, crea el `Wear` del día, suma un uso a cada prenda (esto es lo que
 * hace que el motor no las repita en 3 días) y cuenta como like con peso 1,5.
 */
export async function ponerseHoy(p: PuestaHoy): Promise<{ outfitId: string; wearId: number }> {
  const garmentIds = Object.values(p.items).filter((id): id is string => typeof id === 'string');
  const outfitId = crypto.randomUUID();
  return db.transaction('rw', [db.swipes, db.model, db.outfits, db.wears, db.garments], async () => {
    const outfit: Outfit = {
      id: outfitId,
      items: p.items,
      tags: [],
      favorite: false,
      source: p.fuente,
      reason: p.motivo,
      createdAt: new Date().toISOString(),
    };
    await db.outfits.put(outfit);
    const wearId = await db.wears.add({ date: p.fecha, outfitId, garmentIds, status: 'puesto' });
    for (const id of garmentIds) {
      const g = await db.garments.get(id);
      if (!g) continue;
      await db.garments.update(id, {
        wears: (g.wears ?? 0) + 1,
        lastWorn: g.lastWorn && g.lastWorn > p.fecha ? g.lastWorn : p.fecha,
      });
    }
    await db.swipes.add({ outfitKey: p.outfitKey, liked: true, at: p.at ?? new Date().toISOString(), features: p.features, peso: p.peso });
    await db.model.put({ key: 'model', w: p.model.w, n: p.model.n });
    return { outfitId, wearId: wearId as number };
  });
}
