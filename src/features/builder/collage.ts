// Collage de un outfit para compartir (1080×1350, 4:5). Dos partes puras y comprobables:
//   componerCollage: dónde va cada cosa (sin tocar el DOM; mide el texto con la función que recibe).
//   dibujarCollage: pinta esa composición en un contexto 2D.
// Se dibuja como una pantalla de 360 dp a 3×, así que medidas, radios y tipografía son los del diseño.
import type { Slot } from '../../db';

export const ANCHO = 1080;
export const ALTO = 1350;
export const ESCALA = 3;
const dp = (v: number) => v * ESCALA;

export const MARGEN = dp(24);
export const SEPARACION = dp(12);
export const RADIO_TARJETA = dp(20);
const RELLENO = dp(8);
const SEP_TEXTO = dp(4);
const ALTO_PASTILLA = dp(24);
const RELLENO_PASTILLA = dp(8);
const SEP_PASTILLAS = dp(4);
/** Una prenda no se estira más de 4:5 (alto/ancho): si sobra sitio, el bloque se centra. */
const PROPORCION_MAX = 1.25;

export type Rol = 'titulo' | 'subtitulo' | 'tipo' | 'colores' | 'pastilla' | 'firma';
export type Fuente = { familia: 'display' | 'body'; peso: number; tamano: number; linea: number; color: 'text' | 'text2' };

/** Escala 28 · 14 dp del diseño a 3×. Títulos en Fraunces, el resto en Figtree. */
export const FUENTES: Readonly<Record<Rol, Fuente>> = {
  titulo: { familia: 'display', peso: 560, tamano: dp(28), linea: dp(32), color: 'text' },
  subtitulo: { familia: 'body', peso: 500, tamano: dp(14), linea: dp(20), color: 'text2' },
  tipo: { familia: 'body', peso: 600, tamano: dp(14), linea: dp(20), color: 'text' },
  colores: { familia: 'body', peso: 400, tamano: dp(14), linea: dp(20), color: 'text2' },
  pastilla: { familia: 'body', peso: 500, tamano: dp(14), linea: dp(20), color: 'text' },
  firma: { familia: 'display', peso: 560, tamano: dp(14), linea: dp(20), color: 'text2' },
};

export type Medir = (texto: string, rol: Rol) => number;

export type Rect = { x: number; y: number; w: number; h: number };
/** `y` es el borde superior de la línea; el texto va centrado en vertical dentro de `FUENTES[rol].linea`. */
export type Texto = { texto: string; x: number; y: number; rol: Rol; alinear: 'left' | 'right' };

export type PiezaCollage = { slot: Slot; tipo: string; colores: string[] };
export type EntradaCollage = { titulo: string; subtitulo: string; piezas: PiezaCollage[]; etiquetas: string[]; firma: string };

export type Baldosa = { slot: Slot; rect: Rect; foto: Rect; textos: Texto[] };
export type Pastilla = { rect: Rect; texto: Texto };
export type Composicion = {
  ancho: number;
  alto: number;
  textos: Texto[];
  baldosas: Baldosa[];
  pastillas: Pastilla[];
  contenido: Rect;
};

/** Orden de las columnas: el cuerpo a la izquierda, calzado y complementos a la derecha. */
const COLUMNA_CUERPO: readonly Slot[] = ['outer', 'top', 'bottom', 'onepiece'];
const COLUMNA_COMPLEMENTOS: readonly Slot[] = ['shoes', 'bag', 'acc'];
const PESO: Partial<Record<Slot, number>> = { onepiece: 2 };

/** Recorta con «…» hasta que quepa. */
export function ajustar(texto: string, maxW: number, rol: Rol, medir: Medir): string {
  if (medir(texto, rol) <= maxW) return texto;
  let corte = texto.length;
  while (corte > 0 && medir(`${texto.slice(0, corte).trimEnd()}…`, rol) > maxW) corte -= 1;
  return corte > 0 ? `${texto.slice(0, corte).trimEnd()}…` : '';
}

