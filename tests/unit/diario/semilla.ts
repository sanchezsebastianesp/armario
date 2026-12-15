// Datos semilla sintéticos para Diario y Estadísticas: prendas de la base de datos (con una foto
// vacía), outfits y un diario de uso aleatorio pero reproducible.
import type { Garment, Outfit, Slot, Wear } from '../../../src/db/schema';
import type { EngineGarment } from '../../../src/engine/types';
import { mulberry32 } from '../../../src/engine/rng';
import { armarioSintetico, isoMenos, prenda } from '../engine/helpers';

export const HOY = '2026-12-15';

export function aGarment(g: EngineGarment): Garment {
  return {
    ...g,
    photo: new Blob([], { type: 'image/png' }),
    cutout: null,
    tagStatus: 'manual',
    createdAt: '2026-01-01T00:00:00.000Z',
  };
}

export function prendaDb(o: Parameters<typeof prenda>[0]): Garment {
  return aGarment(prenda(o));
}

export function outfit(id: string, items: Partial<Record<Slot, string>>, favorite = false): Outfit {
  return { id, items, tags: [], favorite, source: 'manual', createdAt: '2026-02-01T00:00:00.000Z' };
}

/**
 * Armario sintético de ~50 prendas, 12 outfits (4 favoritos) y 60 días de diario: cada día, con
 * probabilidad 0,6, un outfit puesto; y algún día planeado en el futuro.
 */
export function semilla(seed: number) {
  const garments = armarioSintetico(seed).map(aGarment);
  const rng = mulberry32(seed * 7 + 1);
  const de = (slot: Slot) => garments.filter((g) => g.slot === slot);
  const pick = <T,>(xs: readonly T[]) => xs[Math.floor(rng() * xs.length)];
  const outfits: Outfit[] = Array.from({ length: 12 }, (_, i) =>
    outfit(`o${i}`, { top: pick(de('top')).id, bottom: pick(de('bottom')).id, shoes: pick(de('shoes')).id }, i % 3 === 0),
  );
  const wears: Wear[] = [];
  for (let d = 0; d < 60; d++) {
    if (rng() >= 0.6) continue;
    const o = pick(outfits);
    wears.push({ id: wears.length + 1, date: isoMenos(HOY, d), outfitId: o.id, garmentIds: Object.values(o.items) as string[], status: 'puesto' });
  }
  wears.push({ id: 900, date: isoMenos(HOY, -2), outfitId: 'o1', garmentIds: Object.values(outfits[1].items) as string[], status: 'planeado' });
  return { garments, outfits, wears };
}
