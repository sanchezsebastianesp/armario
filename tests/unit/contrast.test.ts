import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Lee los #hex de tokens.css y comprueba contraste WCAG AA de cada pareja texto/fondo.
const css = readFileSync(new URL('../../src/styles/tokens.css', import.meta.url), 'utf8');

const tokens = new Map<string, string>();
for (const m of css.matchAll(/--([a-z0-9-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) {
  tokens.set(m[1], m[2]);
}

function channel(v: number): number {
  const c = v / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
}

function ratio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

function get(name: string): string {
  const hex = tokens.get(name);
  if (!hex) throw new Error(`Falta el token --${name} en tokens.css`);
  return hex;
}

const AA = 4.5;

const PAIRS: ReadonlyArray<[fg: string, bg: string]> = [
  ['text', 'bg'],
  ['text', 'surface'],
  ['text', 'surface-2'],
  ['text-2', 'bg'],
  ['text-2', 'surface'],
  ['text-2', 'surface-2'],
  ['on-primary', 'primary'],
  ['primary', 'bg'],
  ['accent-ink', 'bg'],
  ['accent-ink', 'blush'],
  ['text', 'mint'],
  ['text', 'lilac'],
  ['text', 'peach'],
  ['text', 'blush'],
  ['warn', 'bg'],
  ['ok', 'bg'],
  ['error', 'bg'],
  ['ok', 'surface-2'],
  ['error', 'surface-2'],
  ['on-primary', 'warn'],
  ['on-primary', 'ok'],
  ['on-primary', 'error'],
  ['on-primary', 'accent-ink'],
];

describe('contraste AA (tokens.css)', () => {
  it('encuentra los tokens de color', () => {
    expect(tokens.size).toBeGreaterThan(15);
  });

  it.each(PAIRS)('--%s sobre --%s ≥ 4.5:1', (fg, bg) => {
    expect(ratio(get(fg), get(bg))).toBeGreaterThanOrEqual(AA);
  });
});
