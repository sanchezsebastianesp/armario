// Estadísticas de uso (PLAN §6.9): más usadas (30 días y total), nunca usadas, uso por hueco y
// outfits favoritos más repetidos. Solo cuentan los usos con estado "puesto".
import { CONFIG } from './config';
import { parseDay } from './time';
import { SLOTS, type EngineGarment, type Slot } from './types';

export type WearLite = { date: string; outfitId?: string; garmentIds: readonly string[]; status: 'puesto' | 'planeado' };
export type OutfitLite = { id: string; favorite: boolean };

export type Uso = { id: string; usos: number };
export type Estadisticas = {
  masUsadas30: Uso[];
  masUsadasTotal: Uso[];
  nuncaUsadas: string[];
  porHueco: Record<Slot, { prendas: number; usos: number; sinUsar: number }>;
  favoritosRepetidos: Uso[];
};

const porUsos = (a: Uso, b: Uso) => b.usos - a.usos || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

export function estadisticas(
  garments: readonly EngineGarment[],
  wears: readonly WearLite[],
  outfits: readonly OutfitLite[],
  now: string,
): Estadisticas {
  const hoy = parseDay(now);
  if (hoy === null) throw new RangeError(`now debe ser una fecha AAAA-MM-DD, no «${String(now)}»`);
  const ids = new Set(garments.map((g) => g.id));
  const total = new Map<string, number>();
  const reciente = new Map<string, number>();
  const porOutfit = new Map<string, number>();

  for (const w of wears) {
    const dia = parseDay(w.date);
    if (w.status !== 'puesto' || dia === null || dia > hoy) continue;
    const vistos = new Set<string>();
    for (const id of w.garmentIds) {
      if (!ids.has(id) || vistos.has(id)) continue;
      vistos.add(id);
      total.set(id, (total.get(id) ?? 0) + 1);
      if (hoy - dia < CONFIG.stats.windowDays) reciente.set(id, (reciente.get(id) ?? 0) + 1);
    }
    if (w.outfitId) porOutfit.set(w.outfitId, (porOutfit.get(w.outfitId) ?? 0) + 1);
  }

  // El contador de la prenda y el diario pueden ir desfasados: manda el mayor.
  const usosTotal = (g: EngineGarment) => Math.max(Number.isFinite(g.wears) ? g.wears : 0, total.get(g.id) ?? 0);
  const todos: Uso[] = [...new Map(garments.map((g) => [g.id, { id: g.id, usos: usosTotal(g) }])).values()];
  const top = CONFIG.stats.top;

  const porHueco = Object.fromEntries(SLOTS.map((s) => [s, { prendas: 0, usos: 0, sinUsar: 0 }])) as Estadisticas['porHueco'];
  for (const g of garments) {
    const fila = porHueco[g.slot];
    if (!fila) continue;
    const u = usosTotal(g);
    fila.prendas += 1;
    fila.usos += u;
    if (u === 0) fila.sinUsar += 1;
  }

  return {
    masUsadas30: [...reciente].map(([id, usos]) => ({ id, usos })).sort(porUsos).slice(0, top),
    masUsadasTotal: todos.filter((u) => u.usos > 0).sort(porUsos).slice(0, top),
    nuncaUsadas: todos.filter((u) => u.usos === 0).map((u) => u.id),
    porHueco,
    favoritosRepetidos: outfits
      .filter((o) => o.favorite && (porOutfit.get(o.id) ?? 0) > 0)
      .map((o) => ({ id: o.id, usos: porOutfit.get(o.id) ?? 0 }))
      .sort(porUsos)
      .slice(0, top),
  };
}
