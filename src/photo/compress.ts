// Foto de la cámara → WebP de como mucho 1024 px (JPEG 0,85 si el navegador no sabe WebP).
import type { PixelBuffer } from '../engine/extractColor';

export const MAX_SIDE = 1024;
const QUALITY = 0.85;

function toBlob(canvas: HTMLCanvasElement, type: string): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob vacío'))), type, QUALITY);
  });
}

async function decode(file: Blob): Promise<ImageBitmap> {
  return createImageBitmap(file, { imageOrientation: 'from-image' });
}

function fit(width: number, height: number, maxSide: number) {
  const scale = Math.min(1, maxSide / Math.max(width, height));
  return { w: Math.max(1, Math.round(width * scale)), h: Math.max(1, Math.round(height * scale)) };
}

/** Reduce la foto y la codifica. Devuelve el Blob y su tipo real (puede ser JPEG). */
export async function comprimirFoto(file: Blob, maxSide = MAX_SIDE): Promise<Blob> {
  const bitmap = await decode(file);
  const { w, h } = fit(bitmap.width, bitmap.height, maxSide);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Sin contexto 2D');
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  try {
    const webp = await toBlob(canvas, 'image/webp');
    if (webp.type === 'image/webp') return webp;
  } catch {
    /* sin WebP: se usa JPEG */
  }
  return toBlob(canvas, 'image/jpeg');
}

/**
 * Píxeles RGBA de una imagen, reducida a `maxSide`. Con `centro` (0–1) solo lee esa fracción
 * central: sirve para la foto sin recorte, donde el borde suele ser fondo.
 */
export async function leerPixeles(blob: Blob, maxSide = 256, centro?: number): Promise<PixelBuffer> {
  const bitmap = await decode(blob);
  const frac = centro ?? 1;
  const sw = Math.max(1, Math.round(bitmap.width * frac));
  const sh = Math.max(1, Math.round(bitmap.height * frac));
  const sx = Math.round((bitmap.width - sw) / 2);
  const sy = Math.round((bitmap.height - sh) / 2);
  const { w, h } = fit(sw, sh, maxSide);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Sin contexto 2D');
  ctx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, w, h);
  bitmap.close();
  const { data } = ctx.getImageData(0, 0, w, h);
  return { data, width: w, height: h };
}
