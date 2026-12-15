// Huecos de la pantalla Crear y cómo se colocan las prendas en ellos. Lógica pura, sin React.
import type { Slot } from '../../db';

export type Items = Partial<Record<Slot, string>>;

export type HuecoId = 'arriba' | 'abajo' | 'abrigo' | 'calzado' | 'bolso' | 'accesorio';

export type Hueco = {
  id: HuecoId;
  label: string;
  /** Tipos de prenda que caben. «Abajo» admite también vestido o mono, que ocupa arriba y abajo. */
  slots: readonly Slot[];
};

export const HUECOS: readonly Hueco[] = [
  { id: 'arriba', label: 'Arriba', slots: ['top'] },
  { id: 'abajo', label: 'Abajo o vestido', slots: ['bottom', 'onepiece'] },
  { id: 'abrigo', label: 'Abrigo', slots: ['outer'] },
  { id: 'calzado', label: 'Calzado', slots: ['shoes'] },
  { id: 'bolso', label: 'Bolso', slots: ['bag'] },
  { id: 'accesorio', label: 'Accesorio', slots: ['acc'] },
];

/** Nombre del hueco «Abajo» cuando lo ocupa un vestido o mono. */
export const LABEL_VESTIDO = 'Vestido o mono';

export function hueco(id: HuecoId): Hueco {
  const h = HUECOS.find((x) => x.id === id);
  if (!h) throw new Error(`Hueco desconocido: ${id}`);
  return h;
}

/** Huecos que se ven: con vestido o mono, «Arriba» desaparece y «Abajo» ocupa los dos. */
export function huecosVisibles(items: Items): Hueco[] {
  return items.onepiece ? HUECOS.filter((h) => h.id !== 'arriba') : [...HUECOS];
}

export function etiquetaHueco(h: Hueco, items: Items): string {
  return h.id === 'abajo' && items.onepiece ? LABEL_VESTIDO : h.label;
}

/** Tipo de prenda y id que ocupan el hueco, o null si está vacío. */
export function ocupante(items: Items, h: Hueco): { slot: Slot; id: string } | null {
  for (const slot of h.slots) {
    const id = items[slot];
    if (id) return { slot, id };
  }
  return null;
}

/** Coloca una prenda en su hueco. Vestido o mono quita arriba y abajo; arriba o abajo quitan el vestido. */
export function colocar(items: Items, slot: Slot, id: string): Items {
  const out: Items = { ...items, [slot]: id };
  if (slot === 'onepiece') {
    delete out.top;
    delete out.bottom;
  }
  if (slot === 'top' || slot === 'bottom') delete out.onepiece;
  return out;
}

export function quitar(items: Items, h: Hueco): Items {
  const out: Items = { ...items };
  for (const slot of h.slots) delete out[slot];
  return out;
}

export function huecosVacios(items: Items): Hueco[] {
  return huecosVisibles(items).filter((h) => !ocupante(items, h));
}

export function contarPrendas(items: Items): number {
  return Object.values(items).filter(Boolean).length;
}

/** Quita las prendas que ya no existen (borradas en Armario) o que cambiaron de tipo. */
export function limpiar(items: Items, existe: (slot: Slot, id: string) => boolean): Items {
  const out: Items = {};
  for (const [slot, id] of Object.entries(items) as [Slot, string | undefined][]) {
    if (id && existe(slot, id)) out[slot] = id;
  }
  if (out.onepiece && (out.top || out.bottom)) delete out.onepiece;
  return out;
}

// ---- etiquetas ------------------------------------------------------------------------------

export const MAX_ETIQUETA = 24;
export const MAX_ETIQUETAS = 8;

/** "  Boda  de Ana " → "boda de ana". Vacío si no queda texto. */
export function normalizarEtiqueta(texto: string): string {
  return texto.replace(/\s+/g, ' ').trim().toLocaleLowerCase('es').slice(0, MAX_ETIQUETA).trim();
}

export type ResultadoEtiqueta = { tags: string[]; error: string | null };

export function anadirEtiqueta(tags: readonly string[], texto: string): ResultadoEtiqueta {
  const tag = normalizarEtiqueta(texto);
  if (!tag) return { tags: [...tags], error: 'Escribe la etiqueta antes de añadirla.' };
  if (tags.includes(tag)) return { tags: [...tags], error: `Ya tiene la etiqueta «${tag}».` };
  if (tags.length >= MAX_ETIQUETAS) {
    return { tags: [...tags], error: `Caben ${MAX_ETIQUETAS} etiquetas como mucho. Quita alguna para añadir otra.` };
  }
  return { tags: [...tags, tag], error: null };
}

/** "a", "a y b", "a, b y c". */
export function enumerar(partes: readonly string[]): string {
  if (partes.length <= 1) return partes.join('');
  return `${partes.slice(0, -1).join(', ')} y ${partes[partes.length - 1]}`;
}

export const capitalizar = (s: string) => s.charAt(0).toLocaleUpperCase('es') + s.slice(1);
