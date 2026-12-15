// Estadísticas listas para pintar: el motor (src/engine/stats.ts) cuenta y aquí se convierten
// en filas de barras con su texto. Todo puro, sin React ni IndexedDB.
import { estadisticas, type Estadisticas, type Uso } from '../../engine/stats';
import type { EngineGarment } from '../../engine/types';
import { SLOTS, type Garment, type Outfit, type Slot, type Wear } from '../../db/schema';
import { describirPrenda, SLOT_LABELS } from '../closet/labels';
import { prendasDeOutfit } from '../calendar/usos';

export type Fila = {
  id: string;
  etiqueta: string;
  valor: number;
  /** Largo de la barra, de 0 a 1, relativo a la fila mayor. */
  proporcion: number;
  /** «5 usos». */
  texto: string;
  /** Prendas para la miniatura (vacío si la fila no lleva foto). */
  prendas: Garment[];
};

export type Resumen = {
  masUsadas30: Fila[];
  masUsadasTotal: Fila[];
  nuncaUsadas: Garment[];
  porCategoria: Fila[];
  favoritosRepetidos: Fila[];
  totalPrendas: number;
};

export function textoUsos(n: number): string {
  return n === 1 ? '1 uso' : `${n} usos`;
}

function textoPrendas(n: number): string {
  return n === 1 ? '1 prenda' : `${n} prendas`;
}

/** Proporción de cada valor respecto al mayor (0 si todos son 0). */
export function proporciones(valores: readonly number[]): number[] {
  const max = Math.max(0, ...valores);
  return valores.map((v) => (max > 0 ? Math.max(0, v) / max : 0));
}

function filasDeUsos(usos: readonly Uso[], prendas: ReadonlyMap<string, Garment>): Fila[] {
  const visibles = usos.filter((u) => prendas.has(u.id));
  const ps = proporciones(visibles.map((u) => u.usos));
  return visibles.map((u, i) => {
    const g = prendas.get(u.id)!;
    return { id: u.id, etiqueta: describirPrenda(g), valor: u.usos, proporcion: ps[i], texto: textoUsos(u.usos), prendas: [g] };
  });
}

/** Una fila por categoría con prendas, de más a menos usada (empate: orden de los huecos). */
export function filasCategoria(porHueco: Estadisticas['porHueco']): Fila[] {
  const con = SLOTS.filter((s) => porHueco[s].prendas > 0).sort(
    (a, b) => porHueco[b].usos - porHueco[a].usos || SLOTS.indexOf(a) - SLOTS.indexOf(b),
  );
  const ps = proporciones(con.map((s) => porHueco[s].usos));
  return con.map((s: Slot, i) => {
    const h = porHueco[s];
    const partes = [textoUsos(h.usos), textoPrendas(h.prendas)];
    if (h.sinUsar > 0) partes.push(`${h.sinUsar} sin usar`);
    return { id: s, etiqueta: SLOT_LABELS[s], valor: h.usos, proporcion: ps[i], texto: partes.join(' · '), prendas: [] };
  });
}

export function resumir(
  garments: readonly Garment[],
  wears: readonly Wear[],
  outfits: readonly Outfit[],
  hoy: string,
): Resumen {
  const prendas = new Map(garments.map((g) => [g.id, g]));
  const e = estadisticas(garments, wears, outfits, hoy);
  const outfitsPorId = new Map(outfits.map((o) => [o.id, o]));
  const existentes = new Set(prendas.keys());

  const favoritos = e.favoritosRepetidos.filter((u) => outfitsPorId.has(u.id));
  const psFav = proporciones(favoritos.map((u) => u.usos));

  return {
    masUsadas30: filasDeUsos(e.masUsadas30, prendas),
    masUsadasTotal: filasDeUsos(e.masUsadasTotal, prendas),
    nuncaUsadas: e.nuncaUsadas.map((id) => prendas.get(id)).filter((g): g is Garment => g !== undefined),
    porCategoria: filasCategoria(e.porHueco),
    favoritosRepetidos: favoritos.map((u, i) => {
      const ps = prendasDeOutfit(outfitsPorId.get(u.id)!, existentes).map((id) => prendas.get(id)!);
      return {
        id: u.id,
        etiqueta: ps.map(describirPrenda).join(' + ') || 'Outfit sin prendas',
        valor: u.usos,
        proporcion: psFav[i],
        texto: textoUsos(u.usos),
        prendas: ps,
      };
    }),
    totalPrendas: garments.length,
  };
}

/** Lo que el motor necesita de una prenda, sin fotos (para mandarlo al worker). */
export function aMotor(g: Garment): EngineGarment {
  return {
    id: g.id,
    slot: g.slot,
    sub: g.sub,
    colors: g.colors.map((c) => ({ name: c.name, lab: [c.lab[0], c.lab[1], c.lab[2]], share: c.share })),
    neutral: g.neutral,
    pattern: g.pattern,
    patternScale: g.patternScale,
    formality: g.formality,
    warmth: g.warmth,
    seasons: [...g.seasons],
    volume: g.volume,
    texture: g.texture,
    tags: [...g.tags],
    favorite: g.favorite,
    wears: g.wears,
    lastWorn: g.lastWorn,
  };
}

/**
 * Huella de lo que cambia el resultado de «Qué me falta»: atributos de estilo de cada prenda y el
 * año. Los usos, `lastWorn` y favoritas no cuentan (el cálculo los ignora), así que apuntar en el
 * diario no obliga a recalcular.
 */
export function huellaFalta(garments: readonly Pick<Garment, keyof EngineGarment>[], hoy: string): string {
  const filas = garments
    .map((g) =>
      [
        g.id,
        g.slot,
        g.sub,
        g.colors.map((c) => `${c.name}:${c.share.toFixed(3)}:${c.lab.map((x) => x.toFixed(1)).join('/')}`).join(','),
        g.neutral ? 1 : 0,
        g.pattern,
        g.patternScale,
        g.formality,
        g.warmth,
        [...g.seasons].sort().join('/'),
        g.volume,
        g.texture,
        [...g.tags].sort().join('/'),
      ].join('|'),
    )
    .sort();
  return `${hoy.slice(0, 4)}#${filas.join('\n')}`;
}
