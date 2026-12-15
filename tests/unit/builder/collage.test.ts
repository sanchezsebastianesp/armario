// Composición y dibujo del collage (1080×1350): todo dentro del lienzo, sin solapes, medidas del
// diseño a 3× y nombres de color en texto bajo cada prenda.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  ajustar,
  ALTO,
  ANCHO,
  componerCollage,
  contener,
  dibujarCollage,
  ESCALA,
  leerSombra,
  FUENTES,
  MARGEN,
  partir,
  RADIO_TARJETA,
  SEPARACION,
  type EntradaCollage,
  type Imagen,
  type Medir,
  type Pincel,
  type Rect,
  type Tema,
} from '../../../src/features/builder/collage';
import type { Slot } from '../../../src/db/schema';

/** Medida aproximada de Figtree/Fraunces: 0,48 em por carácter (Figtree real ronda 0,42–0,52). */
const medir: Medir = (t, rol) => t.length * FUENTES[rol].tamano * 0.48;

const pieza = (slot: Slot, tipo: string, ...colores: string[]) => ({ slot, tipo, colores });

const COMPLETO: EntradaCollage = {
  titulo: 'Mi outfit',
  subtitulo: 'Martes, 15 de diciembre',
  firma: 'Armario',
  etiquetas: ['oficina', 'invierno'],
  piezas: [
    pieza('top', 'camiseta', 'rojo'),
    pieza('bottom', 'vaquero', 'denim'),
    pieza('outer', 'chaqueta', 'camel'),
    pieza('shoes', 'zapatillas', 'blanco'),
    pieza('bag', 'bolso', 'negro'),
    pieza('acc', 'pañuelo', 'beige'),
  ],
};

const dentro = (a: Rect, b: Rect) => a.x >= b.x - 0.5 && a.y >= b.y - 0.5 && a.x + a.w <= b.x + b.w + 0.5 && a.y + a.h <= b.y + b.h + 0.5;
const solapan = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const util: Rect = { x: MARGEN, y: MARGEN, w: ANCHO - 2 * MARGEN, h: ALTO - 2 * MARGEN };

// Tokens reales de tokens.css, como en contrast.test.ts.
const css = readFileSync(new URL('../../../src/styles/tokens.css', import.meta.url), 'utf8');
const token = (n: string) => {
  const m = new RegExp(`--${n}:\\s*([^;]+);`).exec(css);
  if (!m) throw new Error(`Falta --${n}`);
  return m[1].trim();
};
const TEMA: Tema = {
  bg: token('bg'),
  surface: token('surface'),
  text: token('text'),
  text2: token('text-2'),
  pastilla: token('lilac'),
  display: token('font-display'),
  body: token('font-body'),
  sombra: leerSombra(token('shadow')),
};

