import { describe, expect, it } from 'vitest';
import {
  archivoATablas,
  CLAVE_ULTIMA_COPIA,
  leerCopia,
  planFusion,
  serializar,
  tablasAArchivo,
  ultimaCopiaTras,
  type Tablas,
} from '../../../src/backup/copia';
import { estadoCopia } from '../../../src/backup/recordatorio';
import type { Garment } from '../../../src/db/schema';

const bytes = (...n: number[]) => new Uint8Array(n);
const leerBytes = async (b: Blob) => new Uint8Array(await b.arrayBuffer());

function prenda(id: string, foto: Uint8Array, conCutout = true): Garment {
  return {
    id,
    slot: 'top',
    sub: 'camiseta',
    photo: new Blob([foto as BlobPart], { type: 'image/jpeg' }),
    cutout: conCutout ? new Blob([bytes(255, 0, 7, 128) as BlobPart], { type: 'image/png' }) : null,
    colors: [{ name: 'rojo', lab: [40, 60, 30], share: 1 }],
    neutral: false,
    pattern: 'liso',
    patternScale: 1,
    formality: 2,
    warmth: 3,
    seasons: ['verano'],
    volume: 'regular',
    texture: 'lisa',
    tags: ['basico'],
    favorite: true,
    tagStatus: 'manual',
    wears: 2,
    lastWorn: '2026-12-01',
    createdAt: '2026-11-30T10:00:00.000Z',
  };
}

function tablas(): Tablas {
  return {
    garments: [prenda('g1', bytes(0, 1, 2, 250, 251, 252, 253, 254, 255)), prenda('g2', bytes(9, 8, 7), false)],
    outfits: [{ id: 'o1', items: { top: 'g1' }, tags: [], favorite: false, source: 'manual', createdAt: '2026-12-01T00:00:00.000Z' }],
    swipes: [
      { id: 3, outfitKey: 'k', liked: true, at: '2026-12-02T00:00:00.000Z', features: ['a'] },
      // «Me lo pongo hoy» cuenta como 1,5: la copia no puede perder ese peso.
      { id: 4, outfitKey: 'k2', liked: true, at: '2026-12-03T00:00:00.000Z', features: ['b'], peso: 1.5 },
    ],
    wears: [{ id: 4, date: '2026-12-03', garmentIds: ['g1'], status: 'puesto' }],
    model: [{ key: 'model', w: { a: 0.5 }, n: 3 }],
    settings: [{ key: 'ubicacion', value: { lat: 1, lon: 2 } }],
  };
}

const AHORA = new Date('2026-12-15T08:00:00.000Z');

describe('copia de seguridad: ida y vuelta', () => {
  it('conserva tablas y fotos byte a byte', async () => {
    const original = tablas();
    const texto = serializar(await tablasAArchivo(original, AHORA));
    const lectura = leerCopia(texto);
    if (!lectura.ok) throw new Error(lectura.mensaje);
    expect(lectura.copia.version).toBe(1);
    expect(lectura.copia.exportedAt).toBe(AHORA.toISOString());

    const vuelta = archivoATablas(lectura.copia);
    expect(vuelta.outfits).toEqual(original.outfits);
    expect(vuelta.swipes).toEqual(original.swipes);
    expect(vuelta.wears).toEqual(original.wears);
    expect(vuelta.model).toEqual(original.model);
    expect(vuelta.settings).toEqual(original.settings);
    expect(vuelta.garments).toHaveLength(2);
    for (const [i, g] of vuelta.garments.entries()) {
      const o = original.garments[i];
      expect({ ...g, photo: 0, cutout: 0 }).toEqual({ ...o, photo: 0, cutout: 0 });
      expect(g.photo.type).toBe(o.photo.type);
      expect(g.photo.size).toBe(o.photo.size);
      expect(await leerBytes(g.photo)).toEqual(await leerBytes(o.photo));
      expect(g.cutout === null).toBe(o.cutout === null);
      if (g.cutout && o.cutout) expect(await leerBytes(g.cutout)).toEqual(await leerBytes(o.cutout));
    }
  });

  it('un armario vacío también viaja', async () => {
    const vacio: Tablas = { garments: [], outfits: [], swipes: [], wears: [], model: [], settings: [] };
    expect(leerCopia(serializar(await tablasAArchivo(vacio, AHORA))).ok).toBe(true);
  });
});

