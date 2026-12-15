import AxeBuilder from '@axe-core/playwright';
import { devices, expect, test, type Page } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { hexToLab } from '../../src/engine/color';
import { PALETTE } from '../../src/engine/palette';
import type { Slot } from '../../src/db/schema';

// Crear (H5): huecos, ayuda de color, guardar, completar con el motor y compartir el collage.
// Las prendas son sintéticas: formas planas de un color de la paleta, sin fotos reales.

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];
const DEFICIENCIAS = ['protanopia', 'deuteranopia', 'tritanopia', 'achromatopsia'] as const;

async function expectNoViolations(page: Page) {
  // axe mide el contraste de lo que se ve: espera a que terminen las entradas en cascada (ninguna va en bucle).
  await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined))));
  const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  const resumen = violations.map((v) => ({ regla: v.id, nodos: v.nodes.map((n) => n.target.join(' ')) }));
  expect(resumen, JSON.stringify(resumen, null, 1)).toEqual([]);
}

type Fixture = { id: string; slot: Slot; sub: string; color: string; warmth?: number };

const FIXTURES: Fixture[] = [
  { id: 'top-rojo', slot: 'top', sub: 'camiseta', color: 'rojo' },
  { id: 'top-blanco', slot: 'top', sub: 'camisa', color: 'blanco' },
  { id: 'bottom-denim', slot: 'bottom', sub: 'vaquero', color: 'denim', warmth: 3 },
  { id: 'bottom-negro', slot: 'bottom', sub: 'falda', color: 'negro' },
  { id: 'onepiece-marino', slot: 'onepiece', sub: 'vestido', color: 'azul marino' },
  { id: 'outer-camel', slot: 'outer', sub: 'chaqueta', color: 'camel', warmth: 3 },
  { id: 'shoes-blanco', slot: 'shoes', sub: 'zapatillas', color: 'blanco' },
  { id: 'shoes-negro', slot: 'shoes', sub: 'botines', color: 'negro' },
  { id: 'bag-negro', slot: 'bag', sub: 'bolso', color: 'negro' },
  { id: 'acc-oliva', slot: 'acc', sub: 'pañuelo', color: 'verde oliva' },
  { id: 'acc-beige', slot: 'acc', sub: 'cinturón', color: 'beige' },
];

/** Guarda prendas sintéticas en IndexedDB (esquema v1 tal cual) y recarga Crear. */
async function sembrar(page: Page) {
  await page.goto('./#/crear');
  await expect(page.getByRole('heading', { level: 1, name: 'Crear' })).toBeVisible();
  await page.waitForFunction(async () => (await indexedDB.databases()).some((d) => d.name === 'armario' && (d.version ?? 0) > 0));
  const datos = FIXTURES.map((f) => {
    const p = PALETTE.find((x) => x.name === f.color);
    if (!p) throw new Error(`Color fuera de la paleta: ${f.color}`);
    return { ...f, hex: p.hex, lab: hexToLab(p.hex), neutral: p.family === 'neutro' };
  });
  await page.evaluate(async (prendas) => {
    const FORMAS: Record<string, number[][]> = {
      top: [[120, 60], [280, 60], [370, 150], [320, 190], [310, 450], [90, 450], [80, 190], [30, 150]],
      bottom: [[110, 40], [290, 40], [320, 470], [215, 470], [200, 170], [185, 470], [80, 470]],
      onepiece: [[150, 30], [250, 30], [270, 160], [350, 470], [50, 470], [130, 160]],
      outer: [[120, 40], [200, 110], [280, 40], [380, 110], [360, 470], [40, 470], [20, 110]],
      shoes: [[40, 300], [150, 250], [220, 320], [360, 350], [370, 420], [40, 420]],
      bag: [[90, 200], [310, 200], [340, 440], [60, 440]],
      acc: [[60, 210], [340, 160], [350, 250], [70, 300]],
    };
    const png = (slot: string, hex: string) => {
      const c = document.createElement('canvas');
      c.width = 400;
      c.height = 500;
      const x = c.getContext('2d')!;
      x.fillStyle = hex;
      x.beginPath();
      FORMAS[slot].forEach(([px, py], i) => (i ? x.lineTo(px, py) : x.moveTo(px, py)));
      x.closePath();
      x.fill();
      return new Promise<Blob>((r) => c.toBlob((b) => r(b!), 'image/png'));
    };
    const registros = await Promise.all(
      prendas.map(async (f, i) => {
        const foto = await png(f.slot, f.hex);
        return {
          id: f.id,
          slot: f.slot,
          sub: f.sub,
          photo: foto,
          cutout: foto,
          colors: [{ name: f.color, lab: f.lab, share: 1 }],
          neutral: f.neutral,
          pattern: 'liso',
          patternScale: 1,
          formality: 2,
          warmth: f.warmth ?? 2,
          seasons: [],
          volume: 'regular',
          texture: 'lisa',
          tags: [],
          favorite: false,
          tagStatus: 'manual',
          wears: 0,
          createdAt: new Date(Date.UTC(2026, 0, 1, 0, 0, i)).toISOString(),
        };
      }),
    );
    await new Promise<void>((resolve, reject) => {
      const req = indexedDB.open('armario');
      req.onerror = () => reject(req.error);
      req.onsuccess = () => {
        const tx = req.result.transaction('garments', 'readwrite');
        for (const r of registros) tx.objectStore('garments').put(r);
        tx.oncomplete = () => {
          req.result.close();
          resolve();
        };
        tx.onerror = () => reject(tx.error);
      };
    });
  }, datos);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Arriba: Vacío' })).toBeVisible();
}

