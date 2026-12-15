// Léxico en español del motor: tipos de prenda, nombres de color y ocasiones. Lo usan el
// parser de texto libre y las reglas `include` (que comparan el texto con el `sub` de cada prenda).
import { PALETTE } from './palette';
import { normalizar, type PG } from './prepare';
import type { Formalidad, Slot } from './types';

/** Singular aproximado de una palabra ya normalizada: "zapatillas" → "zapatilla", "botines" → "botin". */
export function raiz(palabra: string): string {
  if (palabra.length > 4 && /[^aeiouy]es$/.test(palabra)) return palabra.slice(0, -2);
  if (palabra.length > 3 && palabra.endsWith('s')) return palabra.slice(0, -1);
  return palabra;
}

// ---- tipos de prenda -------------------------------------------------------------------------

type Tipo = { slot?: Slot; sub: string };

/** palabra (raíz, sin acentos) → hueco y nombre canónico. Sin `slot` = vale cualquier hueco. */
export const TIPOS: Readonly<Record<string, Tipo>> = {
  camiseta: { slot: 'top', sub: 'camiseta' },
  camisa: { slot: 'top', sub: 'camisa' },
  blusa: { slot: 'top', sub: 'blusa' },
  jersey: { slot: 'top', sub: 'jersey' },
  sueter: { slot: 'top', sub: 'jersey' },
  pullover: { slot: 'top', sub: 'jersey' },
  sudadera: { slot: 'top', sub: 'sudadera' },
  polo: { slot: 'top', sub: 'polo' },
  top: { slot: 'top', sub: 'top' },
  body: { slot: 'top', sub: 'body' },
  cardigan: { sub: 'cardigan' },
  rebeca: { sub: 'cardigan' },
  pantalon: { slot: 'bottom', sub: 'pantalon' },
  vaquero: { slot: 'bottom', sub: 'vaquero' },
  jean: { slot: 'bottom', sub: 'vaquero' },
  tejano: { slot: 'bottom', sub: 'vaquero' },
  falda: { slot: 'bottom', sub: 'falda' },
  short: { slot: 'bottom', sub: 'short' },
  bermuda: { slot: 'bottom', sub: 'bermuda' },
  legging: { slot: 'bottom', sub: 'legging' },
  chino: { slot: 'bottom', sub: 'chino' },
  pitillo: { slot: 'bottom', sub: 'pitillo' },
  vestido: { slot: 'onepiece', sub: 'vestido' },
  mono: { slot: 'onepiece', sub: 'mono' },
  peto: { slot: 'onepiece', sub: 'peto' },
  abrigo: { slot: 'outer', sub: 'abrigo' },
  chaqueta: { slot: 'outer', sub: 'chaqueta' },
  cazadora: { slot: 'outer', sub: 'chaqueta' },
  americana: { slot: 'outer', sub: 'americana' },
  blazer: { slot: 'outer', sub: 'americana' },
  gabardina: { slot: 'outer', sub: 'gabardina' },
  trench: { slot: 'outer', sub: 'gabardina' },
  parka: { slot: 'outer', sub: 'parka' },
  chubasquero: { slot: 'outer', sub: 'chubasquero' },
  zapatilla: { slot: 'shoes', sub: 'zapatilla' },
  deportiva: { slot: 'shoes', sub: 'zapatilla' },
  zapato: { slot: 'shoes', sub: 'zapato' },
  bota: { slot: 'shoes', sub: 'bota' },
  botin: { slot: 'shoes', sub: 'botin' },
  bailarina: { slot: 'shoes', sub: 'bailarina' },
  manoletina: { slot: 'shoes', sub: 'bailarina' },
  mocasin: { slot: 'shoes', sub: 'mocasin' },
  sandalia: { slot: 'shoes', sub: 'sandalia' },
  tacon: { slot: 'shoes', sub: 'tacon' },
  bolso: { slot: 'bag', sub: 'bolso' },
  mochila: { slot: 'bag', sub: 'mochila' },
  bandolera: { slot: 'bag', sub: 'bolso' },
  clutch: { slot: 'bag', sub: 'bolso' },
  panuelo: { slot: 'acc', sub: 'panuelo' },
  foulard: { slot: 'acc', sub: 'panuelo' },
  cinturon: { slot: 'acc', sub: 'cinturon' },
  gafa: { slot: 'acc', sub: 'gafas' },
  collar: { slot: 'acc', sub: 'collar' },
  pendiente: { slot: 'acc', sub: 'pendientes' },
  bufanda: { slot: 'acc', sub: 'bufanda' },
  gorro: { slot: 'acc', sub: 'gorro' },
  sombrero: { slot: 'acc', sub: 'sombrero' },
  guante: { slot: 'acc', sub: 'guantes' },
  pulsera: { slot: 'acc', sub: 'pulsera' },
  reloj: { slot: 'acc', sub: 'reloj' },
};

