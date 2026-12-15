import { readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];
const RECORTE_MAX_MS = 150_000;

async function sinViolaciones(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  const resumen = violations.map((v) => ({ regla: v.id, nodos: v.nodes.map((n) => n.target.join(' ')) }));
  expect(resumen, JSON.stringify(resumen, null, 1)).toEqual([]);
}

async function fotoDePrueba(page: Page, color: string, ancho: number): Promise<Buffer> {
  const dataUrl = await page.evaluate(
    ([c, w]) => {
      const canvas = document.createElement('canvas');
      canvas.width = w as number;
      canvas.height = 600;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('sin canvas');
      ctx.fillStyle = '#EDEDED';
      ctx.fillRect(0, 0, canvas.width, 600);
      ctx.fillStyle = c as string;
      ctx.beginPath();
      ctx.moveTo(150, 90);
      ctx.lineTo(330, 90);
      ctx.lineTo(400, 190);
      ctx.lineTo(360, 220);
      ctx.lineTo(360, 520);
      ctx.lineTo(120, 520);
      ctx.lineTo(120, 220);
      ctx.lineTo(80, 190);
      ctx.closePath();
      ctx.fill();
      return canvas.toDataURL('image/png');
    },
    [color, ancho],
  );
  return Buffer.from(dataUrl.split(',')[1], 'base64');
}

async function anadirPrenda(page: Page, color: string, nombre: string, ancho: number) {
  await page.getByRole('button', { name: 'Añadir prenda', exact: true }).click();
  const hoja = page.getByRole('dialog', { name: 'Añadir prenda' });
  await hoja.locator('input[type="file"]').first().setInputFiles({
    name: `${nombre}.png`,
    mimeType: 'image/png',
    buffer: await fotoDePrueba(page, color, ancho),
  });
  const guardar = hoja.getByRole('button', { name: 'Guardar prenda' });
  await expect(guardar).toBeEnabled({ timeout: RECORTE_MAX_MS });
  await hoja.getByLabel('Qué es (opcional)').fill(nombre);
  await guardar.click();
  await expect(hoja).toBeHidden();
}

type Huella = { id: string; slot: string; sub: string; photo: [string, number, string]; cutout: [string, number, string] | null };

/** Lee IndexedDB sin pasar por la app: id, tipo, tamaño y SHA-256 de cada foto. */
async function instantanea(page: Page): Promise<{ prendas: Huella[]; outfits: string[]; ajustes: string[] }> {
  await baseLista(page);
  return page.evaluate(async () => {
    const abrir = () =>
      new Promise<IDBDatabase>((ok, ko) => {
        const r = indexedDB.open('armario');
        r.onsuccess = () => ok(r.result);
        r.onerror = () => ko(r.error);
      });
    const todo = <T,>(d: IDBDatabase, tabla: string) =>
      new Promise<T[]>((ok, ko) => {
        const r = d.transaction(tabla).objectStore(tabla).getAll();
        r.onsuccess = () => ok(r.result as T[]);
        r.onerror = () => ko(r.error);
      });
    const sha = async (b: Blob) =>
      [...new Uint8Array(await crypto.subtle.digest('SHA-256', await b.arrayBuffer()))]
        .map((x) => x.toString(16).padStart(2, '0'))
        .join('');
    const foto = async (b: Blob | null): Promise<[string, number, string] | null> =>
      b ? [b.type, b.size, await sha(b)] : null;
    const d = await abrir();
    const garments = await todo<{ id: string; slot: string; sub: string; photo: Blob; cutout: Blob | null }>(d, 'garments');
    const outfits = await todo<{ id: string }>(d, 'outfits');
    const settings = await todo<{ key: string }>(d, 'settings');
    d.close();
    const prendas = await Promise.all(
      garments
        .sort((a, b) => a.id.localeCompare(b.id))
        .map(async (g) => ({
          id: g.id,
          slot: g.slot,
          sub: g.sub,
          photo: (await foto(g.photo)) as [string, number, string],
          cutout: await foto(g.cutout),
        })),
    );
    return { prendas, outfits: outfits.map((o) => o.id).sort(), ajustes: settings.map((s) => s.key).sort() };
  });
}

/** Dexie abre la base al cargar la pantalla; abrirla antes a mano la dejaría vacía y sin tablas. */
async function baseLista(page: Page) {
  await expect
    .poll(() => page.evaluate(async () => (await indexedDB.databases()).some((d) => d.name === 'armario' && (d.version ?? 0) >= 10)))
    .toBe(true);
}