async function leerOutfits(page: Page) {
  return page.evaluate(
    () =>
      new Promise<Array<Record<string, unknown>>>((resolve, reject) => {
        const req = indexedDB.open('armario');
        req.onsuccess = () => {
          const q = req.result.transaction('outfits').objectStore('outfits').getAll();
          q.onsuccess = () => {
            req.result.close();
            resolve(q.result);
          };
          q.onerror = () => reject(q.error);
        };
      }),
  );
}

const escapar = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Toca un hueco, elige la prenda en la hoja y espera a que se cierre. */
async function elegir(page: Page, hueco: string, hoja: string, prenda: string) {
  await page.getByRole('button', { name: new RegExp(`^${escapar(hueco)}: `) }).click();
  const dialogo = page.getByRole('dialog', { name: hoja });
  await expect(dialogo).toBeVisible();
  await dialogo.getByRole('button', { name: new RegExp(`^${escapar(prenda)}`) }).click();
  await expect(dialogo).toBeHidden();
}

async function montarOutfitRojo(page: Page) {
  await elegir(page, 'Arriba', 'Arriba', 'camiseta · rojo');
  await elegir(page, 'Abajo o vestido', 'Abajo o vestido', 'vaquero · denim');
  await elegir(page, 'Calzado', 'Calzado', 'zapatillas · blanco');
}

const colores = (page: Page) => page.getByRole('region', { name: 'Colores' });

test.use({ reducedMotion: 'reduce' });

