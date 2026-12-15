import { describe, expect, it } from 'vitest';
import { ciede2000, hexToLab } from '../../src/engine/color';
import { extractColors, type PixelBuffer } from '../../src/engine/extractColor';

// Seis referencias sintéticas: una prenda de color plano con ruido (±8) sobre fondo
// transparente. Son parches de referencia, no fotos; la prueba del recorte real va en E2E.
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function swatch(hex: string, { background = 'transparent', seed = 7 } = {}): PixelBuffer {
  const n = parseInt(hex.slice(1), 16);
  const base = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  const side = 64;
  const data = new Uint8ClampedArray(side * side * 4);
  const rand = rng(seed);
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      const i = (y * side + x) * 4;
      const inside = x >= 8 && x < 56 && y >= 4 && y < 60; // ~70 % del lienzo es prenda
      if (inside) {
        for (let c = 0; c < 3; c++) data[i + c] = base[c] + Math.round((rand() - 0.5) * 16);
        data[i + 3] = 255;
      } else if (background === 'white') {
        data[i] = data[i + 1] = data[i + 2] = 255;
        data[i + 3] = 0; // fondo transparente: nunca debe contar
      } else {
        data[i + 3] = 0;
      }
    }
  }
  return { data, width: side, height: side };
}

const REFERENCIAS = [
  { prenda: 'blanca', hex: '#F5F5F2', nombre: 'blanco', neutra: true },
  { prenda: 'negra', hex: '#1E1E1E', nombre: 'negro', neutra: true },
  { prenda: 'roja', hex: '#B3262E', nombre: 'rojo', neutra: false },
  { prenda: 'vaquera', hex: '#4A6A8F', nombre: 'denim', neutra: true },
  { prenda: 'camel', hex: '#B58450', nombre: 'camel', neutra: true },
  { prenda: 'verde', hex: '#9CAF88', nombre: 'verde salvia', neutra: false },
] as const;

describe('extractColors (referencias)', () => {
  for (const ref of REFERENCIAS) {
    it(`${ref.prenda}: nombra ${ref.nombre} y marca neutra=${ref.neutra}`, () => {
      const { colors, neutral } = extractColors(swatch(ref.hex));
      expect(colors[0].name).toBe(ref.nombre);
      expect(neutral).toBe(ref.neutra);
    });
  }

  it('ignora el fondo transparente', () => {
    const { colors } = extractColors(swatch('#1E1E1E', { background: 'white' }));
    expect(colors).toHaveLength(1);
    expect(colors[0].name).toBe('negro');
  });

  it('las partes suman 1 y son como mucho 3', () => {
    const { colors } = extractColors(swatch('#B58450', { seed: 99 }));
    expect(colors.length).toBeGreaterThan(0);
    expect(colors.length).toBeLessThanOrEqual(3);
    const total = colors.reduce((s, c) => s + c.share, 0);
    expect(total).toBeCloseTo(1, 5);
  });

  it('es determinista: el mismo recorte da el mismo resultado', () => {
    const a = extractColors(swatch('#4A6A8F', { seed: 3 }));
    const b = extractColors(swatch('#4A6A8F', { seed: 3 }));
    expect(a).toEqual(b);
  });

  it('sin píxeles opacos no devuelve colores', () => {
    const empty: PixelBuffer = { data: new Uint8ClampedArray(16 * 16 * 4), width: 16, height: 16 };
    expect(extractColors(empty)).toEqual({ colors: [], neutral: false });
  });
});

describe('ciede2000', () => {
  it('es 0 para el mismo color', () => {
    const lab = hexToLab('#3A6FB0');
    expect(ciede2000(lab, lab)).toBeCloseTo(0, 10);
  });

  it('coincide con un par de referencia de Sharma et al. (2005)', () => {
    const d = ciede2000([50, 2.6772, -79.7751], [50, 0, -82.7485]);
    expect(d).toBeCloseTo(2.0425, 3);
  });
});