describe('copia de seguridad: archivos que no valen', () => {
  const ok = async () => JSON.parse(serializar(await tablasAArchivo(tablas(), AHORA)));

  it.each([
    ['texto que no es JSON', '{"app": "armario", "version": 1, "tables": {'],
    ['vacío', ''],
    ['JSON de otra cosa', '{"hola": 1}'],
    ['una lista', '[1, 2, 3]'],
  ])('%s: rechaza con mensaje', (_n, texto) => {
    const r = leerCopia(texto);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.mensaje.length).toBeGreaterThan(20);
  });

  it('versión más nueva: pide actualizar la app', async () => {
    const copia = await ok();
    copia.version = 2;
    const r = leerCopia(JSON.stringify(copia));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.mensaje).toMatch(/más nueva.*formato 2/);
  });

  it('versión 0 o negativa: formato desconocido', async () => {
    const copia = await ok();
    copia.version = 0;
    const r = leerCopia(JSON.stringify(copia));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.mensaje).toMatch(/formato 0/);
  });

  it('versión que no es número: no es una copia', async () => {
    const copia = await ok();
    copia.version = 'uno';
    expect(leerCopia(JSON.stringify(copia)).ok).toBe(false);
  });

  it('una prenda con un campo corrupto: señala dónde y no acepta nada', async () => {
    const copia = await ok();
    copia.tables.garments[1].slot = 'sombrero';
    const r = leerCopia(JSON.stringify(copia));
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.detalle).toMatch(/garments › 1 › slot/);
      expect(r.mensaje).not.toMatch(/garments|slot|›/); // la usuaria no ve rutas técnicas
    }
  });

  it('foto con base64 roto', async () => {
    const copia = await ok();
    copia.tables.garments[0].photo.data = 'esto no es base64!!';
    expect(leerCopia(JSON.stringify(copia)).ok).toBe(false);
  });

  it('falta una tabla', async () => {
    const copia = await ok();
    delete copia.tables.outfits;
    expect(leerCopia(JSON.stringify(copia)).ok).toBe(false);
  });
});

describe('fusionar', () => {
  it('no duplica ids: lo local manda y se añade lo que falta', () => {
    const local = tablas();
    const localPrenda = { ...local.garments[0], sub: 'versión local' };
    local.garments = [localPrenda];
    const entrante = tablas();
    entrante.garments.push(prenda('g3', bytes(1)));
    entrante.swipes.push({ id: 9, outfitKey: 'otro', liked: false, at: '2026-12-05T00:00:00.000Z', features: [] });
    entrante.settings.push({ key: CLAVE_ULTIMA_COPIA, value: '2020-01-01T00:00:00.000Z' });

    const plan = planFusion(local, entrante);
    expect(plan.garments.map((g) => g.id)).toEqual(['g2', 'g3']);
    expect(plan.outfits).toEqual([]); // o1 ya estaba
    expect(plan.swipes).toHaveLength(1); // el repetido se descarta
    expect(plan.swipes[0]).not.toHaveProperty('id'); // el id autoincremental lo da Dexie
    expect(plan.wears).toEqual([]);
    expect(plan.model).toEqual([]); // el modelo de gustos local manda
    expect(plan.settings).toEqual([]); // ubicacion ya estaba; lastBackup no se importa
    expect(plan.omitidas).toBeGreaterThan(0);
  });

  it('con el armario local vacío, entra todo', () => {
    const vacio: Tablas = { garments: [], outfits: [], swipes: [], wears: [], model: [], settings: [] };
    const plan = planFusion(vacio, tablas());
    expect(plan.garments).toHaveLength(2);
    expect(plan.outfits).toHaveLength(1);
    expect(plan.model).toHaveLength(1);
    expect(plan.omitidas).toBe(0);
  });

  it('la fecha de última copia nunca retrocede', () => {
    expect(ultimaCopiaTras('2026-12-10T00:00:00.000Z', '2026-11-01T00:00:00.000Z')).toBe('2026-12-10T00:00:00.000Z');
    expect(ultimaCopiaTras(undefined, '2026-11-01T00:00:00.000Z')).toBe('2026-11-01T00:00:00.000Z');
  });
});

describe('recordatorio cada 14 días', () => {
  const iso = (dias: number) => new Date(AHORA.getTime() - dias * 86_400_000).toISOString();

  it('sin copia: nunca', () => {
    expect(estadoCopia(undefined, AHORA).tipo).toBe('nunca');
    expect(estadoCopia('basura', AHORA).tipo).toBe('nunca');
  });
  it('a los 14 días sigue al día; a los 15 avisa', () => {
    expect(estadoCopia(iso(0), AHORA)).toMatchObject({ tipo: 'al-dia', dias: 0 });
    expect(estadoCopia(iso(14), AHORA).tipo).toBe('al-dia');
    expect(estadoCopia(iso(15), AHORA)).toMatchObject({ tipo: 'vieja', dias: 15 });
  });
});
