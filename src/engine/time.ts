// Fechas del motor: todo en días UTC enteros para no depender de la zona horaria del móvil.
import type { Season } from './types';

const DAY_MS = 86_400_000;

/** 'AAAA-MM-DD' (o un ISO que empiece así) → día UTC desde 1970. null si no es una fecha válida. */
export function parseDay(iso: string | undefined | null): number | null {
  if (typeof iso !== 'string') return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const t = Date.UTC(y, mo - 1, d);
  const back = new Date(t);
  if (back.getUTCFullYear() !== y || back.getUTCMonth() !== mo - 1 || back.getUTCDate() !== d) return null;
  return Math.floor(t / DAY_MS);
}

export function dayToIso(day: number): string {
  return new Date(day * DAY_MS).toISOString().slice(0, 10);
}

/** Estación meteorológica del hemisferio norte. */
export function seasonOf(iso: string): Season {
  const day = parseDay(iso);
  if (day === null) throw new RangeError(`Fecha no válida: ${String(iso)}`);
  const month = new Date(day * DAY_MS).getUTCMonth() + 1;
  if (month === 12 || month <= 2) return 'invierno';
  if (month <= 5) return 'primavera';
  if (month <= 8) return 'verano';
  return 'otoño';
}
