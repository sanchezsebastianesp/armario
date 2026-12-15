// Genera `artifacts/copia-ejemplo.json`: una copia de seguridad INVENTADA (25 prendas dibujadas, 6 outfits,
// 2 semanas de Diario) para enseñar la app. Se crea con la propia copia de la app, así el formato es válido,
// y se comprueba restaurándola en navegadores limpios. `artifacts/` está en .gitignore: no se sube.
// Uso: GENERAR_EJEMPLO=1 npx playwright test tests/e2e/ejemplo.spec.ts
import { mkdirSync, readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { copiaSchema } from '../../src/backup/format';
import { hexToLab } from '../../src/engine/color';
import { colorDePaleta, OUTFITS, PRENDAS, SILUETAS, usosDe, wearsEjemplo } from './ejemplo-datos';
import { fechaDeHoy, leerTabla } from './hoy-helpers';

test.use({ serviceWorkers: 'block' });

const SALIDA = 'artifacts/copia-ejemplo.json';

async function sembrarEjemplo(page: Page, hoy: string) {
  const wears = wearsEjemplo(hoy);
  const usos = usosDe(wears);
  const prendas = PRENDAS.map((p) => {
    const c1 = colorDePaleta(p.color);
    const c2 = p.color2 ? colorDePaleta(p.color2) : null;
    const warmth = p.warmth ?? 2;
    const uso = usos.get(p.id);
    return {
      id: p.id,
      slot: p.slot,
      sub: p.sub,
      hex: c1.hex,
      hex2: c2?.hex ?? null,
      colors: c2
        ? [
            { name: c1.name, lab: hexToLab(c1.hex), share: 0.6 },
            { name: c2.name, lab: hexToLab(c2.hex), share: 0.4 },
          ]
        : [{ name: c1.name, lab: hexToLab(c1.hex), share: 1 }],
      neutral: c1.family === 'neutro' && (!c2 || c2.family === 'neutro'),
      pattern: p.pattern ?? 'liso',
      formality: p.formality ?? 2,
      warmth,
      // Vacío = todo el año (lo normal en vaqueros, zapatos y bolsos). Solo lo claramente de frío o de calor se acota.
      seasons: warmth >= 4 ? ['otoño', 'invierno'] : warmth === 1 ? ['primavera', 'verano', 'otoño'] : [],
      texture: p.sub === 'jersey' ? 'punto' : p.sub === 'abrigo' || p.sub === 'gabardina' ? 'densa' : 'lisa',
      tags: p.tags ?? [],
      favorite: p.favorite ?? false,
      wears: uso?.wears ?? 0,
      lastWorn: uso?.lastWorn,
      silueta: SILUETAS[p.sub],
    };
  });
  await page.evaluate(
    async ({ prendas, outfits, wears }) => {
      async function dibujar(
        p: { hex: string; hex2: string | null; pattern: string; silueta: { trazo: string; detalles?: string[] } },
        conFondo: boolean,
      ): Promise<Blob> {
        const canvas = new OffscreenCanvas(240, 300);
        const ctx = canvas.getContext('2d')!;
        if (conFondo) {
          ctx.fillStyle = '#EAE4E1';
          ctx.fillRect(0, 0, 240, 300);
        }
        ctx.scale(2, 2);
        const forma = new Path2D(p.silueta.trazo);
        ctx.fillStyle = p.hex;
        ctx.fill(forma);
        if (p.pattern === 'rayas' && p.hex2) {
          ctx.save();
          ctx.clip(forma);
          ctx.fillStyle = p.hex2;
          for (let y = 12; y < 150; y += 16) ctx.fillRect(0, y, 120, 7);
          ctx.restore();
        }
        ctx.strokeStyle = '#2E2A33';
        ctx.lineWidth = 1.6;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.stroke(forma);
        ctx.lineWidth = 1.2;
        for (const d of p.silueta.detalles ?? []) ctx.stroke(new Path2D(d));
        return canvas.convertToBlob({ type: 'image/png' });
      }

      const garments: Record<string, unknown>[] = [];
      for (const p of prendas) {
        garments.push({
          id: p.id,
          slot: p.slot,
          sub: p.sub,
          photo: await dibujar(p, true),
          cutout: await dibujar(p, false),
          colors: p.colors,
          neutral: p.neutral,
          pattern: p.pattern,
          patternScale: 1,
          formality: p.formality,
          warmth: p.warmth,
          seasons: p.seasons,
          volume: 'regular',
          texture: p.texture,
          tags: p.tags,
          favorite: p.favorite,
          tagStatus: 'manual',
          wears: p.wears,
          ...(p.lastWorn ? { lastWorn: p.lastWorn } : {}),
          createdAt: '2026-11-15T10:00:00.000Z',
        });
      }
      const db = await new Promise<IDBDatabase>((res, rej) => {
        const r = indexedDB.open('armario');
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error);
      });
      await new Promise<void>((res, rej) => {
        const tx = db.transaction(['garments', 'outfits', 'wears'], 'readwrite');
        for (const g of garments) tx.objectStore('garments').put(g);
        for (const o of outfits) tx.objectStore('outfits').put(o);
        for (const w of wears) tx.objectStore('wears').add(w);
        tx.oncomplete = () => res();
        tx.onerror = () => rej(tx.error);
      });
      db.close();
    },
    { prendas, outfits: OUTFITS, wears },
  );
  await page.reload();
}

async function importar(page: Page, ruta: string, modo: 'Fusionar' | 'Reemplazar todo') {
  await page.goto('./#/ajustes');
  await page.getByLabel('Archivo de copia de seguridad').setInputFiles(ruta);
  const hoja = page.getByRole('dialog', { name: 'Importar copia' });
  await expect(hoja.getByText('25 prendas')).toBeVisible();
  if (modo === 'Reemplazar todo') {
    await hoja.getByRole('radio', { name: /Reemplazar todo/ }).check();
    await hoja.getByRole('checkbox').check();
  }
  await hoja.getByRole('button', { name: modo }).click();
}