describe('composición del collage', () => {
  const c = componerCollage(COMPLETO, medir);

  it('mide 1080×1350 (4:5) y respeta el margen de 24 dp a 3×', () => {
    expect([c.ancho, c.alto]).toEqual([1080, 1350]);
    expect(MARGEN).toBe(24 * ESCALA);
    expect(RADIO_TARJETA).toBe(20 * ESCALA);
    for (const v of [MARGEN, SEPARACION, RADIO_TARJETA]) expect(v % 4).toBe(0);
  });

  it('una baldosa por prenda, todas dentro del margen y sin solaparse', () => {
    expect(c.baldosas.map((b) => b.slot).sort()).toEqual(['acc', 'bag', 'bottom', 'outer', 'shoes', 'top']);
    for (const b of c.baldosas) {
      expect(dentro(b.rect, c.contenido)).toBe(true);
      expect(dentro(b.foto, b.rect)).toBe(true);
      expect(b.foto.h).toBeGreaterThan(100);
    }
    for (let i = 0; i < c.baldosas.length; i++) {
      for (let j = i + 1; j < c.baldosas.length; j++) {
        expect(solapan(c.baldosas[i].rect, c.baldosas[j].rect), `${c.baldosas[i].slot} y ${c.baldosas[j].slot}`).toBe(false);
      }
    }
  });

  it('el cuerpo va a la izquierda (abrigo, arriba, abajo) y calzado y complementos a la derecha', () => {
    const x = (s: Slot) => c.baldosas.find((b) => b.slot === s)!.rect;
    expect(x('outer').x).toBe(MARGEN);
    expect(x('top').x).toBe(MARGEN);
    expect(x('shoes').x).toBeGreaterThan(ANCHO / 2);
    expect(x('outer').y).toBeLessThan(x('top').y);
    expect(x('top').y).toBeLessThan(x('bottom').y);
    expect(x('shoes').y).toBeLessThan(x('bag').y);
    expect(x('bag').y).toBeLessThan(x('acc').y);
    // Dos columnas del mismo ancho con la separación del diseño.
    expect(x('top').w).toBe(x('shoes').w);
    expect(x('shoes').x - (x('top').x + x('top').w)).toBe(SEPARACION);
  });

  it('bajo cada foto, «tipo · colores» en una línea si cabe, dentro de la baldosa', () => {
    const pañuelo = c.baldosas.find((b) => b.slot === 'acc')!;
    expect(pañuelo.textos.map((t) => [t.rol, t.texto])).toEqual([
      ['tipo', 'pañuelo'],
      ['colores', ' · beige'],
    ]);
    expect(pañuelo.textos[1].y).toBe(pañuelo.textos[0].y);
    expect(pañuelo.textos[1].x).toBe(pañuelo.textos[0].x + medir('pañuelo', 'tipo'));
    for (const b of c.baldosas) {
      for (const t of b.textos) {
        expect(t.y).toBeGreaterThanOrEqual(b.foto.y + b.foto.h);
        expect(t.y + FUENTES[t.rol].linea).toBeLessThanOrEqual(b.rect.y + b.rect.h);
        expect(t.x + medir(t.texto, t.rol)).toBeLessThanOrEqual(b.rect.x + b.rect.w - 8 * ESCALA + 0.5);
      }
    }
  });

  it('cabecera con título en Fraunces y fecha; pie con etiquetas y firma, todo dentro del margen', () => {
    const [titulo, subtitulo] = c.textos;
    expect(titulo).toMatchObject({ texto: 'Mi outfit', rol: 'titulo', x: MARGEN, y: MARGEN });
    expect(FUENTES.titulo.familia).toBe('display');
    expect(subtitulo).toMatchObject({ texto: 'Martes, 15 de diciembre', rol: 'subtitulo' });
    expect(c.textos.find((t) => t.rol === 'firma')).toMatchObject({ texto: 'Armario', x: ANCHO - MARGEN, alinear: 'right' });
    expect(c.pastillas.map((p) => p.texto.texto)).toEqual(['oficina', 'invierno']);
    for (const p of c.pastillas) {
      expect(dentro(p.rect, util)).toBe(true);
      expect(p.rect.y).toBeGreaterThan(c.contenido.y + c.contenido.h);
    }
    expect(c.contenido.y).toBeGreaterThan(subtitulo.y + FUENTES.subtitulo.linea);
  });

  it('el vestido cuenta doble de alto que el abrigo', () => {
    const v = componerCollage({ ...COMPLETO, piezas: [pieza('outer', 'abrigo', 'camel'), pieza('onepiece', 'vestido', 'azul marino'), pieza('shoes', 'botines', 'negro')] }, medir);
    const alto = (s: Slot) => v.baldosas.find((b) => b.slot === s)!.rect.h;
    expect(alto('onepiece') / alto('outer')).toBeCloseTo(2, 1);
  });

  it('con un solo grupo usa una columna a todo el ancho', () => {
    const v = componerCollage({ ...COMPLETO, piezas: [pieza('top', 'camisa', 'blanco'), pieza('bottom', 'falda', 'negro')] }, medir);
    for (const b of v.baldosas) expect(b.rect).toMatchObject({ x: MARGEN, w: ANCHO - 2 * MARGEN });
  });

  it('una prenda sola en su columna no se estira más de 4:5 y queda centrada', () => {
    const v = componerCollage({ ...COMPLETO, piezas: [pieza('top', 'camisa', 'blanco'), pieza('bottom', 'falda', 'negro'), pieza('shoes', 'botines', 'negro')] }, medir);
    const zapatos = v.baldosas.find((b) => b.slot === 'shoes')!.rect;
    expect(zapatos.h).toBeLessThanOrEqual(zapatos.w * 1.25);
    const arriba = zapatos.y - v.contenido.y;
    const abajo = v.contenido.y + v.contenido.h - (zapatos.y + zapatos.h);
    expect(Math.abs(arriba - abajo)).toBeLessThanOrEqual(1);
  });

  it('si no cabe en una línea, recorta con «…» el tipo y parte los colores en dos líneas como mucho', () => {
    const largo = 'pantalón de traje de lana fría con pinzas';
    const v = componerCollage({ ...COMPLETO, piezas: [pieza('top', largo, 'gris marengo', 'azul marino', 'blanco'), pieza('shoes', 'mocasines', 'negro')] }, medir);
    const b = v.baldosas.find((x) => x.slot === 'top')!;
    expect(b.textos[0].texto.endsWith('…')).toBe(true);
    const colores = b.textos.filter((t) => t.rol === 'colores');
    expect(colores.length).toBeGreaterThanOrEqual(1);
    expect(colores.length).toBeLessThanOrEqual(2);
    expect(colores.map((t) => t.texto).join(' ')).toContain('gris marengo');
  });

  it('si no caben todas las etiquetas, muestra «+N» con las que faltan', () => {
    const muchas = ['oficina', 'invierno', 'reunión con clientes', 'lluvia', 'cómodo', 'viernes', 'cena'];
    const v = componerCollage({ ...COMPLETO, etiquetas: muchas }, medir);
    const textos = v.pastillas.map((p) => p.texto.texto);
    const ultima = textos.at(-1)!;
    expect(ultima).toMatch(/^\+\d+$/);
    expect(textos.length - 1 + Number(ultima.slice(1))).toBe(muchas.length);
    const firma = v.textos.find((t) => t.rol === 'firma')!;
    for (const p of v.pastillas) expect(p.rect.x + p.rect.w).toBeLessThan(firma.x - medir('Armario', 'firma'));
  });

  it('sin etiquetas ni prendas no falla', () => {
    const v = componerCollage({ ...COMPLETO, etiquetas: [], piezas: [] }, medir);
    expect(v.baldosas).toEqual([]);
    expect(v.pastillas).toEqual([]);
  });
});

