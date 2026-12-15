// Textos y valores de los chips de la hoja de prenda (PLAN §4).
import type { Garment, Season, Slot, Warmth, Formality } from '../../db';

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

/** Estaciones que sugiere el abrigo elegido. El usuario no las edita en H2. */
export function temporadasDesde(warmth: Warmth): Season[] {
  if (warmth <= 2) return ['primavera', 'verano'];
  if (warmth === 3) return ['primavera', 'otoño'];
  return ['otoño', 'invierno'];
}

/** "camiseta · negro, blanco" para leer la prenda sin ver la foto. */
export function describirPrenda(g: Pick<Garment, 'sub' | 'slot' | 'colors'>): string {
  const tipo = g.sub.trim() || SLOT_LABELS[g.slot].toLowerCase();
  const colores = g.colors.map((c) => c.name).join(', ');
  return colores ? `${tipo} · ${colores}` : tipo;
}
