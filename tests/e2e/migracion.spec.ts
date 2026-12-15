// Migración v2 de la base (H9): las temporadas de las prendas ya guardadas se recalculan con la regla nueva.
import { expect, test } from '@playwright/test';
import { leerTabla } from './hoy-helpers';

test.use({ serviceWorkers: 'block' });

test('una base de la versión 1 se actualiza y «Entretiempo» ya vale en invierno', async ({ page }) => {
  // Una página de la misma app que no abre la base: se crea a mano la base como la dejaba la versión 1.
  await page.goto('./manifest.webmanifest');
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((res, rej) => {
      const r = indexedDB.open('armario', 10); // Dexie multiplica por 10: versión 1 = 10
      r.onupgradeneeded = () => {
        const d = r.result;
        const g = d.createObjectStore('garments', { keyPath: 'id' });
        for (const i of ['slot', 'favorite', 'tagStatus', 'lastWorn']) g.createIndex(i, i);
        g.createIndex('tags', 'tags', { multiEntry: true });
        const o = d.createObjectStore('outfits', { keyPath: 'id' });
        o.createIndex('favorite', 'favorite');
        o.createIndex('tags', 'tags', { multiEntry: true });
        o.createIndex('createdAt', 'createdAt');
        const s = d.createObjectStore('swipes', { keyPath: 'id', autoIncrement: true });
        s.createIndex('outfitKey', 'outfitKey');
        s.createIndex('at', 'at');
        const w = d.createObjectStore('wears', { keyPath: 'id', autoIncrement: true });
        w.createIndex('date', 'date');
        w.createIndex('status', 'status');
        d.createObjectStore('model', { keyPath: 'key' });
        d.createObjectStore('settings', { keyPath: 'key' });
      };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    const base = {
      sub: 'x',
      photo: new Blob(['a'], { type: 'image/png' }),
      cutout: null,
      colors: [{ name: 'negro', lab: [10, 0, 0], share: 1 }],
      neutral: true,
      pattern: 'liso',
      patternScale: 1,
      formality: 2,
      volume: 'regular',
      texture: 'lisa',
      tags: [],
      favorite: false,
      tagStatus: 'manual',
      wears: 0,
      createdAt: '2026-11-01T10:00:00.000Z',
    };
    const viejas = [
      { ...base, id: 'vaquero', slot: 'bottom', warmth: 3, seasons: ['primavera', 'otoño'] },
      { ...base, id: 'abrigo', slot: 'outer', warmth: 5, seasons: ['otoño', 'invierno'] },
      { ...base, id: 'camiseta', slot: 'top', warmth: 1, seasons: ['primavera', 'verano'] },
      { ...base, id: 'bolso', slot: 'bag', warmth: 1, seasons: ['primavera', 'verano'] },
    ];
    await new Promise<void>((res, rej) => {
      const tx = db.transaction('garments', 'readwrite');
      for (const g of viejas) tx.objectStore('garments').put(g);
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    });
    db.close();
  });

  await page.goto('./#/armario');
  await expect(page.getByRole('list', { name: 'Prendas' }).getByRole('listitem')).toHaveCount(4);
  const prendas = await leerTabla<{ id: string; seasons: string[] }>(page, 'garments');
  const temporadas = Object.fromEntries(prendas.map((g) => [g.id, g.seasons]));
  expect(temporadas).toEqual({
    vaquero: [],
    abrigo: ['otoño', 'invierno'],
    camiseta: ['primavera', 'verano', 'otoño'],
    bolso: [],
  });
});