describe('ajustar, partir y contener', () => {
  it('ajustar deja el texto si cabe y si no lo recorta con «…»', () => {
    expect(ajustar('bolso', 1000, 'tipo', medir)).toBe('bolso');
    const r = ajustar('bandolera de piel', 200, 'tipo', medir);
    expect(r.endsWith('…')).toBe(true);
    expect(medir(r, 'tipo')).toBeLessThanOrEqual(200);
  });

  it('partir respeta el máximo de líneas', () => {
    const l = partir('uno dos tres cuatro cinco seis siete ocho', 150, 'colores', medir, 2);
    expect(l).toHaveLength(2);
    expect(l[1].endsWith('…')).toBe(true);
  });

  it('contener mantiene la proporción y centra', () => {
    expect(contener(100, 200, { x: 0, y: 0, w: 400, h: 400 })).toEqual({ x: 100, y: 0, w: 200, h: 400 });
    expect(contener(400, 100, { x: 10, y: 10, w: 200, h: 200 })).toEqual({ x: 10, y: 85, w: 200, h: 50 });
    expect(contener(0, 100, { x: 0, y: 0, w: 10, h: 10 }).w).toBe(0);
  });
});

describe('dibujo del collage', () => {
  type Llamada = { op: string; args: unknown[]; fillStyle: unknown; font: string };

  function grabadora(): { pincel: Pincel; llamadas: Llamada[] } {
    const llamadas: Llamada[] = [];
    const estado = { fillStyle: '' as unknown, font: '', textAlign: 'left', textBaseline: 'alphabetic' };
    const op = (nombre: string) => (...args: unknown[]) => {
      llamadas.push({ op: nombre, args, fillStyle: estado.fillStyle, font: estado.font });
    };
    const pincel = Object.assign(estado, {
      save: op('save'),
      restore: op('restore'),
      beginPath: op('beginPath'),
      roundRect: op('roundRect'),
      fill: op('fill'),
      fillRect: op('fillRect'),
      fillText: op('fillText'),
      drawImage: op('drawImage'),
    }) as unknown as Pincel;
    return { pincel, llamadas };
  }

  it('fondo --bg, prendas sobre --surface con radio de tarjeta y textos en Fraunces y Figtree', () => {
    const { pincel, llamadas } = grabadora();
    const comp = componerCollage(COMPLETO, medir);
    const img = { width: 300, height: 400 } as Imagen;
    dibujarCollage(pincel, comp, { top: img, shoes: img }, TEMA);

    expect(TEMA.bg).toBe('#FBF8F6');
    expect(TEMA.surface).toBe('#F4EFEF');
    expect(llamadas[0]).toMatchObject({ op: 'fillRect', args: [0, 0, 1080, 1350], fillStyle: '#FBF8F6' });

    const tarjetas = llamadas.filter((l) => l.op === 'fill' && l.fillStyle === TEMA.surface);
    expect(tarjetas).toHaveLength(6);
    const radios = llamadas.filter((l) => l.op === 'roundRect').map((l) => l.args[4]);
    expect(radios.filter((r) => r === RADIO_TARJETA)).toHaveLength(6);

    expect(llamadas.filter((l) => l.op === 'drawImage')).toHaveLength(2);

    const textos = llamadas.filter((l) => l.op === 'fillText');
    const titulo = textos.find((l) => l.args[0] === 'Mi outfit')!;
    expect(titulo.font).toContain('Fraunces');
    expect(titulo.font).toContain(`${FUENTES.titulo.tamano}px`);
    expect(textos.find((l) => l.args[0] === ' · rojo')!.font).toContain('Figtree');
    expect(textos.find((l) => l.args[0] === ' · rojo')!.fillStyle).toBe(TEMA.text2);
    expect(textos.find((l) => l.args[0] === 'camiseta')!.fillStyle).toBe(TEMA.text);
    // Las etiquetas van en pastilla de fondo pastel con texto en --text.
    const pastillas = llamadas.filter((l) => l.op === 'fill' && l.fillStyle === TEMA.pastilla);
    expect(pastillas).toHaveLength(2);
    expect(textos.find((l) => l.args[0] === 'oficina')!.fillStyle).toBe(TEMA.text);
  });

  it('cada foto lleva la única sombra del diseño (--shadow a 3×) y nada más la lleva', () => {
    expect(TEMA.sombra).toEqual({ x: 0, y: 18, desenfoque: 72, color: 'rgba(46, 42, 51, 0.08)' });
    expect(leerSombra('sin sombra')).toBeNull();
    const llamadas: { op: string; sombra: string }[] = [];
    const estado = { fillStyle: '', font: '', textAlign: 'left', textBaseline: 'alphabetic', shadowColor: 'transparent', shadowBlur: 0, shadowOffsetX: 0, shadowOffsetY: 0 };
    const pila: (typeof estado)[] = [];
    const op = (nombre: string) => () => llamadas.push({ op: nombre, sombra: `${estado.shadowColor} ${estado.shadowOffsetY} ${estado.shadowBlur}` });
    const pincel = Object.assign(estado, {
      save: () => pila.push({ ...estado }),
      restore: () => Object.assign(estado, pila.pop()),
      beginPath: op('beginPath'),
      roundRect: op('roundRect'),
      fill: op('fill'),
      fillRect: op('fillRect'),
      fillText: op('fillText'),
      drawImage: op('drawImage'),
    }) as unknown as Pincel;
    dibujarCollage(pincel, componerCollage(COMPLETO, medir), { top: { width: 10, height: 10 } as Imagen }, TEMA);
    const conSombra = llamadas.filter((l) => !l.sombra.startsWith('transparent'));
    expect(conSombra.map((l) => l.op)).toEqual(['drawImage']);
    expect(conSombra[0].sombra).toBe('rgba(46, 42, 51, 0.08) 18 36');
  });

  it('la foto se dibuja entera, centrada dentro de su hueco', () => {
    const { pincel, llamadas } = grabadora();
    const comp = componerCollage(COMPLETO, medir);
    dibujarCollage(pincel, comp, { top: { width: 100, height: 1000 } as Imagen }, TEMA);
    const [, x, y, w, h] = llamadas.find((l) => l.op === 'drawImage')!.args as number[];
    const foto = comp.baldosas.find((b) => b.slot === 'top')!.foto;
    expect(dentro({ x, y, w, h }, foto)).toBe(true);
    expect(w / h).toBeCloseTo(0.1, 5);
  });
});
