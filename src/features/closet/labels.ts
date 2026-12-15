// Textos y valores de los chips de la hoja de prenda (PLAN §4).
import type { Garment, Slot, Warmth, Formality } from '../../db';
import { CONFIG } from '../../engine/config';

export const SLOT_LABELS: Record<Slot, string> = {
  top: 'Parte de arriba',
  bottom: 'Parte de abajo',
  onepiece: 'Vestido o mono',
  outer: 'Abrigo o chaqueta',
  shoes: 'Calzado',
  bag: 'Bolso',
  acc: 'Complemento',
};

export const SLOT_SUGERENCIAS: Record<Slot, string[]> = {
  top: ['camiseta', 'camisa', 'jersey', 'sudadera', 'blusa'],
  bottom: ['vaquero', 'pantalón', 'falda', 'short', 'pantalón de traje'],
  onepiece: ['vestido', 'mono', 'jumpsuit'],
  outer: ['chaqueta', 'abrigo', 'cazadora', 'americana', 'chaleco'],
  shoes: ['zapatillas', 'bailarinas', 'botín', 'mocasín', 'sandalias'],
  bag: ['bolso', 'mochila', 'bandolera'],
  acc: ['pañuelo', 'cinturón', 'gorro', 'gafas', 'bufanda'],
};

export const FORMALIDAD: { label: string; value: Formality }[] = [
  { label: 'Casual', value: 2 },
  { label: 'Arreglado', value: 3 },
  { label: 'De vestir', value: 5 },
];

export const ABRIGO: { label: string; value: Warmth }[] = [
  { label: 'Fresquito', value: 1 },
  { label: 'Entretiempo', value: 3 },
  { label: 'Abrigo', value: 5 },
];

export { temporadasDesde } from '../../db/temporadas';

/** Etiqueta que el motor busca en el abrigo para preferirlo con lluvia (`CONFIG.weather.rainTag`). */
export const ETIQUETA_LLUVIA = CONFIG.weather.rainTag;

/** Las etiquetas de la prenda con la de lluvia puesta o quitada; el resto se queda como estaba. */
export function etiquetasConLluvia(tags: readonly string[], impermeable: boolean): string[] {
  const resto = tags.filter((t) => t.toLowerCase() !== ETIQUETA_LLUVIA);
  return impermeable ? [...resto, ETIQUETA_LLUVIA] : resto;
}

/** "camiseta · negro, blanco" para leer la prenda sin ver la foto. */
export function describirPrenda(g: Pick<Garment, 'sub' | 'slot' | 'colors'>): string {
  const tipo = g.sub.trim() || SLOT_LABELS[g.slot].toLowerCase();
  const colores = g.colors.map((c) => c.name).join(', ');
  return colores ? `${tipo} · ${colores}` : tipo;
}