test('genera la copia de ejemplo y comprueba que se restaura bien', async ({ page, browser }, info) => {
  test.skip(!process.env.GENERAR_EJEMPLO, 'Genera artifacts/copia-ejemplo.json: se ejecuta solo con GENERAR_EJEMPLO=1.');
  test.slow();
  mkdirSync('artifacts', { recursive: true });

  // 1) Sembrar y exportar con la copia de la propia app.
  await page.goto('./#/ajustes');
  await expect(page.getByRole('heading', { name: 'Copia de seguridad' })).toBeVisible();
  const hoy = await fechaDeHoy(page);
  await sembrarEjemplo(page, hoy);
  await page.goto('./#/ajustes');
  const descarga = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Hacer mi primera copia' }).click();
  await (await descarga).saveAs(SALIDA);

  // 2) El archivo es válido y no lleva nada personal.
  const texto = readFileSync(SALIDA, 'utf8');
  const copia = copiaSchema.parse(JSON.parse(texto));
  expect(copia.tables.garments).toHaveLength(25);
  expect(copia.tables.outfits).toHaveLength(6);
  expect(copia.tables.wears).toHaveLength(13);
  expect(copia.tables.swipes).toHaveLength(0);
  expect(copia.tables.model).toHaveLength(0);
  expect(copia.tables.settings.map((s) => s.key)).not.toContain('ubicacion');
  expect(copia.tables.settings.filter((s) => s.key !== 'lastBackup')).toEqual([]);
  expect(texto).not.toMatch(/ollama|tailscale|latitude|longitude|@/i);
  expect(new Set(copia.tables.garments.map((g) => g.slot))).toEqual(
    new Set(['top', 'bottom', 'onepiece', 'outer', 'shoes', 'bag', 'acc']),
  );
  expect(copia.tables.garments.filter((g) => g.tags.includes('impermeable'))).toHaveLength(1);
  console.log(`COPIA_EJEMPLO ${SALIDA} ${Buffer.byteLength(texto)} bytes, hoy=${hoy}`);

  // 3) Navegador limpio y vacío: Fusionar deja el ejemplo completo y Hoy ya propone outfits.
  const baseURL = info.project.use.baseURL;
  const limpio = await browser.newContext({ baseURL, serviceWorkers: 'block' });
  const p1 = await limpio.newPage();
  await p1.goto('./#/ajustes');
  await importar(p1, SALIDA, 'Fusionar');
  await expect(p1.getByText(/Listo: añadidas 25 prendas y 6 outfits/)).toBeVisible();
  expect(await leerTabla(p1, 'garments')).toHaveLength(25);
  expect(await leerTabla(p1, 'outfits')).toHaveLength(6);
  expect(await leerTabla(p1, 'wears')).toHaveLength(13);
  await p1.goto('./#/armario');
  const lista = p1.getByRole('list', { name: 'Prendas' }).getByRole('listitem');
  await expect(lista).toHaveCount(25);
  await expect
    .poll(() => p1.evaluate(() => [...document.querySelectorAll('img')].filter((i) => i.complete && i.naturalWidth > 0).length))
    .toBeGreaterThanOrEqual(25);
  await p1.reload();
  await expect(lista).toHaveCount(25);
  await p1.waitForTimeout(800);
  await p1.screenshot({ path: 'artifacts/capturas/ejemplo-armario.png' });
  await p1.goto('./#/hoy');
  await p1.reload();
  await expect(p1.getByRole('group', { name: /^Propuesta:/ })).toBeVisible();
  await p1.waitForTimeout(1500);
  await p1.screenshot({ path: 'artifacts/capturas/ejemplo-hoy.png' });
  await p1.goto('./#/diario');
  await expect(p1.getByRole('list', { name: 'Días de la semana' })).toBeVisible();
  await p1.screenshot({ path: 'artifacts/capturas/ejemplo-diario.png', fullPage: true });
  await limpio.close();

  // 4) Con datos propios ya en el móvil: Fusionar los respeta y Reemplazar los sustituye.
  const conDatos = await browser.newContext({ baseURL, serviceWorkers: 'block' });
  const p2 = await conDatos.newPage();
  await p2.goto('./#/ajustes');
  await expect(p2.getByRole('heading', { name: 'Copia de seguridad' })).toBeVisible();
  await expect
    .poll(() => p2.evaluate(async () => (await indexedDB.databases()).some((d) => d.name === 'armario')))
    .toBe(true);
  await p2.waitForTimeout(500);
  await p2.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((res, rej) => {
      const r = indexedDB.open('armario');
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    await new Promise<void>((res, rej) => {
      const tx = db.transaction('outfits', 'readwrite');
      tx.objectStore('outfits').put({ id: 'propio-1', items: {}, tags: [], favorite: false, source: 'manual', createdAt: '2026-12-01' });
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    });
    db.close();
  });
  await importar(p2, SALIDA, 'Fusionar');
  await expect(p2.getByText(/Listo: añadidas 25 prendas y 6 outfits/)).toBeVisible();
  expect((await leerTabla<{ id: string }>(p2, 'outfits')).map((o) => o.id)).toContain('propio-1');
  expect(await leerTabla(p2, 'outfits')).toHaveLength(7);
  await importar(p2, SALIDA, 'Reemplazar todo');
  await expect(p2.getByText(/ahora tienes 25 prendas y 6 outfits/)).toBeVisible();
  expect((await leerTabla<{ id: string }>(p2, 'outfits')).map((o) => o.id)).not.toContain('propio-1');
  await conDatos.close();
});