test('crear: elegir por huecos, ayuda de color en palabras y guardar con etiqueta y favorito', async ({ page }) => {
  await sembrar(page);
  await expect(colores(page)).toContainText('Elige prendas y te digo si los colores combinan.');

  await montarOutfitRojo(page);
  await expect(page.getByRole('button', { name: 'Arriba: camiseta · rojo' })).toBeVisible();
  await expect(colores(page).getByRole('listitem')).toHaveText(['Rojo con neutros: combina bien']);

  // Rojo con verde: la app lo dice en texto, con su icono, sin depender del color.
  await elegir(page, 'Accesorio', 'Accesorio', 'pañuelo · verde oliva');
  await expect(colores(page).getByRole('listitem').first()).toHaveText('Rojo y verde oliva juntos: suele chocar');
  await expect(colores(page).getByRole('listitem').first().locator('svg')).toHaveCount(1);

  // Quitar tiene botón propio (no hace falta ningún gesto).
  await page.getByRole('button', { name: 'Quitar pañuelo · verde oliva' }).click();
  await expect(page.getByRole('button', { name: 'Accesorio: Vacío' })).toBeVisible();
  await expect(colores(page).getByRole('listitem')).toHaveText(['Rojo con neutros: combina bien']);

  // Cambiar: la hoja marca la elegida y se sustituye.
  await page.getByRole('button', { name: 'Calzado: zapatillas · blanco' }).click();
  const hoja = page.getByRole('dialog', { name: 'Calzado' });
  await expect(hoja.getByRole('button', { name: /^zapatillas · blanco/ })).toHaveAttribute('aria-pressed', 'true');
  await expectNoViolations(page);
  await hoja.getByRole('button', { name: /^botines · negro/ }).click();
  await expect(page.getByRole('button', { name: 'Calzado: botines · negro' })).toBeVisible();

  const favorito = page.getByRole('button', { name: 'Favorito' });
  await favorito.click();
  await expect(favorito).toHaveAttribute('aria-pressed', 'true');

  await page.getByLabel('Nueva etiqueta').fill('  Oficina ');
  await page.getByRole('button', { name: 'Añadir' }).click();
  await expect(page.getByRole('button', { name: 'Quitar la etiqueta oficina' })).toBeVisible();
  await page.getByLabel('Nueva etiqueta').fill('oficina');
  await page.getByLabel('Nueva etiqueta').press('Enter');
  await expect(page.getByRole('alert')).toHaveText('Ya tiene la etiqueta «oficina».');

  await page.getByRole('button', { name: 'Guardar outfit' }).click();
  await expect(page.getByText('Outfit guardado.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Guardado' })).toBeDisabled();

  const outfits = await leerOutfits(page);
  expect(outfits).toHaveLength(1);
  expect(outfits[0]).toMatchObject({
    items: { top: 'top-rojo', bottom: 'bottom-denim', shoes: 'shoes-negro' },
    tags: ['oficina'],
    favorite: true,
    source: 'manual',
  });

  await expectNoViolations(page);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: 'artifacts/capturas/crear-outfit.png', fullPage: true });

  // Un cambio después de guardar se guarda en el mismo outfit.
  await page.getByRole('button', { name: 'Quitar la etiqueta oficina' }).click();
  await page.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(page.getByText('Cambios guardados.')).toBeVisible();
  const despues = await leerOutfits(page);
  expect(despues).toHaveLength(1);
  expect(despues[0]).toMatchObject({ id: outfits[0].id, tags: [], createdAt: outfits[0].createdAt });

  // El borrador sigue al volver de otra pestaña.
  await page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Armario' }).click();
  await page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Crear' }).click();
  await expect(page.getByRole('button', { name: 'Arriba: camiseta · rojo' })).toBeVisible();
});