/** Parte por palabras en como mucho `max` líneas; la última se recorta si no cabe. */
export function partir(texto: string, maxW: number, rol: Rol, medir: Medir, max: number): string[] {
  const palabras = texto.split(/\s+/).filter(Boolean);
  const lineas: string[] = [];
  let actual = '';
  for (let i = 0; i < palabras.length; i++) {
    const prueba = actual ? `${actual} ${palabras[i]}` : palabras[i];
    if (medir(prueba, rol) <= maxW || !actual) {
      actual = prueba;
      continue;
    }
    if (lineas.length === max - 1) {
      return [...lineas, ajustar(`${actual} ${palabras.slice(i).join(' ')}`, maxW, rol, medir)];
    }
    lineas.push(actual);
    actual = palabras[i];
  }
  if (actual) lineas.push(actual);
  return lineas.map((l) => ajustar(l, maxW, rol, medir));
}

/** Separador entre el tipo y los colores cuando van en la misma línea, como en Armario. */
const PUNTO = ' · ';

/**
 * Pie de una prenda: «camiseta · rojo» en una línea si cabe; si no, el tipo en una línea y los
 * colores debajo (dos líneas como mucho, o una si la foto se quedaría pequeña).
 */
function pieDePrenda(p: PiezaCollage, x: number, maxW: number, altoBaldosa: number, medir: Medir): { lineas: Omit<Texto, 'y'>[][]; alto: number } {
  const colores = p.colores.join(', ');
  const anchoTipo = medir(p.tipo, 'tipo');
  if (!colores) return { lineas: [[{ texto: ajustar(p.tipo, maxW, 'tipo', medir), x, rol: 'tipo', alinear: 'left' }]], alto: FUENTES.tipo.linea };
  if (anchoTipo + medir(PUNTO + colores, 'colores') <= maxW) {
    return {
      lineas: [
        [
          { texto: p.tipo, x, rol: 'tipo', alinear: 'left' },
          { texto: PUNTO + colores, x: x + anchoTipo, rol: 'colores', alinear: 'left' },
        ],
      ],
      alto: FUENTES.tipo.linea,
    };
  }
  const tipo = [{ texto: ajustar(p.tipo, maxW, 'tipo', medir), x, rol: 'tipo' as const, alinear: 'left' as const }];
  const conMax = (max: number) => partir(colores, maxW, 'colores', medir, max).map((texto) => [{ texto, x, rol: 'colores' as const, alinear: 'left' as const }]);
  let resto = conMax(2);
  const alto = (n: number) => FUENTES.tipo.linea + n * FUENTES.colores.linea;
  if (altoBaldosa - 2 * RELLENO - SEP_TEXTO - alto(resto.length) < altoBaldosa * 0.4) resto = conMax(1);
  return { lineas: [tipo, ...resto], alto: alto(resto.length) };
}

function baldosa(p: PiezaCollage, rect: Rect, medir: Medir): Baldosa {
  const maxW = rect.w - 2 * RELLENO;
  const pie = pieDePrenda(p, rect.x + RELLENO, maxW, rect.h, medir);
  const foto: Rect = {
    x: rect.x + RELLENO,
    y: rect.y + RELLENO,
    w: maxW,
    h: Math.max(0, rect.h - 2 * RELLENO - SEP_TEXTO - pie.alto),
  };
  let y = foto.y + foto.h + SEP_TEXTO;
  const textos: Texto[] = [];
  for (const linea of pie.lineas) {
    for (const t of linea) textos.push({ ...t, y });
    y += FUENTES[linea[0].rol].linea;
  }
  return { slot: p.slot, rect, foto, textos };
}

function columna(piezas: PiezaCollage[], x: number, w: number, zona: Rect, medir: Medir): Baldosa[] {
  const pesos = piezas.map((p) => PESO[p.slot] ?? 1);
  const total = pesos.reduce((s, v) => s + v, 0);
  const libre = zona.h - SEPARACION * (piezas.length - 1);
  const altos = pesos.map((p) => Math.min(Math.floor((libre * p) / total), Math.floor(w * PROPORCION_MAX * p)));
  const ocupado = altos.reduce((s, v) => s + v, 0) + SEPARACION * (piezas.length - 1);
  let y = zona.y + Math.floor((zona.h - ocupado) / 2);
  return piezas.map((p, i) => {
    const b = baldosa(p, { x, y, w, h: altos[i] }, medir);
    y += altos[i] + SEPARACION;
    return b;
  });
}