async function sembrar(page: Page, tabla: string, fila: unknown) {
  await baseLista(page);
  await page.evaluate(
    async ([t, f]) => {
      const d = await new Promise<IDBDatabase>((ok, ko) => {
        const r = indexedDB.open('armario');
        r.onsuccess = () => ok(r.result);
        r.onerror = () => ko(r.error);
      });
      await new Promise<void>((ok, ko) => {
        const tx = d.transaction(t as string, 'readwrite');
        tx.objectStore(t as string).put(f);
        tx.oncomplete = () => ok();
        tx.onerror = () => ko(tx.error);
      });
      d.close();
    },
    [tabla, fila],
  );
}

async function borrarBaseDeDatos(page: Page) {
  await page.evaluate(
    () =>
      new Promise<void>((ok, ko) => {
        const r = indexedDB.deleteDatabase('armario');
        r.onsuccess = () => ok();
        r.onerror = () => ko(r.error);
        r.onblocked = () => setTimeout(() => ok(), 1500);
      }),
  );
}

// El escritorio (Edge) sí tiene Web Share; en la prueba se quita para forzar la descarga.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
    Object.defineProperty(navigator, 'canShare', { value: undefined, configurable: true });
  });
});

test('primera copia, borrar todo, importar: vuelve todo con las fotos idénticas', async ({ page }, info) => {
  test.setTimeout(RECORTE_MAX_MS * 2 + 180_000);
  await page.goto('./#/armario');
  await expect(page.getByRole('heading', { name: 'Tu armario está vacío' })).toBeVisible();
  await anadirPrenda(page, '#B3262E', 'camiseta', 480);
  await anadirPrenda(page, '#4A6A8F', 'vaquero', 520);
  await expect(page.getByRole('list', { name: 'Prendas' }).getByRole('listitem')).toHaveCount(2);
  await sembrar(page, 'outfits', {
    id: 'outfit-e2e',
    items: {},
    tags: [],
    favorite: true,
    source: 'manual',
    createdAt: '2026-12-01T10:00:00.000Z',
  });
  const antes = await instantanea(page);
  expect(antes.prendas).toHaveLength(2);
  expect(antes.prendas[0].photo[1]).toBeGreaterThan(100);

  // Demo: "hacer su primera copia"
  await page.goto('./#/ajustes');
  await expect(page.getByText('Todavía no has hecho ninguna copia.')).toBeVisible();
  await expect(page.getByText(/Sin protección|Protegido|no dice si protege/)).toBeVisible();
  await sinViolaciones(page);
  await page.screenshot({ path: 'artifacts/capturas/ajustes-sin-copia.png', fullPage: true });
  const descarga = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Hacer mi primera copia' }).click();
  const archivo = await descarga;
  expect(archivo.suggestedFilename()).toMatch(/^armario-copia-\d{4}-\d{2}-\d{2}\.json$/);
  const ruta = info.outputPath('copia.json');
  await archivo.saveAs(ruta);
  await expect(page.getByText(/Última copia:/)).toBeVisible();
  await expect(page.getByText('Todavía no has hecho ninguna copia.')).toHaveCount(0);
  await page.screenshot({ path: 'artifacts/capturas/ajustes-con-copia.png', fullPage: true });
  const json = JSON.parse(readFileSync(ruta, 'utf8'));
  expect(json).toMatchObject({ app: 'armario', version: 1 });
  expect(json.tables.garments).toHaveLength(2);

  // Se borra todo y se importa: fusionar sobre un armario vacío.
  await borrarBaseDeDatos(page);
  await page.goto('./#/armario');
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Tu armario está vacío' })).toBeVisible();
  await page.goto('./#/ajustes');
  await expect(page.getByText('Todavía no has hecho ninguna copia.')).toBeVisible();
  await page.getByLabel('Archivo de copia de seguridad').setInputFiles(ruta);
  const hoja = page.getByRole('dialog', { name: 'Importar copia' });
  await expect(hoja.getByText('2 prendas')).toBeVisible();
  await sinViolaciones(page);
  await page.screenshot({ path: 'artifacts/capturas/ajustes-importar.png' });
  await hoja.getByRole('button', { name: 'Fusionar' }).click();
  await expect(page.getByText(/Listo: añadidas 2 prendas y 1 outfits/)).toBeVisible();

  const despues = await instantanea(page);
  expect(despues.prendas).toEqual(antes.prendas); // mismo tipo, tamaño y hash en foto y recorte
  expect(despues.outfits).toEqual(['outfit-e2e']);
  await page.goto('./#/armario');
  await expect(page.getByRole('list', { name: 'Prendas' }).getByRole('listitem')).toHaveCount(2);

  // Fusionar otra vez no duplica nada.
  await page.goto('./#/ajustes');
  await page.getByLabel('Archivo de copia de seguridad').setInputFiles(ruta);
  await page.getByRole('dialog', { name: 'Importar copia' }).getByRole('button', { name: 'Fusionar' }).click();
  await expect(page.getByText(/Listo: añadidas 0 prendas y 0 outfits/)).toBeVisible();
  expect((await instantanea(page)).prendas).toEqual(antes.prendas);

  // Reemplazar exige confirmación explícita.
  await page.getByLabel('Archivo de copia de seguridad').setInputFiles(ruta);
  const hoja2 = page.getByRole('dialog', { name: 'Importar copia' });
  await hoja2.getByRole('radio', { name: /Reemplazar todo/ }).check();
  const boton = hoja2.getByRole('button', { name: 'Reemplazar todo' });
  await expect(boton).toBeDisabled();
  await sinViolaciones(page);
  await hoja2.getByRole('checkbox').check();
  await boton.click();
  await expect(page.getByText(/ahora tienes 2 prendas y 1 outfits/)).toBeVisible();
  expect((await instantanea(page)).prendas).toEqual(antes.prendas);
});

