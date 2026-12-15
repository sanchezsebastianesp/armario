// Parte del collage que necesita el navegador: fuentes, fotos, canvas, PNG y Web Share.
import frauncesSoft from '@fontsource-variable/fraunces/files/fraunces-latin-soft-normal.woff2?url';
import type { Garment, Slot } from '../../db';
import { SLOT_LABELS } from '../closet/labels';
import {
  ALTO,
  ANCHO,
  componerCollage,
  dibujarCollage,
  fuenteCss,
  FUENTES,
  leerSombra,
  type EntradaCollage,
  type Imagen,
  type Rol,
  type Tema,
} from './collage';
import { capitalizar } from './huecos';

/**
 * El canvas no admite font-variation-settings, así que los títulos usan una copia de Fraunces con
 * SOFT 50 fijado en la propia fuente (el mismo archivo que ya carga la app). Si falla, Fraunces normal.
 */
const FRAUNCES_SOFT = 'Fraunces Collage';
let frauncesSoftLista: Promise<boolean> | null = null;

function cargarFrauncesSoft(): Promise<boolean> {
  frauncesSoftLista ??= (async () => {
    try {
      const fuente = new FontFace(FRAUNCES_SOFT, `url(${frauncesSoft})`, { weight: '100 900', variationSettings: "'SOFT' 50" });
      document.fonts.add(await fuente.load());
      return true;
    } catch {
      frauncesSoftLista = null;
      return false;
    }
  })();
  return frauncesSoftLista;
}

/** Lee colores y familias de tokens.css para que el collage use exactamente los del diseño. */
export function leerTema(): Tema {
  const css = getComputedStyle(document.documentElement);
  const v = (nombre: string) => css.getPropertyValue(nombre).trim();
  return {
    bg: v('--bg'),
    surface: v('--surface'),
    text: v('--text'),
    text2: v('--text-2'),
    pastilla: v('--lilac'),
    display: v('--font-display'),
    body: v('--font-body'),
    sombra: leerSombra(v('--shadow')),
  };
}

export function fechaLarga(fecha: Date): string {
  return capitalizar(new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }).format(fecha));
}

export function entradaCollage(prendas: readonly Garment[], etiquetas: readonly string[], fecha: Date, firma: string): EntradaCollage {
  return {
    titulo: 'Mi outfit',
    subtitulo: fechaLarga(fecha),
    piezas: prendas.map((g) => ({
      slot: g.slot,
      tipo: g.sub.trim() || SLOT_LABELS[g.slot].toLowerCase(),
      colores: g.colors.map((c) => c.name),
    })),
    etiquetas: [...etiquetas],
    firma,
  };
}

async function cargarFuentes(tema: Tema): Promise<void> {
  if (!document.fonts) return;
  const roles = Object.keys(FUENTES) as Rol[];
  await Promise.all(roles.map((r) => document.fonts.load(fuenteCss(r, tema), 'Mi outfit áéíóú·…+0123')));
}

/** Dibuja el collage y lo devuelve como PNG. Una foto que no se pueda leer deja su hueco sin imagen. */
export async function crearCollagePng(prendas: readonly Garment[], etiquetas: readonly string[], fecha: Date, firma: string): Promise<Blob> {
  const base = leerTema();
  const tema = (await cargarFrauncesSoft()) ? { ...base, display: `"${FRAUNCES_SOFT}", ${base.display}` } : base;
  await cargarFuentes(tema);

  const canvas = document.createElement('canvas');
  canvas.width = ANCHO;
  canvas.height = ALTO;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Sin canvas 2D');
  ctx.imageSmoothingQuality = 'high';

  const medir = (texto: string, rol: Rol) => {
    ctx.font = fuenteCss(rol, tema);
    return ctx.measureText(texto).width;
  };
  const composicion = componerCollage(entradaCollage(prendas, etiquetas, fecha, firma), medir);

  const imagenes: Partial<Record<Slot, Imagen>> = {};
  const bitmaps = await Promise.all(
    prendas.map(async (g) => {
      try {
        return [g.slot, await createImageBitmap(g.cutout ?? g.photo)] as const;
      } catch {
        return null;
      }
    }),
  );
  for (const b of bitmaps) if (b) imagenes[b[0]] = b[1];

  dibujarCollage(ctx, composicion, imagenes, tema);
  for (const b of bitmaps) b?.[1].close();

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('No se pudo crear el PNG'))), 'image/png');
  });
}

export function nombreArchivo(fecha: Date): string {
  const d = `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}-${String(fecha.getDate()).padStart(2, '0')}`;
  return `outfit-${d}.png`;
}

export function archivoPng(blob: Blob, nombre: string): File {
  return new File([blob], nombre, { type: 'image/png' });
}

/** ¿Este navegador puede compartir el archivo con la Web Share API? */
export function puedeCompartir(archivo: File): boolean {
  if (typeof navigator.share !== 'function') return false;
  if (typeof navigator.canShare !== 'function') return false;
  try {
    return navigator.canShare({ files: [archivo] });
  } catch {
    return false;
  }
}

export type ResultadoCompartir = 'compartido' | 'cancelado';

/** Abre la hoja de compartir del sistema. Si la persona la cierra sin elegir, devuelve «cancelado». */
export async function compartirArchivo(archivo: File): Promise<ResultadoCompartir> {
  try {
    await navigator.share({ files: [archivo], title: 'Mi outfit' });
    return 'compartido';
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') return 'cancelado';
    throw e;
  }
}

export function descargarArchivo(archivo: File): void {
  const url = URL.createObjectURL(archivo);
  const a = document.createElement('a');
  a.href = url;
  a.download = archivo.name;
  a.hidden = true;
  document.body.append(a);
  a.click();
  a.remove();
  // Se libera después: algunos navegadores leen la URL tras el clic.
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