/** Palabras que cuentan como el mismo tipo (raíz → grupo). */
const EQUIVALENTES: readonly (readonly string[])[] = [
  ['vaquero', 'jean', 'tejano'],
  ['zapatilla', 'deportiva', 'sneaker'],
  ['jersey', 'sueter', 'pullover'],
  ['americana', 'blazer'],
  ['cardigan', 'rebeca'],
  ['gabardina', 'trench'],
  ['chaqueta', 'cazadora'],
  ['bailarina', 'manoletina'],
  ['panuelo', 'foulard'],
  ['bolso', 'bandolera', 'clutch'],
];

/** Un tipo general abarca varios concretos: "pantalón" incluye vaquero, chino… */
const GENERICOS: Readonly<Record<string, readonly string[]>> = {
  pantalon: ['pantalon', 'vaquero', 'jean', 'tejano', 'chino', 'pitillo', 'legging', 'bermuda', 'short'],
  zapato: ['zapato', 'mocasin', 'bailarina', 'manoletina', 'tacon', 'botin', 'bota', 'sandalia', 'zapatilla', 'deportiva'],
  bota: ['bota', 'botin'],
  chaqueta: ['chaqueta', 'cazadora', 'americana', 'blazer'],
  abrigo: ['abrigo', 'parka', 'gabardina', 'trench'],
};

const CONOCIDAS = new Set<string>([
  ...Object.keys(TIPOS),
  ...EQUIVALENTES.flat(),
  ...Object.keys(GENERICOS),
  ...Object.values(GENERICOS).flat(),
]);

/** Forma de una palabra para comparar: la del léxico si la conoce (con o sin plural), si no, su raíz. */
export function canon(palabra: string): string {
  const variantes = [palabra];
  if (palabra.endsWith('es')) variantes.push(palabra.slice(0, -2));
  if (palabra.endsWith('s')) variantes.push(palabra.slice(0, -1));
  return variantes.find((v) => CONOCIDAS.has(v)) ?? raiz(palabra);
}

function tokensDe(texto: string): string[] {
  return normalizar(texto)
    .split(/[^a-z0-9ñ]+/)
    .filter(Boolean)
    .map(canon);
}

/** ¿El `sub` de una prenda ("pantalón vaquero") es del tipo pedido ("vaquero")? Compara palabra a palabra. */
export function mismoTipo(subPrenda: string, pedido: string): boolean {
  const mias = new Set(tokensDe(subPrenda));
  if (mias.size === 0) return false;
  const quiere = tokensDe(pedido);
  if (quiere.length === 0) return false;
  return quiere.every((t) => {
    if (mias.has(t)) return true;
    const grupo = EQUIVALENTES.find((g) => g.includes(t));
    if (grupo?.some((x) => mias.has(x))) return true;
    const general = GENERICOS[t];
    return !!general && general.some((x) => mias.has(x));
  });
}

// ---- colores ---------------------------------------------------------------------------------

/** 'verde' (sin matiz) vale para las tres verdes de la paleta. */
export const GRUPOS_COLOR: Readonly<Record<string, readonly string[]>> = {
  verde: ['verde salvia', 'verde oliva', 'verde botella'],
};

export const NOMBRES_COLOR: readonly string[] = [...PALETTE.map((p) => p.name), ...Object.keys(GRUPOS_COLOR)];

export function expandirColor(nombre: string): readonly string[] {
  return GRUPOS_COLOR[nombre] ?? [nombre];
}

/** ¿Algún color con peso de la prenda es ese color (o uno del grupo)? */
export function colorMatcher(nombre: string): (pg: PG) => boolean {
  const nombres = expandirColor(nombre);
  return (pg) => pg.colors.some((c) => nombres.includes(c.name));
}