test('un archivo que no vale no cambia nada y se explica', async ({ page }) => {
  await page.goto('./#/ajustes');
  await sembrar(page, 'outfits', { id: 'previo', items: {}, tags: [], favorite: false, source: 'manual', createdAt: '2026-12-01' });
  const antes = await instantanea(page);
  const entrada = page.getByLabel('Archivo de copia de seguridad');

  await entrada.setInputFiles({ name: 'roto.json', mimeType: 'application/json', buffer: Buffer.from('{"app": "armario", "ver') });
  await expect(page.getByRole('alert')).toContainText('No se puede leer este archivo');
  await sinViolaciones(page);

  const futura = { app: 'armario', version: 99, exportedAt: '2030-01-01T00:00:00.000Z', tables: {} };
  await entrada.setInputFiles({ name: 'futura.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(futura)) });
  await expect(page.getByRole('alert')).toContainText('versión más nueva');

  const incompleta = { app: 'armario', version: 1, exportedAt: '2030-01-01T00:00:00.000Z', tables: { garments: [{ id: 'x' }] } };
  await entrada.setInputFiles({ name: 'mal.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(incompleta)) });
  await expect(page.getByRole('alert')).toContainText('dañada o incompleta');
  await expect(page.getByRole('dialog', { name: 'Importar copia' })).toBeHidden();
  expect(await instantanea(page)).toEqual(antes);
});

test('comparte con la hoja del sistema cuando el navegador puede', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'canShare', { value: () => true, configurable: true });
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async (datos: ShareData) => {
        const f = datos.files?.[0];
        (window as unknown as { compartido: unknown }).compartido = f ? { nombre: f.name, tipo: f.type, texto: await f.text() } : null;
      },
    });
  });
  await page.goto('./#/ajustes');
  await page.getByRole('button', { name: 'Hacer mi primera copia' }).click();
  await expect(page.getByText(/Última copia:/)).toBeVisible();
  const c = (await page.evaluate(() => (window as unknown as { compartido: { nombre: string; tipo: string; texto: string } }).compartido));
  expect(c.tipo).toBe('application/json');
  expect(JSON.parse(c.texto)).toMatchObject({ app: 'armario', version: 1 });
});

test('avisa con texto si la última copia tiene más de 14 días', async ({ page }) => {
  await page.goto('./#/ajustes');
  const hace = (d: number) => new Date(Date.now() - d * 86_400_000).toISOString();
  await sembrar(page, 'settings', { key: 'lastBackup', value: hace(20) });
  await page.reload();
  await expect(page.getByText('Toca hacer una copia nueva.')).toBeVisible();
  await expect(page.getByText(/hace 20 días/)).toBeVisible();
  await sinViolaciones(page);
  await sembrar(page, 'settings', { key: 'lastBackup', value: hace(3) });
  await page.reload();
  await expect(page.getByText('Toca hacer una copia nueva.')).toHaveCount(0);
  await expect(page.getByText(/hace 3 días/)).toBeVisible();
});
