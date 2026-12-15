// Colores de una prenda (PLAN §5): solo píxeles opacos, k-means en Lab (k=3, 10 iteraciones,
// como mucho 4000 muestras), cada grupo con su nombre de la paleta por CIEDE2000.
import { PALETTE, type PaletteEntry } from './palette';
import { chroma, ciede2000, hexToLab, rgbToLab, type Lab } from './color';

export type ColorShare = { name: string; lab: Lab; share: number };
export type ColorResult = { colors: ColorShare[]; neutral: boolean };
export type PixelBuffer = { data: Uint8Array | Uint8ClampedArray; width: number; height: number };

const K = 3;
const ITERATIONS = 10;
const MAX_SAMPLES = 4000;
const ALPHA_MIN = 128; // alfa > 0,5
const EXTREME_LOW = 15;
const EXTREME_HIGH = 92;
const EXTREME_MAX_WEIGHT = 0.6;
const NEUTRAL_CHROMA = 12;
const SEED = 1234;

/** Generador determinista (mulberry32): el mismo recorte da siempre los mismos colores. */
function mulberry32(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function dist2(a: Lab, b: Lab): number {
  const dL = a[0] - b[0];
  const da = a[1] - b[1];
  const db = a[2] - b[2];
  return dL * dL + da * da + db * db;
}

let paletteLab: { entry: PaletteEntry; lab: Lab }[] | null = null;
function palette(): { entry: PaletteEntry; lab: Lab }[] {
  paletteLab ??= PALETTE.map((entry) => ({ entry, lab: hexToLab(entry.hex) }));
  return paletteLab;
}

/** Nombre de la paleta más parecido (ΔE00). */
export function nearestPaletteEntry(lab: Lab): PaletteEntry {
  let best = palette()[0];
  let bestD = Infinity;
  for (const candidate of palette()) {
    const d = ciede2000(lab, candidate.lab);
    if (d < bestD) {
      bestD = d;
      best = candidate;
    }
  }
  return best.entry;
}

/** Muestra hasta MAX_SAMPLES píxeles opacos, repartidos de forma uniforme. */
function sampleOpaqueLab(px: PixelBuffer): Lab[] {
  const total = px.width * px.height;
  const opaque: number[] = [];
  for (let i = 0; i < total; i++) {
    if (px.data[i * 4 + 3] >= ALPHA_MIN) opaque.push(i);
  }
  const n = Math.min(MAX_SAMPLES, opaque.length);
  const step = opaque.length / n;
  const labs: Lab[] = [];
  for (let s = 0; s < n; s++) {
    const i = opaque[Math.floor(s * step)];
    labs.push(rgbToLab(px.data[i * 4], px.data[i * 4 + 1], px.data[i * 4 + 2]));
  }
  return labs;
}

function kmeans(samples: Lab[], k: number): { centers: Lab[]; counts: number[] } {
  const rnd = mulberry32(SEED);
  const centers: Lab[] = [samples[Math.floor(rnd() * samples.length)]];
  // k-means++: siguiente centro con probabilidad proporcional a la distancia².
  while (centers.length < k) {
    const d2 = samples.map((p) => Math.min(...centers.map((c) => dist2(p, c))));
    const sum = d2.reduce((a, b) => a + b, 0);
    if (sum === 0) break;
    let r = rnd() * sum;
    let pick = samples.length - 1;
    for (let i = 0; i < d2.length; i++) {
      r -= d2[i];
      if (r <= 0) {
        pick = i;
        break;
      }
    }
    centers.push(samples[pick]);
  }

  let counts: number[] = new Array(centers.length).fill(0);
  for (let it = 0; it < ITERATIONS; it++) {
    const sums = centers.map(() => [0, 0, 0] as Lab);
    counts = new Array(centers.length).fill(0);
    for (const p of samples) {
      let best = 0;
      let bestD = Infinity;
      for (let c = 0; c < centers.length; c++) {
        const d = dist2(p, centers[c]);
        if (d < bestD) {
          bestD = d;
          best = c;
        }
      }
      counts[best] += 1;
      sums[best][0] += p[0];
      sums[best][1] += p[1];
      sums[best][2] += p[2];
    }
    for (let c = 0; c < centers.length; c++) {
      if (counts[c] > 0) {
        centers[c] = [sums[c][0] / counts[c], sums[c][1] / counts[c], sums[c][2] / counts[c]];
      }
    }
  }
  return { centers, counts };
}

/**
 * Colores principales de la prenda. `px` es el recorte (con alfa) o la foto sin recortar.
 * Devuelve hasta 3 colores con `share` que suma 1, y si el color principal es neutro.
 */
export function extractColors(px: PixelBuffer): ColorResult {
  const samples = sampleOpaqueLab(px);
  if (samples.length === 0) return { colors: [], neutral: false };

  const { centers, counts } = kmeans(samples, Math.min(K, samples.length));
  const total = samples.length;

  // Un grupo muy claro o muy oscuro solo cuenta si es mayoritario (sombra o brillo, si no).
  let groups = centers
    .map((lab, i) => ({ lab, weight: counts[i] / total }))
    .filter((g) => g.weight > 0);
  const kept = groups.filter((g) => {
    const extreme = g.lab[0] < EXTREME_LOW || g.lab[0] > EXTREME_HIGH;
    return !(extreme && g.weight < EXTREME_MAX_WEIGHT);
  });
  groups = kept.length > 0 ? kept : [groups.reduce((a, b) => (b.weight > a.weight ? b : a))];

  // Varios grupos pueden caer en el mismo nombre: se suman.
  const byName = new Map<string, { entry: PaletteEntry; lab: Lab; weight: number }>();
  for (const g of groups) {
    const entry = nearestPaletteEntry(g.lab);
    const prev = byName.get(entry.name);
    if (prev) {
      prev.weight += g.weight;
      if (g.weight > prev.weight - g.weight) prev.lab = g.lab;
    } else {
      byName.set(entry.name, { entry, lab: g.lab, weight: g.weight });
    }
  }

  const top = [...byName.values()].sort((a, b) => b.weight - a.weight).slice(0, K);
  const sum = top.reduce((s, c) => s + c.weight, 0);
  const shares = top.map((c) => Math.round((c.weight / sum) * 100) / 100);
  const drift = 1 - shares.reduce((s, v) => s + v, 0);
  shares[0] = Math.round((shares[0] + drift) * 100) / 100;

  const colors: ColorShare[] = top.map((c, i) => ({ name: c.entry.name, lab: c.lab, share: shares[i] }));
  const primary = top[0];
  return { colors, neutral: esNeutro(primary.entry.name, primary.lab) };
}

/** Neutro = familia neutro en la paleta, o croma C* < 12 (PLAN §6.2). */
export function esNeutro(nombre: string, lab: Lab): boolean {
  const entrada = PALETTE.find((p) => p.name === nombre);
  return entrada?.family === 'neutro' || chroma(lab) < NEUTRAL_CHROMA;
}
