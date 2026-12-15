// Ayudas de las pruebas de Hoy: siembran IndexedDB, simulan Open-Meteo y leen tablas.
import AxeBuilder from '@axe-core/playwright';
import { expect, type Locator, type Page } from '@playwright/test';
import { armarioDePrueba, CIUDAD_DE_PRUEBA, respuestaPronostico, type PrendaSembrada } from '../fixtures/armario';

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];
const CORS = { 'access-control-allow-origin': '*' };

/** Lugar inventado: no es ninguna ciudad real. */
export const UBICACION_PRUEBA = { nombre: 'Ciudad de Prueba', latitude: 12.5, longitude: 34.5, timezone: 'UTC' };

export async function sinViolaciones(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  const resumen = violations.map((v) => ({ regla: v.id, nodos: v.nodes.map((n) => n.target.join(' ')) }));
  expect(resumen, JSON.stringify(resumen, null, 1)).toEqual([]);
}

/** Fecha local del navegador en AAAA-MM-DD (la misma que usa la app). */
export const fechaDeHoy = (page: Page) =>
  page.evaluate(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });

/** Ninguna prueba toca la red real: todo lo de Open-Meteo se aborta salvo lo que se simule después. */
export async function bloquearRed(page: Page) {
  await page.route('https://*.open-meteo.com/**', (route) => route.abort());
}

export async function simularTiempo(page: Page, o: { actual: number; max: number; min: number; lluvia: number; codigo?: number }) {
  const hoy = await fechaDeHoy(page);
  const peticiones: string[] = [];
  await page.route('https://api.open-meteo.com/**', (route) => {
    peticiones.push(route.request().url());
    return route.fulfill({ json: respuestaPronostico(hoy, o), headers: CORS });
  });
  return peticiones;
}

export async function simularCiudades(page: Page) {
  const peticiones: string[] = [];
  await page.route('https://geocoding-api.open-meteo.com/**', (route) => {
    peticiones.push(route.request().url());
    return route.fulfill({ json: CIUDAD_DE_PRUEBA, headers: CORS });
  });
  return peticiones;
}

type Ajuste = { key: string; value: unknown };

/** Mete prendas (y ajustes) directamente en IndexedDB y recarga: el recorte de fondo tardaría minutos. */
export async function sembrar(page: Page, prendas: PrendaSembrada[] = armarioDePrueba(), ajustes: Ajuste[] = []) {
  await page.goto('./#/armario');
  await page.getByRole('heading', { level: 1 }).waitFor();
  await page.evaluate(
    async ({ prendas, ajustes }) => {
      const abrir = async (): Promise<IDBDatabase> => {
        for (let i = 0; i < 100; i++) {
          const db = await new Promise<IDBDatabase>((res, rej) => {
            const r = indexedDB.open('armario');
            r.onsuccess = () => res(r.result);
            r.onerror = () => rej(r.error);
          });
          if (db.objectStoreNames.contains('garments')) return db;
          db.close();
          await new Promise((r) => setTimeout(r, 50));
        }
        throw new Error('La base de datos no se ha creado');
      };
      const imagen = (hex: string) =>
        new Promise<Blob>((res) => {
          const c = document.createElement('canvas');
          c.width = 200;
          c.height = 240;
          const x = c.getContext('2d')!;
          x.fillStyle = hex;
          x.fillRect(40, 20, 120, 200);
          c.toBlob((b) => res(b!), 'image/png');
        });
      const db = await abrir();
      const filas = await Promise.all(
        prendas.map(async ({ hex, ...g }) => {
          const b = await imagen(hex);
          return { ...g, photo: b, cutout: b, tagStatus: 'manual', createdAt: new Date().toISOString() };
        }),
      );
      await new Promise<void>((res, rej) => {
        const tx = db.transaction(['garments', 'settings'], 'readwrite');
        for (const f of filas) tx.objectStore('garments').put(f);
        for (const a of ajustes) tx.objectStore('settings').put(a);
        tx.oncomplete = () => res();
        tx.onerror = () => rej(tx.error);
      });
      db.close();
    },
    { prendas, ajustes },
  );
  await page.reload();
}

/** Lee una tabla de IndexedDB (sin los blobs de las fotos). */
export async function leerTabla<T = Record<string, unknown>>(page: Page, tabla: string): Promise<T[]> {
  return page.evaluate(async (nombre) => {
    const db = await new Promise<IDBDatabase>((res, rej) => {
      const r = indexedDB.open('armario');
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    const filas = await new Promise<Record<string, unknown>[]>((res, rej) => {
      const r = db.transaction(nombre).objectStore(nombre).getAll();
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    db.close();
    return filas.map(({ photo: _p, cutout: _c, ...resto }) => resto) as never;
  }, tabla);
}

export const frente = (page: Page) => page.getByRole('group', { name: /^Propuesta:/ });
export const prendasDe = (carta: Locator) => carta.getByRole('list', { name: 'Prendas de esta propuesta' }).getByRole('listitem');
export const textoPrendas = async (page: Page) => (await prendasDe(frente(page)).allTextContents()).map((t) => t.trim());

const ANUNCIO = /^(Me gusta|No me gusta|Te lo pones hoy):/;
export const anuncioActual = async (page: Page) => (await page.getByRole('status').allTextContents()).find((t) => ANUNCIO.test(t)) ?? '';

/** Ejecuta una decisión y espera a que el anuncio de `aria-live` cambie (la carta ya se ha ido). */
export async function decidirYEsperar(page: Page, accion: () => Promise<void>) {
  const previo = await anuncioActual(page);
  await accion();
  await expect.poll(() => anuncioActual(page)).not.toBe(previo);
  await expect(frente(page)).toBeVisible();
}

/** Arrastra la carta de delante `dx` píxeles en horizontal con el ratón. */
export async function arrastrar(page: Page, dx: number) {
  const caja = (await frente(page).boundingBox())!;
  const x0 = caja.x + caja.width / 2;
  const y0 = caja.y + caja.height / 3;
  await page.mouse.move(x0, y0);
  await page.mouse.down();
  await page.mouse.move(x0 + dx / 2, y0, { steps: 6 });
  await page.mouse.move(x0 + dx, y0, { steps: 6 });
  await page.mouse.up();
}

/** Deja Hoy con las 22 prendas y la ubicación de prueba, con el tiempo simulado. */
export async function prepararHoy(page: Page, tiempo?: { actual: number; max: number; min: number; lluvia: number; codigo?: number }) {
  await bloquearRed(page);
  const peticiones = tiempo ? await simularTiempo(page, tiempo) : [];
  await sembrar(page, armarioDePrueba(), tiempo ? [{ key: 'location', value: UBICACION_PRUEBA }] : []);
  await page.goto('./#/hoy');
  return peticiones;
}
