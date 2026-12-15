// Armario de ejemplo INVENTADO para enseñar la app: 25 prendas, 6 outfits y 2 semanas de Diario.
// Nada real: los dibujos son siluetas planas y los nombres, genéricos. Ver ejemplo.spec.ts.
import { PALETTE } from '../../src/engine/palette';
import type { Formality, Outfit, Slot, Warmth, Wear } from '../../src/db/schema';

export type PrendaEjemplo = {
  id: string;
  slot: Slot;
  sub: string;
  /** Nombre del color principal en la paleta de la app. */
  color: string;
  /** Segundo color (rayas): se dibuja y se guarda con su parte. */
  color2?: string;
  pattern?: 'liso' | 'rayas';
  formality?: Formality;
  warmth?: Warmth;
  tags?: string[];
  favorite?: boolean;
};

const P = (id: string, slot: Slot, sub: string, color: string, extra: Partial<PrendaEjemplo> = {}): PrendaEjemplo => ({
  id: `ejemplo-${id}`,
  slot,
  sub,
  color,
  ...extra,
});

export const PRENDAS: PrendaEjemplo[] = [
  // Parte de arriba (7)
  P('camiseta-blanca', 'top', 'camiseta', 'blanco', { warmth: 1 }),
  P('camiseta-roja', 'top', 'camiseta', 'rojo', { warmth: 1, favorite: true }),
  P('camiseta-rayas', 'top', 'camiseta', 'azul marino', { color2: 'crudo', pattern: 'rayas', warmth: 1 }),
  P('camisa-celeste', 'top', 'camisa', 'celeste', { formality: 3, warmth: 2 }),
  P('jersey-gris', 'top', 'jersey', 'gris marengo', { warmth: 4 }),
  P('jersey-burdeos', 'top', 'jersey', 'burdeos', { warmth: 4 }),
  P('blusa-rosa', 'top', 'blusa', 'rosa palo', { formality: 3, warmth: 2 }),
  // Parte de abajo (6)
  P('vaquero-denim', 'bottom', 'vaquero', 'denim', { warmth: 3 }),
  P('vaquero-claro', 'bottom', 'vaquero', 'denim claro', { warmth: 2 }),
  P('pantalon-beige', 'bottom', 'pantalón', 'beige', { warmth: 2 }),
  P('pantalon-negro', 'bottom', 'pantalón', 'negro', { formality: 3, warmth: 3 }),
  P('falda-mostaza', 'bottom', 'falda', 'mostaza', { warmth: 2 }),
  P('falda-marino', 'bottom', 'falda', 'azul marino', { formality: 3, warmth: 3 }),
  // Vestidos (2)
  P('vestido-rojo', 'onepiece', 'vestido', 'rojo', { formality: 3, warmth: 2 }),
  P('vestido-negro', 'onepiece', 'vestido', 'negro', { formality: 4, warmth: 2 }),
  // Abrigo o chaqueta (3), uno impermeable
  P('chaqueta-denim', 'outer', 'chaqueta', 'denim', { warmth: 3 }),
  P('abrigo-camel', 'outer', 'abrigo', 'camel', { formality: 4, warmth: 5 }),
  P('gabardina-beige', 'outer', 'gabardina', 'beige', { formality: 4, warmth: 3, tags: ['impermeable'] }),
  // Calzado (4)
  P('zapatillas-blancas', 'shoes', 'zapatillas', 'blanco'),
  P('botin-marron', 'shoes', 'botín', 'marrón', { formality: 3, warmth: 4 }),
  P('bailarinas-rojas', 'shoes', 'bailarinas', 'rojo', { formality: 3 }),
  P('mocasin-negro', 'shoes', 'mocasín', 'negro', { formality: 4 }),
  // Bolsos (2) y complemento (1)
  P('bolso-marron', 'bag', 'bolso', 'marrón'),
  P('bolso-negro', 'bag', 'bolso', 'negro', { formality: 3 }),
  P('panuelo-rojo', 'acc', 'pañuelo', 'rojo'),
];

