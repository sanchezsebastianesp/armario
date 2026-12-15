// "Qué me falta" (PLAN §6.8): de un catálogo de básicos, los que más outfits nuevos de buena nota
// abren. "Nuevo" = una combinación (tipo y color por hueco) que el armario actual no puede formar.
// Se prueba cada básico como prenda ancla en un día típico de cada estación y se cuenta la unión.
import { BASICOS } from './basics';
import { CONFIG } from './config';
import { explorar, type Done } from './generate';
import { mismoTipo } from './lexicon';
import { normalizar, prepararArmario, type Closet } from './prepare';
import type { EngineGarment, Slot } from './types';

export type Sugerencia = { id: string; etiqueta: string; slot: Slot; nuevos: number; texto: string };

export type Falta = {
  /** Las mejores sugerencias (como mucho 3), de más a menos outfits nuevos. */
  top: Sugerencia[];
  /** Todas las que abren al menos un outfit. */
  todas: Sugerencia[];
  /** Huecos básicos que faltan del todo ("Te faltan zapatos"). Si hay, van antes que las sugerencias. */
  estructura: string[];
};

/** Un bolso o un accesorio no crea otro outfit: lo decora. La firma los deja fuera. */
const firma = (d: Done): string =>
  d.items
    .filter((i) => i.slot !== 'bag' && i.slot !== 'acc')
    .map((i) => `${i.slot}:${normalizar(i.sub)}:${i.main.name}`)
    .sort()
    .join('|');

export function textoNuevos(n: number): string {
  return n === 1 ? '1 outfit nuevo' : `${n} outfits nuevos`;
}

function huecosBasicos(closet: Closet): string[] {
  const out: string[] = [];
  if (closet.bySlot.shoes.length === 0) out.push('Te faltan zapatos para completar cualquier outfit.');
  const tieneAbajo = closet.bySlot.bottom.length > 0;
  const tieneArriba = closet.bySlot.top.length > 0;
  if (closet.bySlot.onepiece.length === 0) {
    if (!tieneArriba) out.push('Te falta una prenda de arriba (camiseta, camisa, jersey…).');
    if (!tieneAbajo) out.push('Te falta una prenda de abajo (pantalón, falda…).');
  }
  return out;
}

function duplicaExacto(closet: Closet, b: (typeof BASICOS)[number]): boolean {
  const nombre = b.prenda.colors[0].name;
  return closet.bySlot[b.prenda.slot].some((g) => g.main.name === nombre && mismoTipo(g.sub, b.prenda.sub) && b.prenda.colors.length === 1);
}

function duplicaColor(closet: Closet, b: (typeof BASICOS)[number]): boolean {
  const nombre = b.prenda.colors[0].name;
  return closet.bySlot[b.prenda.slot].some((g) => g.main.name === nombre && g.main.neutral);
}

/**
 * Dos prendas con el mismo hueco, tipo, colores y atributos abren los mismos outfits: con una basta.
 * Así el coste no crece con las repetidas y un armario enorme sigue respondiendo rápido.
 */
function sinRepetidas(garments: readonly EngineGarment[]): EngineGarment[] {
  const vistas = new Set<string>();
  const out: EngineGarment[] = [];
  for (const g of garments) {
    const colores = Array.isArray(g.colors) ? g.colors.map((c) => `${c?.name}:${Math.round((c?.share ?? 0) * 10)}`).join(',') : '';
    const clave = [g.slot, normalizar(String(g.sub ?? '')), colores, g.formality, g.warmth, [...(g.seasons ?? [])].sort().join('/'), g.pattern, g.patternScale, g.volume, g.texture].join('|');
    if (vistas.has(clave)) continue;
    vistas.add(clave);
    out.push(g);
  }
  // Armarios enormes: si un hueco sigue pasando del tope, se queda una por tipo y color principal.
  const tope = CONFIG.missing.maxPerSlot;
  const porHueco = new Map<string, number>();
  for (const g of out) porHueco.set(g.slot, (porHueco.get(g.slot) ?? 0) + 1);
  if (![...porHueco.values()].some((n) => n > tope)) return out;
  const firmas = new Set<string>();
  const cuenta = new Map<string, number>();
  return out.filter((g) => {
    if ((porHueco.get(g.slot) ?? 0) <= tope) return true;
    const f = `${g.slot}|${normalizar(String(g.sub ?? ''))}|${Array.isArray(g.colors) ? g.colors[0]?.name : ''}`;
    if (firmas.has(f) || (cuenta.get(g.slot) ?? 0) >= tope) return false;
    firmas.add(f);
    cuenta.set(g.slot, (cuenta.get(g.slot) ?? 0) + 1);
    return true;
  });
}

export function queMeFalta(garments: readonly EngineGarment[], now: string): Falta {
  // Sin historial de uso: aquí se mide lo que el armario permite, no lo que usaste ayer.
  const limpio = sinRepetidas(garments).map((g) => ({ ...g, lastWorn: undefined, wears: 0 }));
  const closet = prepararArmario(limpio);
  const estructura = huecosBasicos(closet);
  const año = now.slice(0, 4);
  const nuevos = new Map<string, Set<string>>(BASICOS.map((b) => [b.id, new Set<string>()]));

  for (const escenario of CONFIG.missing.scenarios) {
    const ctx = { now: `${/^\d{4}$/.test(año) ? año : '2026'}-01-15`, season: escenario.season, weather: escenario.weather };
    const base = explorar(closet, { mode: 'today' }, ctx, CONFIG.missing.countCap);
    const conocidas = new Set(base.done.filter((d) => d.scored.score >= CONFIG.missing.minScore).map(firma));
    for (const b of BASICOS) {
      if (duplicaExacto(closet, b)) continue;
      const ampliado = prepararArmario([...limpio, b.prenda]);
      const r = explorar(ampliado, { mode: 'anchor', anchorId: b.id }, ctx, CONFIG.missing.countCap);
      const set = nuevos.get(b.id)!;
      for (const d of r.done) {
        if (d.scored.score < CONFIG.missing.minScore) continue;
        const f = firma(d);
        if (!conocidas.has(f)) set.add(f);
      }
    }
  }

  const todas: Sugerencia[] = [];
  for (const b of BASICOS) {
    let n = nuevos.get(b.id)!.size;
    const opcional = b.prenda.slot === 'bag' || b.prenda.slot === 'acc';
    // Si ya tienes bolso (o accesorio) no hace falta otro; si no tienes ninguno, completa los outfits
    // que ya salen, así que pesa una fracción de lo que pesa una prenda que crea outfits.
    if (opcional) n = closet.bySlot[b.prenda.slot].length > 0 ? 0 : Math.ceil(n * CONFIG.missing.optionalWeight);
    // Duplicar un neutro que ya tienes (mismo hueco y color, otro tipo) vale la mitad.
    if (n > 0 && duplicaColor(closet, b)) n = Math.floor(n / 2);
    if (n <= 0) continue;
    todas.push({ id: b.id, etiqueta: b.etiqueta, slot: b.prenda.slot, nuevos: n, texto: `${b.etiqueta}: ${textoNuevos(n)}` });
  }
  todas.sort((a, b) => b.nuevos - a.nuevos);
  return { top: todas.slice(0, CONFIG.missing.top), todas, estructura };
}