export function componerCollage(entrada: EntradaCollage, medir: Medir): Composicion {
  const ancho = ANCHO - 2 * MARGEN;
  const textos: Texto[] = [];

  // Cabecera: título y fecha.
  let y = MARGEN;
  textos.push({ texto: ajustar(entrada.titulo, ancho, 'titulo', medir), x: MARGEN, y, rol: 'titulo', alinear: 'left' });
  y += FUENTES.titulo.linea + SEP_TEXTO;
  textos.push({ texto: ajustar(entrada.subtitulo, ancho, 'subtitulo', medir), x: MARGEN, y, rol: 'subtitulo', alinear: 'left' });
  y += FUENTES.subtitulo.linea + SEPARACION;

  // Pie: etiquetas en pastillas a la izquierda, firma a la derecha.
  const pieY = ALTO - MARGEN - ALTO_PASTILLA;
  const centro = (rol: Rol) => pieY + (ALTO_PASTILLA - FUENTES[rol].linea) / 2;
  const firma = entrada.firma.trim();
  const anchoFirma = firma ? medir(firma, 'firma') : 0;
  if (firma) textos.push({ texto: firma, x: ANCHO - MARGEN, y: centro('firma'), rol: 'firma', alinear: 'right' });
  const pastillas = colocarPastillas(entrada.etiquetas, pieY, ancho - (firma ? anchoFirma + SEPARACION : 0), medir);

  const contenido: Rect = { x: MARGEN, y, w: ancho, h: pieY - SEPARACION - y };

  // Prendas: dos columnas del mismo ancho, o una sola si todo es del mismo grupo.
  const cuerpo = COLUMNA_CUERPO.flatMap((s) => entrada.piezas.filter((p) => p.slot === s));
  const complementos = COLUMNA_COMPLEMENTOS.flatMap((s) => entrada.piezas.filter((p) => p.slot === s));
  const columnas = [cuerpo, complementos].filter((c) => c.length > 0);
  const anchoColumna = columnas.length === 2 ? (ancho - SEPARACION) / 2 : ancho;
  const baldosas = columnas.flatMap((c, i) => columna(c, MARGEN + i * (anchoColumna + SEPARACION), anchoColumna, contenido, medir));

  return { ancho: ANCHO, alto: ALTO, textos, baldosas, pastillas, contenido };
}

function colocarPastillas(etiquetas: readonly string[], y: number, maxW: number, medir: Medir): Pastilla[] {
  const out: Pastilla[] = [];
  const medida = (t: string) => medir(t, 'pastilla') + 2 * RELLENO_PASTILLA;
  const linea = FUENTES.pastilla.linea;
  let x = MARGEN;
  for (let i = 0; i < etiquetas.length; i++) {
    const t = etiquetas[i];
    const restantes = etiquetas.length - i - 1;
    // Si después de esta aún quedan, tiene que caber también la pastilla «+N».
    const reserva = restantes > 0 ? SEP_PASTILLAS + medida(`+${restantes}`) : 0;
    const w = medida(t);
    if (x + w + reserva > MARGEN + maxW) {
      const resto = `+${etiquetas.length - i}`;
      if (x + medida(resto) <= MARGEN + maxW) {
        out.push(pastilla(resto, x, y, medida(resto), linea));
      }
      break;
    }
    out.push(pastilla(t, x, y, w, linea));
    x += w + SEP_PASTILLAS;
  }
  return out;
}

function pastilla(texto: string, x: number, y: number, w: number, linea: number): Pastilla {
  return {
    rect: { x, y, w, h: ALTO_PASTILLA },
    texto: { texto, x: x + RELLENO_PASTILLA, y: y + (ALTO_PASTILLA - linea) / 2, rol: 'pastilla', alinear: 'left' },
  };
}