const id = (nombre: string) => `ejemplo-${nombre}`;
const outfit = (nombre: string, items: Record<string, string>, favorite = false): Outfit => ({
  id: id(nombre),
  items: Object.fromEntries(Object.entries(items).map(([slot, p]) => [slot, id(p)])),
  tags: [],
  favorite,
  source: 'manual',
  createdAt: '2026-12-01T10:00:00.000Z',
});

export const OUTFITS: Outfit[] = [
  outfit('o-vaquero', { top: 'camiseta-blanca', bottom: 'vaquero-denim', shoes: 'zapatillas-blancas', outer: 'chaqueta-denim', bag: 'bolso-marron' }, true),
  outfit('o-rojo', { top: 'camiseta-roja', bottom: 'pantalon-beige', shoes: 'bailarinas-rojas', bag: 'bolso-marron' }),
  outfit('o-invierno', { top: 'jersey-gris', bottom: 'pantalon-negro', shoes: 'botin-marron', outer: 'abrigo-camel', bag: 'bolso-negro' }),
  outfit('o-vestido', { onepiece: 'vestido-rojo', shoes: 'botin-marron', outer: 'abrigo-camel', bag: 'bolso-negro' }),
  outfit('o-oficina', { top: 'camisa-celeste', bottom: 'falda-marino', shoes: 'mocasin-negro', acc: 'panuelo-rojo' }, true),
  outfit('o-suave', { top: 'blusa-rosa', bottom: 'vaquero-claro', shoes: 'zapatillas-blancas' }),
];