/** Frase o palabra normalizada → nombre de color. Las frases largas van antes que las cortas. */
export const PALABRAS_COLOR: readonly (readonly [string, string])[] = [
  ['azul marino', 'azul marino'],
  ['gris claro', 'gris claro'],
  ['gris marengo', 'gris marengo'],
  ['denim claro', 'denim claro'],
  ['verde salvia', 'verde salvia'],
  ['verde oliva', 'verde oliva'],
  ['verde botella', 'verde botella'],
  ['rosa palo', 'rosa palo'],
  ['marino', 'azul marino'],
  ['marengo', 'gris marengo'],
  ['salvia', 'verde salvia'],
  ['oliva', 'verde oliva'],
  ['botella', 'verde botella'],
  ['blanco', 'blanco'], ['blanca', 'blanco'], ['blancos', 'blanco'], ['blancas', 'blanco'],
  ['crudo', 'crudo'], ['cruda', 'crudo'], ['crudos', 'crudo'], ['crudas', 'crudo'],
  ['beige', 'beige'], ['beiges', 'beige'],
  ['arena', 'arena'],
  ['camel', 'camel'],
  ['marron', 'marrón'], ['marrones', 'marrón'], ['chocolate', 'marrón'],
  ['gris', 'gris'], ['grises', 'gris'],
  ['negro', 'negro'], ['negra', 'negro'], ['negros', 'negro'], ['negras', 'negro'],
  ['denim', 'denim'],
  ['azul', 'azul'], ['azules', 'azul'],
  ['celeste', 'celeste'], ['celestes', 'celeste'],
  ['verde', 'verde'], ['verdes', 'verde'],
  ['rojo', 'rojo'], ['roja', 'rojo'], ['rojos', 'rojo'], ['rojas', 'rojo'],
  ['granate', 'burdeos'], ['burdeos', 'burdeos'],
  ['rosa', 'rosa'], ['rosas', 'rosa'], ['rosado', 'rosa'], ['rosada', 'rosa'],
  ['mostaza', 'mostaza'], ['amarillo', 'mostaza'], ['amarilla', 'mostaza'],
  ['naranja', 'naranja'], ['naranjas', 'naranja'],
  ['lila', 'lila'], ['lilas', 'lila'],
  ['morado', 'morado'], ['morada', 'morado'], ['morados', 'morado'], ['moradas', 'morado'],
  ['violeta', 'morado'], ['purpura', 'morado'],
];

// ---- ocasiones, formalidad y abrigo ----------------------------------------------------------

/** Ocasión (raíz) → formalidad que se le supone si no se pide otra. */
export const OCASIONES: Readonly<Record<string, { nombre: string; formalidad: Formalidad }>> = {
  clase: { nombre: 'clase', formalidad: 'casual' },
  universidad: { nombre: 'clase', formalidad: 'casual' },
  paseo: { nombre: 'paseo', formalidad: 'casual' },
  compra: { nombre: 'compras', formalidad: 'casual' },
  trabajo: { nombre: 'trabajo', formalidad: 'arreglado' },
  oficina: { nombre: 'trabajo', formalidad: 'arreglado' },
  reunion: { nombre: 'reunión', formalidad: 'arreglado' },
  cena: { nombre: 'cena', formalidad: 'arreglado' },
  cita: { nombre: 'cita', formalidad: 'arreglado' },
  cumpleanos: { nombre: 'cumpleaños', formalidad: 'arreglado' },
  fiesta: { nombre: 'fiesta', formalidad: 'arreglado' },
  entrevista: { nombre: 'entrevista', formalidad: 'de vestir' },
  boda: { nombre: 'boda', formalidad: 'de vestir' },
  bautizo: { nombre: 'bautizo', formalidad: 'de vestir' },
  comunion: { nombre: 'comunión', formalidad: 'de vestir' },
  gala: { nombre: 'gala', formalidad: 'de vestir' },
};

export const PALABRAS_FORMALIDAD: Readonly<Record<string, Formalidad>> = {
  casual: 'casual',
  informal: 'casual',
  comodo: 'casual',
  comoda: 'casual',
  sencillo: 'casual',
  sencilla: 'casual',
  arreglado: 'arreglado',
  arreglada: 'arreglado',
  bonito: 'arreglado',
  bonita: 'arreglado',
  formal: 'de vestir',
  elegante: 'de vestir',
  'de vestir': 'de vestir',
};

export const PALABRAS_ABRIGO: Readonly<Record<string, 'fresco' | 'entretiempo' | 'abrigo'>> = {
  fresco: 'fresco',
  fresca: 'fresco',
  fresquito: 'fresco',
  fresquita: 'fresco',
  ligero: 'fresco',
  ligera: 'fresco',
  calor: 'fresco',
  verano: 'fresco',
  entretiempo: 'entretiempo',
  templado: 'entretiempo',
  templada: 'entretiempo',
  abrigado: 'abrigo',
  abrigada: 'abrigo',
  'de abrigo': 'abrigo',
  frio: 'abrigo',
  invierno: 'abrigo',
  calentito: 'abrigo',
  calentita: 'abrigo',
};