test('crear: el vestido ocupa arriba y abajo, y «Completar huecos» rellena con el motor', async ({ page }) => {
  await sembrar(page);
  await elegir(page, 'Abajo o vestido', 'Abajo o vestido', 'vestido · azul marino');
  await expect(page.getByRole('button', { name: /^Arriba: / })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Vestido o mono: vestido · azul marino' })).toBeVisible();

  await page.getByRole('button', { name: 'Completar huecos' }).click();
  await expect(page.getByText(/^Completado: /)).toBeVisible();
  await expect(page.getByRole('button', { name: /^Calzado: (zapatillas · blanco|botines · negro)$/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Bolso: bolso · negro$/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Vestido o mono: vestido · azul marino' })).toBeVisible();
  // Sin IA: ni etiqueta ni botón.
  await expect(page.getByText(/\bIA\b/)).toHaveCount(0);

  // Elegir una prenda de abajo quita el vestido y vuelve el hueco Arriba.
  await elegir(page, 'Vestido o mono', 'Abajo o vestido', 'falda · negro');
  await expect(page.getByRole('button', { name: 'Arriba: Vacío' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Abajo o vestido: falda · negro' })).toBeVisible();

  // Objetivos táctiles de al menos 48 dp también con el outfit montado.
  const cajas = await page.locator('a[href], button').evaluateAll((els) =>
    els
      .filter((el) => el.checkVisibility())
      .map((el) => {
        const r = el.getBoundingClientRect();
        return { nombre: el.getAttribute('aria-label') || (el.textContent ?? '').trim(), w: r.width, h: r.height };
      }),
  );
  for (const c of cajas) {
    expect(c.w, `ancho de "${c.nombre}"`).toBeGreaterThanOrEqual(48);
    expect(c.h, `alto de "${c.nombre}"`).toBeGreaterThanOrEqual(48);
  }
  await expectNoViolations(page);
});

test('compartir: navigator.share recibe un File PNG de 1080×1350 con los colores del diseño', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { __compartido?: unknown };
    Object.defineProperty(Navigator.prototype, 'canShare', { configurable: true, value: (d?: ShareData) => !!d?.files?.length });
    Object.defineProperty(Navigator.prototype, 'share', {
      configurable: true,
      value: async (d: ShareData) => {
        const f = d.files![0];
        const bmp = await createImageBitmap(f);
        const c = document.createElement('canvas');
        c.width = bmp.width;
        c.height = bmp.height;
        const x = c.getContext('2d')!;
        x.drawImage(bmp, 0, 0);
        const px = (a: number, b: number) =>
          '#' + [...x.getImageData(a, b, 1, 1).data.slice(0, 3)].map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase();
        const base64 = await new Promise<string>((r) => {
          const lector = new FileReader();
          lector.onload = () => r(String(lector.result).split(',')[1]);
          lector.readAsDataURL(f);
        });
        w.__compartido = {
          esFile: f instanceof File,
          nombre: f.name,
          tipo: f.type,
          ancho: bmp.width,
          alto: bmp.height,
          esquina: px(8, 8),
          tarjeta: px(84, 400),
          titulo: d.title,
          base64,
        };
      },
    });
  });
  await sembrar(page);
  await montarOutfitRojo(page);
  await elegir(page, 'Bolso', 'Bolso', 'bolso · negro');
  await elegir(page, 'Abrigo', 'Abrigo', 'chaqueta · camel');
  await page.getByLabel('Nueva etiqueta').fill('oficina');
  await page.getByRole('button', { name: 'Añadir' }).click();

  await page.getByRole('button', { name: 'Compartir', exact: true }).click();
  const hoja = page.getByRole('dialog', { name: 'Compartir outfit' });
  const vista = hoja.getByRole('img', { name: /^Collage del outfit: camiseta · rojo, vaquero · denim/ });
  await expect(vista).toBeVisible();
  await expectNoViolations(page);
  await page.screenshot({ path: 'artifacts/capturas/crear-compartir.png' });

  await hoja.getByRole('button', { name: 'Compartir imagen' }).click();
  const compartido = (await page.waitForFunction(() => (window as unknown as { __compartido?: unknown }).__compartido)).jsonValue() as Promise<{
    esFile: boolean;
    nombre: string;
    tipo: string;
    ancho: number;
    alto: number;
    esquina: string;
    tarjeta: string;
    titulo: string;
    base64: string;
  }>;
  const r = await compartido;
  expect(r).toMatchObject({ esFile: true, tipo: 'image/png', ancho: 1080, alto: 1350, esquina: '#FBF8F6', tarjeta: '#F4EFEF', titulo: 'Mi outfit' });
  expect(r.nombre).toMatch(/^outfit-\d{4}-\d{2}-\d{2}\.png$/);
  mkdirSync('artifacts/capturas', { recursive: true });
  writeFileSync('artifacts/capturas/collage.png', Buffer.from(r.base64, 'base64'));
  await expect(hoja).toBeHidden();
  await expect(page.getByText('Imagen compartida.')).toBeVisible();
});

test('compartir sin Web Share: se descarga el PNG', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, 'share', { configurable: true, value: undefined });
    Object.defineProperty(Navigator.prototype, 'canShare', { configurable: true, value: undefined });
  });
  await sembrar(page);
  await elegir(page, 'Abajo o vestido', 'Abajo o vestido', 'vestido · azul marino');
  await elegir(page, 'Calzado', 'Calzado', 'botines · negro');

  await page.getByRole('button', { name: 'Compartir', exact: true }).click();
  const hoja = page.getByRole('dialog', { name: 'Compartir outfit' });
  await expect(hoja.getByText(/no permite compartir la imagen directamente/)).toBeVisible();
  await expect(hoja.getByRole('button', { name: 'Compartir imagen' })).toHaveCount(0);
  const descarga = page.waitForEvent('download');
  await hoja.getByRole('button', { name: 'Descargar imagen' }).click();
  const archivo = await descarga;
  expect(archivo.suggestedFilename()).toMatch(/^outfit-\d{4}-\d{2}-\d{2}\.png$/);
  const ruta = 'artifacts/capturas/collage-vestido.png';
  await archivo.saveAs(ruta);
  const png = readFileSync(ruta);
  expect(png.subarray(1, 4).toString('ascii')).toBe('PNG');
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1080, 1350]);
  await expect(page.getByText('Imagen descargada.')).toBeVisible();
});

