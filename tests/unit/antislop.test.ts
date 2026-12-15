import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// Reglas anti-slop del PLAN §3.6 que se pueden comprobar con código.
const root = fileURLToPath(new URL('../../src', import.meta.url));
const files = (readdirSync(root, { recursive: true }) as string[]).map((f) => f.replaceAll('\\', '/'));

const css = files.filter((f) => f.endsWith('.css') && f !== 'styles/tokens.css');
const code = files.filter((f) => /\.(ts|tsx)$/.test(f));

const read = (rel: string) => readFileSync(join(root, rel), 'utf8');
const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '');

function declarations(source: string, property: string): string[] {
  return [...stripComments(source).matchAll(new RegExp(`(?:^|[\\s;{])${property}\\s*:\\s*([^;}]+)`, 'g'))].map((m) =>
    m[1].trim(),
  );
}

describe('anti-slop: CSS', () => {
  it('hay CSS que revisar', () => {
    expect(css.length).toBeGreaterThan(5);
  });

  it.each(css)('%s: sin degradados, colores sueltos ni animaciones en bucle', (rel) => {
    const src = stripComments(read(rel));
    expect(src).not.toMatch(/gradient\(/);
    expect(src).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(src).not.toMatch(/\b(?:rgba?|hsla?|oklch|oklab|lab|lch)\(/);
    expect(src).not.toMatch(/\binfinite\b/);
  });

  it.each(css)('%s: una sola sombra y radios del sistema', (rel) => {
    const src = read(rel);
    for (const value of declarations(src, 'box-shadow')) {
      expect(['none', 'var(--shadow)']).toContain(value);
    }
    for (const value of declarations(src, 'border-radius')) {
      for (const part of value.split(/\s+/)) {
        expect(part).toMatch(/^(?:var\(--r-(?:card|btn|chip)\)|0|50%)$/);
      }
    }
  });
});

describe('anti-slop: código', () => {
  it.each(code)('%s: sin emojis ni pictogramas', (rel) => {
    expect(read(rel)).not.toMatch(/\p{Extended_Pictographic}/u);
  });
});