/** `hoy` = 'AAAA-MM-DD'. Apuntes de las dos últimas semanas y dos días planeados por delante. */
export function wearsEjemplo(hoy: string): Omit<Wear, 'id'>[] {
  const dia = (delta: number) => {
    const d = new Date(`${hoy}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + delta);
    return d.toISOString().slice(0, 10);
  };
  const porId = new Map(OUTFITS.map((o) => [o.id, o]));
  const apunte = (delta: number, nombre: string, status: Wear['status']): Omit<Wear, 'id'> => {
    const o = porId.get(id(nombre))!;
    return { date: dia(delta), outfitId: o.id, garmentIds: Object.values(o.items) as string[], status };
  };
  return [
    apunte(-14, 'o-vaquero', 'puesto'),
    apunte(-13, 'o-oficina', 'puesto'),
    apunte(-12, 'o-invierno', 'puesto'),
    apunte(-11, 'o-rojo', 'puesto'),
    apunte(-8, 'o-invierno', 'puesto'),
    apunte(-7, 'o-vaquero', 'puesto'),
    apunte(-6, 'o-oficina', 'puesto'),
    apunte(-5, 'o-suave', 'puesto'),
    apunte(-4, 'o-rojo', 'puesto'),
    apunte(-1, 'o-invierno', 'puesto'),
    apunte(0, 'o-vaquero', 'puesto'),
    apunte(1, 'o-vestido', 'planeado'),
    apunte(3, 'o-oficina', 'planeado'),
  ];
}

/** Usos y último día de cada prenda, calculados con los apuntes «puesto» (como hace el Diario). */
export function usosDe(wears: Omit<Wear, 'id'>[]): Map<string, { wears: number; lastWorn?: string }> {
  const m = new Map<string, { wears: number; lastWorn?: string }>();
  for (const w of wears) {
    if (w.status !== 'puesto') continue;
    for (const g of w.garmentIds) {
      const u = m.get(g) ?? { wears: 0 };
      u.wears += 1;
      if (!u.lastWorn || w.date > u.lastWorn) u.lastWorn = w.date;
      m.set(g, u);
    }
  }
  return m;
}

export const colorDePaleta = (nombre: string) => {
  const c = PALETTE.find((x) => x.name === nombre);
  if (!c) throw new Error(`Color fuera de la paleta: ${nombre}`);
  return c;
};

/** Siluetas planas en un lienzo de 120×150 (rutas SVG). Ninguna es una foto de nadie. */
const CAMISETA = 'M38 14 L52 10 Q60 22 68 10 L82 14 L112 40 L98 56 L90 48 L90 136 L30 136 L30 48 L22 56 L8 40 Z';
const MANGA_LARGA = 'M40 12 L52 9 Q60 20 68 9 L80 12 L108 30 L116 128 L98 130 L92 62 L90 136 L30 136 L28 62 L22 130 L4 128 L12 30 Z';
const ABRIGO = 'M38 10 L52 8 Q60 18 68 8 L82 10 L110 32 L116 122 L98 126 L94 70 L96 144 L24 144 L26 70 L22 126 L4 122 L10 32 Z';
const CHAQUETA = 'M38 10 L52 8 Q60 18 68 8 L82 10 L110 32 L116 108 L98 110 L94 66 L96 112 L24 112 L26 66 L22 110 L4 108 L10 32 Z';
export const SILUETAS: Record<string, { trazo: string; detalles?: string[] }> = {
  camiseta: { trazo: CAMISETA },
  blusa: { trazo: CAMISETA, detalles: ['M52 10 L60 34 L68 10'] },
  camisa: { trazo: MANGA_LARGA, detalles: ['M52 9 L60 24 L68 9', 'M60 24 L60 136', 'M54 14 L50 26 L60 24 L70 26 L66 14'] },
  jersey: { trazo: MANGA_LARGA, detalles: ['M30 124 L90 124', 'M52 9 Q60 20 68 9'] },
  vaquero: { trazo: 'M32 8 L88 8 L96 142 L66 142 L60 52 L54 142 L24 142 Z', detalles: ['M32 20 L88 20', 'M60 20 L60 52'] },
  pantalón: { trazo: 'M32 8 L88 8 L94 142 L64 142 L60 56 L56 142 L26 142 Z', detalles: ['M32 18 L88 18'] },
  falda: { trazo: 'M38 18 L82 18 L108 130 L12 130 Z', detalles: ['M38 28 L82 28'] },
  vestido: { trazo: 'M44 8 L52 8 Q60 24 68 8 L76 8 L84 58 L110 140 L10 140 L36 58 Z', detalles: ['M36 58 L84 58'] },
  chaqueta: { trazo: CHAQUETA, detalles: ['M60 10 L60 110', 'M52 8 L60 30 L68 8'] },
  abrigo: { trazo: ABRIGO, detalles: ['M60 14 L60 144', 'M52 8 L60 34 L68 8', 'M54 60 L58 60', 'M54 84 L58 84'] },
  gabardina: { trazo: ABRIGO, detalles: ['M60 14 L60 144', 'M52 8 L60 34 L68 8', 'M26 78 L94 78'] },
  zapatillas: { trazo: 'M10 100 Q10 70 36 66 L58 84 Q80 86 104 92 Q114 96 112 108 L10 108 Z', detalles: ['M10 100 L112 100'] },
  botín: { trazo: 'M34 24 L66 24 L68 78 Q100 82 108 100 L108 114 L30 114 Z', detalles: ['M30 106 L108 106'] },
  bailarinas: { trazo: 'M10 104 Q10 84 34 80 Q46 94 68 92 Q96 88 110 102 Q114 110 106 114 L16 114 Q10 112 10 104 Z', detalles: ['M34 80 Q50 100 72 92', 'M10 108 L112 108'] },
  mocasín: { trazo: 'M10 96 Q14 74 44 72 L62 84 Q90 84 108 96 Q114 108 100 112 L16 112 Q8 108 10 96 Z', detalles: ['M44 72 L62 84'] },
  bolso: { trazo: 'M24 52 L96 52 L104 120 L16 120 Z', detalles: ['M40 52 Q60 12 80 52', 'M24 70 L96 70'] },
  pañuelo: { trazo: 'M60 20 L108 70 L60 120 L12 70 Z', detalles: ['M60 20 L60 120', 'M12 70 L108 70'] },
};