for (const deficiencia of DEFICIENCIAS) {
  test(`crear con un outfit, simulando ${deficiencia}`, async ({ page, context }) => {
    await sembrar(page);
    await montarOutfitRojo(page);
    await elegir(page, 'Accesorio', 'Accesorio', 'pañuelo · verde oliva');
    await page.getByRole('button', { name: 'Favorito' }).click();
    const cdp = await context.newCDPSession(page);
    await cdp.send('Emulation.setEmulatedVisionDeficiency', { type: deficiencia });
    await page.evaluate(() => document.fonts.ready);
    // El aviso se entiende sin color: icono de advertencia y la frase.
    await expect(colores(page).getByRole('listitem').first()).toHaveText('Rojo y verde oliva juntos: suele chocar');
    await page.screenshot({ path: `artifacts/daltonismo/${deficiencia}-crear-outfit.png`, fullPage: true });
  });
}

test('demo: compartir un outfit (vídeo)', async ({ browser }, info) => {
  // Solo graba un vídeo de demostración; necesita ffmpeg de Playwright (`npx playwright install ffmpeg`).
  test.skip(!process.env.GRABAR_DEMO, 'Demo en vídeo: se ejecuta solo con GRABAR_DEMO=1.');
  test.slow();
  const dir = 'artifacts/demo';
  const context = await browser.newContext({
    ...devices['Pixel 7'],
    baseURL: info.project.use.baseURL,
    reducedMotion: 'no-preference',
    recordVideo: { dir, size: { width: 412, height: 915 } },
  });
  const page = await context.newPage();
  await page.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, 'canShare', { configurable: true, value: () => true });
    Object.defineProperty(Navigator.prototype, 'share', { configurable: true, value: () => new Promise((r) => setTimeout(r, 600)) });
  });
  const pausa = () => page.waitForTimeout(700);
  await sembrar(page);
  await pausa();
  await elegir(page, 'Arriba', 'Arriba', 'camiseta · rojo');
  await pausa();
  await elegir(page, 'Abajo o vestido', 'Abajo o vestido', 'vaquero · denim');
  await pausa();
  await page.getByRole('button', { name: 'Completar huecos' }).click();
  await expect(page.getByText(/^Completado: /)).toBeVisible();
  await pausa();
  await page.getByRole('region', { name: 'Colores' }).scrollIntoViewIfNeeded();
  await pausa();
  await page.getByLabel('Nueva etiqueta').fill('oficina');
  await page.getByRole('button', { name: 'Añadir' }).click();
  await pausa();
  await page.getByRole('button', { name: 'Guardar outfit' }).click();
  await pausa();
  await page.getByRole('button', { name: 'Compartir', exact: true }).click();
  const hoja = page.getByRole('dialog', { name: 'Compartir outfit' });
  await expect(hoja.getByRole('img')).toBeVisible();
  await page.waitForTimeout(1500);
  await hoja.getByRole('button', { name: 'Compartir imagen' }).click();
  await expect(page.getByText('Imagen compartida.')).toBeVisible();
  await page.waitForTimeout(1500);
  const video = page.video();
  await context.close();
  if (video) {
    await video.saveAs(`${dir}/compartir-un-outfit.webm`);
    await video.delete();
  }
});
