// Catálogo fijo de básicos hipotéticos para "Qué me falta" (PLAN §6.8). Cada uno lleva todos
// sus atributos para poder probarlo en el armario como si ya lo tuvieras.
import { hexToLab } from './color';
import { PALETTE } from './palette';
import type { EngineGarment, Slot } from './types';

export type Basico = { id: string; etiqueta: string; prenda: EngineGarment };

const LAB = new Map(PALETTE.map((p) => [p.name, hexToLab(p.hex)]));

type Datos = Partial<Omit<EngineGarment, 'id' | 'slot' | 'sub' | 'colors'>>;

function basico(id: string, etiqueta: string, slot: Slot, sub: string, colores: string[], datos: Datos = {}): Basico {
  return {
    id: `basico-${id}`,
    etiqueta,
    prenda: {
      id: `basico-${id}`,
      slot,
      sub,
      colors: colores.map((name) => ({ name, lab: LAB.get(name) ?? [50, 0, 0], share: 1 / colores.length })),
      neutral: true,
      pattern: 'liso',
      patternScale: 1,
      formality: 2,
      warmth: 2,
      seasons: [],
      volume: 'regular',
      texture: 'lisa',
      tags: [],
      favorite: false,
      wears: 0,
      ...datos,
    },
  };
}

export const BASICOS: readonly Basico[] = [
  basico('camisa-blanca', 'Una camisa blanca', 'top', 'camisa', ['blanco'], { formality: 4 }),
  basico('camiseta-blanca', 'Una camiseta blanca', 'top', 'camiseta', ['blanco'], { warmth: 1 }),
  basico('camiseta-negra', 'Una camiseta negra', 'top', 'camiseta', ['negro'], { warmth: 1 }),
  basico('camiseta-rayas', 'Una camiseta de rayas marino', 'top', 'camiseta', ['azul marino', 'blanco'], { pattern: 'rayas', patternScale: 2, warmth: 1 }),
  basico('jersey-gris', 'Un jersey fino gris', 'top', 'jersey', ['gris'], { formality: 3, warmth: 3, texture: 'punto' }),
  basico('jersey-marino', 'Un jersey de punto marino', 'top', 'jersey', ['azul marino'], { formality: 3, warmth: 4, texture: 'punto', seasons: ['otoño', 'invierno', 'primavera'] }),
  basico('jersey-crudo', 'Un jersey crudo', 'top', 'jersey', ['crudo'], { warmth: 4, texture: 'punto', volume: 'holgado', seasons: ['otoño', 'invierno'] }),
  basico('vaquero-recto', 'Un vaquero recto', 'bottom', 'vaquero', ['denim'], { warmth: 3 }),
  basico('pantalon-negro', 'Un pantalón negro', 'bottom', 'pantalón', ['negro'], { formality: 4, warmth: 3 }),
  basico('pantalon-beige', 'Un pantalón beige', 'bottom', 'pantalón', ['beige'], { formality: 3, warmth: 2 }),
  basico('falda-midi', 'Una falda midi negra', 'bottom', 'falda', ['negro'], { formality: 3, warmth: 2, volume: 'holgado' }),
  basico('vestido-negro', 'Un vestido negro sencillo', 'onepiece', 'vestido', ['negro'], { formality: 4, warmth: 2 }),
  basico('vestido-punto', 'Un vestido de punto gris', 'onepiece', 'vestido', ['gris'], { formality: 3, warmth: 4, texture: 'punto', seasons: ['otoño', 'invierno'] }),
  basico('americana-camel', 'Una americana camel', 'outer', 'americana', ['camel'], { formality: 4, warmth: 3 }),
  basico('americana-negra', 'Una americana negra', 'outer', 'americana', ['negro'], { formality: 5, warmth: 3 }),
  basico('gabardina-beige', 'Una gabardina beige', 'outer', 'gabardina', ['beige'], { formality: 4, warmth: 2, tags: ['impermeable'] }),
  basico('cardigan-crudo', 'Un cárdigan crudo', 'outer', 'cárdigan', ['crudo'], { warmth: 3, texture: 'punto' }),
  basico('chaqueta-vaquera', 'Una chaqueta vaquera', 'outer', 'chaqueta', ['denim claro'], { warmth: 2 }),
  basico('abrigo-gris', 'Un abrigo gris marengo', 'outer', 'abrigo', ['gris marengo'], { formality: 4, warmth: 5, texture: 'densa', seasons: ['otoño', 'invierno'] }),
  basico('zapatillas-blancas', 'Unas zapatillas blancas', 'shoes', 'zapatilla', ['blanco'], { formality: 2 }),
  basico('bailarinas-negras', 'Unas bailarinas negras', 'shoes', 'bailarina', ['negro'], { formality: 3 }),
  basico('botin-marron', 'Un botín marrón', 'shoes', 'botín', ['marrón'], { formality: 3, seasons: ['otoño', 'invierno', 'primavera'] }),
  basico('mocasin-marron', 'Un mocasín marrón', 'shoes', 'mocasín', ['marrón'], { formality: 4 }),
  basico('botas-negras', 'Unas botas negras', 'shoes', 'bota', ['negro'], { formality: 3, seasons: ['otoño', 'invierno'] }),
  basico('bolso-marron', 'Un bolso de cuero marrón', 'bag', 'bolso', ['marrón'], { formality: 3 }),
  basico('bolso-negro', 'Un bolso negro', 'bag', 'bolso', ['negro'], { formality: 3 }),
  basico('panuelo-rojo', 'Un pañuelo rojo', 'acc', 'pañuelo', ['rojo'], { texture: 'brillante' }),
  basico('cinturon-marron', 'Un cinturón marrón', 'acc', 'cinturón', ['marrón'], { formality: 3 }),
];