/** Rectángulo donde cabe la imagen entera, centrada y sin deformar. */
export function contener(anchoImg: number, altoImg: number, caja: Rect): Rect {
  if (anchoImg <= 0 || altoImg <= 0 || caja.w <= 0 || caja.h <= 0) return { x: caja.x, y: caja.y, w: 0, h: 0 };
  const k = Math.min(caja.w / anchoImg, caja.h / altoImg);
  const w = anchoImg * k;
  const h = altoImg * k;
  return { x: caja.x + (caja.w - w) / 2, y: caja.y + (caja.h - h) / 2, w, h };
}

// ---- dibujo ----------------------------------------------------------------------------------

export type Sombra = { x: number; y: number; desenfoque: number; color: string };

/** «0 6px 24px rgba(…)» (el token --shadow) escalado al lienzo. null si no se entiende. */
export function leerSombra(valor: string, escala = ESCALA): Sombra | null {
  const m = /^\s*(-?[\d.]+)(?:px)?\s+(-?[\d.]+)(?:px)?\s+([\d.]+)(?:px)?\s+(.+?)\s*$/.exec(valor);
  if (!m) return null;
  return { x: Number(m[1]) * escala, y: Number(m[2]) * escala, desenfoque: Number(m[3]) * escala, color: m[4] };
}

/** Colores, sombra y familias tipográficas: salen de tokens.css (ver leerTema en compartir.ts). */
export type Tema = {
  bg: string;
  surface: string;
  text: string;
  text2: string;
  pastilla: string;
  display: string;
  body: string;
  /** La única sombra del diseño, bajo cada prenda: separa del fondo las prendas claras. */
  sombra: Sombra | null;
};

export type Imagen = CanvasImageSource & { width: number; height: number };

export type Pincel = Pick<
  CanvasRenderingContext2D,
  | 'fillStyle'
  | 'font'
  | 'textAlign'
  | 'textBaseline'
  | 'shadowColor'
  | 'shadowBlur'
  | 'shadowOffsetX'
  | 'shadowOffsetY'
  | 'save'
  | 'restore'
  | 'beginPath'
  | 'roundRect'
  | 'fill'
  | 'fillRect'
  | 'fillText'
  | 'drawImage'
>;

export function fuenteCss(rol: Rol, tema: Pick<Tema, 'display' | 'body'>): string {
  const f = FUENTES[rol];
  return `${f.peso} ${f.tamano}px ${f.familia === 'display' ? tema.display : tema.body}`;
}

function rectRedondo(p: Pincel, r: Rect, radio: number, color: string) {
  p.fillStyle = color;
  p.beginPath();
  p.roundRect(r.x, r.y, r.w, r.h, Math.min(radio, r.w / 2, r.h / 2));
  p.fill();
}

function escribir(p: Pincel, t: Texto, tema: Tema) {
  const f = FUENTES[t.rol];
  p.font = fuenteCss(t.rol, tema);
  p.fillStyle = f.color === 'text' ? tema.text : tema.text2;
  p.textAlign = t.alinear;
  p.textBaseline = 'middle';
  p.fillText(t.texto, t.x, t.y + f.linea / 2);
}

export function dibujarCollage(p: Pincel, c: Composicion, imagenes: Partial<Record<Slot, Imagen>>, tema: Tema): void {
  p.fillStyle = tema.bg;
  p.fillRect(0, 0, c.ancho, c.alto);
  for (const t of c.textos) escribir(p, t, tema);
  for (const b of c.baldosas) {
    rectRedondo(p, b.rect, RADIO_TARJETA, tema.surface);
    const img = imagenes[b.slot];
    if (img) {
      const d = contener(img.width, img.height, b.foto);
      if (d.w > 0) {
        p.save();
        if (tema.sombra) {
          p.shadowColor = tema.sombra.color;
          p.shadowOffsetX = tema.sombra.x;
          p.shadowOffsetY = tema.sombra.y;
          // El desenfoque de canvas equivale a la mitad del radio de blur de CSS.
          p.shadowBlur = tema.sombra.desenfoque / 2;
        }
        p.drawImage(img, d.x, d.y, d.w, d.h);
        p.restore();
      }
    }
    for (const t of b.textos) escribir(p, t, tema);
  }
  for (const pa of c.pastillas) {
    rectRedondo(p, pa.rect, pa.rect.h / 2, tema.pastilla);
    escribir(p, pa.texto, tema);
  }
}
