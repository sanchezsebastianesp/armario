// Compatibilidad de color pensada para daltonismo (PLAN §1 y §3.7). Simula protanopia y
// deuteranopia con las matrices de Machado, Oliveira y Fernandes (2009, severidad 1,0) y marca los
// pares de colores de la paleta que se ven distintos para casi todos pero casi iguales para ella.
// Eso no prohíbe nada (lo duro es rojo con verde): solo resta puntos, porque ella no puede juzgar
// ese choque a ojo y la app decide por ella.
import { CONFIG } from './config';
import { PALETTE } from './palette';
import { ciede2000, hexToLab, type Lab } from './color';

export type Deficiencia = 'protanopia' | 'deuteranopia';

const MATRICES: Record<Deficiencia, readonly (readonly number[])[]> = {
  protanopia: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  deuteranopia: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
};

const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toGamma = (c: number) => {
  const v = Math.min(1, Math.max(0, c));
  return v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055;
};

/** Color sRGB (0–255) tal como lo ve una persona con la deficiencia dada. */
export function simularRgb(hex: string, tipo: Deficiencia): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  const lin = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => toLinear(v / 255));
  const m = MATRICES[tipo];
  return m.map((fila) => toGamma(fila[0] * lin[0] + fila[1] * lin[1] + fila[2] * lin[2]) * 255) as [number, number, number];
}

function simularLab(hex: string, tipo: Deficiencia): Lab {
  const [r, g, b] = simularRgb(hex, tipo).map(Math.round);
  return hexToLab(`#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`);
}

let tabla: Map<string, boolean> | null = null;
const clave = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

function construirTabla(): Map<string, boolean> {
  const out = new Map<string, boolean>();
  const { confusableNormalMin, confusableSimMax } = CONFIG.color;
  const cromaticos = PALETTE.filter((p) => p.family === 'cromático');
  for (let i = 0; i < cromaticos.length; i++) {
    for (let j = i + 1; j < cromaticos.length; j++) {
      const a = cromaticos[i];
      const b = cromaticos[j];
      const normal = ciede2000(hexToLab(a.hex), hexToLab(b.hex));
      const vistoPor = (['protanopia', 'deuteranopia'] as const).map((t) =>
        ciede2000(simularLab(a.hex, t), simularLab(b.hex, t)),
      );
      out.set(clave(a.name, b.name), normal >= confusableNormalMin && Math.min(...vistoPor) < confusableSimMax);
    }
  }
  return out;
}

/** ¿Se ven casi iguales con protanopia o deuteranopia siendo distintos a simple vista? Solo cromáticos de la paleta. */
export function sonConfundibles(a: string, b: string): boolean {
  if (a === b) return false;
  tabla ??= construirTabla();
  return tabla.get(clave(a, b)) ?? false;
}

/** Todos los pares confundibles de la paleta (para pruebas y documentación). */
export function paresConfundibles(): [string, string][] {
  tabla ??= construirTabla();
  return [...tabla.entries()].filter(([, v]) => v).map(([k]) => k.split('|') as [string, string]);
}
