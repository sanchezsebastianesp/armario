import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { AHORA, ARMARIO, leerPrenda, sembrar } from './semilla';

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];

async function expectNoViolations(page: Page) {
  // La cascada de entrada empieza con opacidad 0: el contraste se mide con todo ya quieto.
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));
  const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  const resumen = violations.map((v) => ({ regla: v.id, nodos: v.nodes.map((n) => n.target.join(' ')) }));
  expect(resumen, JSON.stringify(resumen, null, 1)).toEqual([]);
}

/** Abre el Diario con la fecha fija del miércoles 16 de diciembre y, si se pide, con datos. */
async function abrirDiario(page: Page, conDatos = true) {
  await page.clock.setFixedTime(AHORA);
  await page.goto('./#/diario');
  const dias = page.getByRole('list', { name: 'Días de la semana' });
  // «Sin apuntar» solo sale cuando la app ya ha abierto la base: entonces se puede sembrar.
  await expect(dias.getByText('Sin apuntar').first()).toBeVisible();
  if (conDatos) {
    await sembrar(page, ARMARIO);
    await expect(dias.getByText('Planeado', { exact: true })).toHaveCount(2);
  }
  return dias;
}

/** Elige una opción tocando su etiqueta, como haría la usuaria (el radio está oculto a la vista). */
async function elegir(radio: Locator) {
  await radio.locator('xpath=ancestor::label[1]').click();
  await expect(radio).toBeChecked();
}

const fila = (page: Page, nombre: RegExp) =>
  page.getByRole('list', { name: 'Días de la semana' }).getByRole('listitem').filter({ hasText: nombre });

test('lista semanal de lunes a domingo con miniatura, estado e icono', async ({ page }) => {
  const dias = await abrirDiario(page);
  await expect(page.getByRole('heading', { level: 2, name: '14–20 de diciembre' })).toBeVisible();
  const items = dias.locator(':scope > li');
  await expect(items).toHaveCount(7);
  await expect(items.first().locator('time')).toHaveAttribute('dateTime', '2026-12-14');
  await expect(items.last().locator('time')).toHaveAttribute('dateTime', '2026-12-20');

  // Hoy se marca con aria-current, borde y la palabra «Hoy», no solo con color.
  const hoy = dias.locator('[aria-current="date"]');
  await expect(hoy).toHaveCount(1);
  await expect(hoy).toContainText('Hoy');
  await expect(hoy.locator('time')).toHaveAttribute('dateTime', '2026-12-16');

  const lunes = fila(page, /lunes 14 de diciembre/);
  await expect(lunes).toContainText('Me lo puse');
  await expect(lunes).toContainText('camiseta · blanco');
  await expect(lunes).toContainText('vaquero · denim');
  await expect(lunes.locator('svg').first()).toBeVisible();
  await expect(lunes.locator('img')).toHaveCount(3);

  await expect(fila(page, /martes 15/)).toContainText('Planeado');
  await expect(fila(page, /viernes 18/)).toContainText('Planeado');
  await expect(fila(page, /jueves 17/)).toContainText('Nada planeado');
});

test('apunta a mano un outfit guardado como «Me lo puse» y suma el uso a sus prendas', async ({ page }) => {
  await abrirDiario(page);
  expect(await leerPrenda(page, 'g-jer')).toEqual({ wears: 5, lastWorn: '2026-11-20' });

  await page.getByRole('button', { name: 'Apuntar el miércoles 16 de diciembre' }).click();
  const hoja = page.getByRole('dialog', { name: 'Miércoles 16 de diciembre' });
  await expect(hoja.getByRole('radio', { name: 'Me lo puse' })).toBeChecked();

  // Sin elegir outfit, el error dice qué pasa y qué hacer.
  await hoja.getByRole('button', { name: 'Guardar en el diario' }).click();
  await expect(hoja.getByRole('alert')).toHaveText('Elige un outfit de la lista para apuntarlo.');

  await expectNoViolations(page);
  await elegir(hoja.getByRole('radio', { name: /jersey · gris/ }));
  await hoja.getByRole('button', { name: 'Guardar en el diario' }).click();
  await expect(hoja).toBeHidden();
  await expect(page.getByText('Apuntado el miércoles 16 de diciembre: Me lo puse.')).toBeVisible();

  const miercoles = fila(page, /miércoles 16/);
  await expect(miercoles).toContainText('Me lo puse');
  await expect(miercoles).toContainText('jersey · gris');
  await expect(page.getByRole('button', { name: 'Cambiar el miércoles 16 de diciembre' })).toBeVisible();
  expect(await leerPrenda(page, 'g-jer')).toEqual({ wears: 6, lastWorn: '2026-12-16' });
  expect(await leerPrenda(page, 'g-bot')).toEqual({ wears: 1, lastWorn: '2026-12-16' });

  // El mismo outfit el mismo día no se cuenta dos veces.
  await page.getByRole('button', { name: 'Cambiar el miércoles 16 de diciembre' }).click();
  await elegir(hoja.getByRole('radio', { name: /jersey · gris/ }));
  await hoja.getByRole('button', { name: 'Guardar en el diario' }).click();
  await expect(page.getByText('Ya estaba apuntado como Me lo puse.')).toBeVisible();
  expect(await leerPrenda(page, 'g-jer')).toEqual({ wears: 6, lastWorn: '2026-12-16' });
});

test('un día planeado se marca como puesto; quitarlo devuelve los usos', async ({ page }) => {
  await abrirDiario(page);

  await page.getByRole('button', { name: 'Cambiar el martes 15 de diciembre' }).click();
  let hoja = page.getByRole('dialog', { name: 'Martes 15 de diciembre' });
  await hoja.getByRole('button', { name: 'Me lo puse' }).click();
  await expect(hoja).toBeHidden();
  await expect(fila(page, /martes 15/)).toContainText('Me lo puse');
  expect(await leerPrenda(page, 'g-cam')).toEqual({ wears: 4, lastWorn: '2026-12-15' });
  expect(await leerPrenda(page, 'g-pan')).toEqual({ wears: 1, lastWorn: '2026-12-15' });

  // Quitar el lunes: la camiseta pierde un uso pero su último uso sigue siendo el martes.
  await page.getByRole('button', { name: 'Cambiar el lunes 14 de diciembre' }).click();
  hoja = page.getByRole('dialog', { name: 'Lunes 14 de diciembre' });
  await hoja.getByRole('button', { name: 'Quitar' }).click();
  await expect(hoja).toBeHidden();
  await expect(fila(page, /lunes 14/)).toContainText('Sin apuntar');
  expect(await leerPrenda(page, 'g-cam')).toEqual({ wears: 3, lastWorn: '2026-12-15' });
  // El vaquero vuelve a su uso anterior del diario (1 de diciembre).
  expect(await leerPrenda(page, 'g-vaq')).toEqual({ wears: 2, lastWorn: '2026-12-01' });
});

test('un día futuro solo se puede planear', async ({ page }) => {
  await abrirDiario(page);
  await page.getByRole('button', { name: 'Apuntar el sábado 19 de diciembre' }).click();
  const hoja = page.getByRole('dialog', { name: 'Sábado 19 de diciembre' });
  await expect(hoja.getByText('Este día aún no ha llegado: se apunta como Planeado.')).toBeVisible();
  await expect(hoja.getByRole('radio', { name: 'Me lo puse' })).toHaveCount(0);
  await elegir(hoja.getByRole('radio', { name: /camiseta · blanco vaquero · denim/ }));
  await hoja.getByRole('button', { name: 'Guardar en el diario' }).click();
  await expect(fila(page, /sábado 19/)).toContainText('Planeado');
  expect(await leerPrenda(page, 'g-vaq')).toEqual({ wears: 3, lastWorn: '2026-12-14' });
});

test('navega entre semanas y vuelve a la actual', async ({ page }) => {
  await abrirDiario(page);
  await page.getByRole('button', { name: 'Semana anterior' }).click();
  await expect(page.getByRole('heading', { level: 2, name: '7–13 de diciembre' })).toBeVisible();
  await expect(page.locator('[aria-current="date"]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Volver a esta semana' }).click();
  await expect(page.getByRole('heading', { level: 2, name: '14–20 de diciembre' })).toBeVisible();
  await page.getByRole('button', { name: 'Semana siguiente' }).click();
  await expect(page.getByRole('heading', { level: 2, name: '21–27 de diciembre' })).toBeVisible();

  // «Apuntar hoy» abre hoy aunque estés en otra semana.
  await page.getByRole('button', { name: 'Apuntar hoy' }).click();
  await expect(page.getByRole('dialog', { name: 'Miércoles 16 de diciembre' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: '14–20 de diciembre' })).toBeVisible();
});

test('sin outfits guardados, la hoja explica qué hacer y lleva a Crear', async ({ page }) => {
  await abrirDiario(page, false);
  await page.getByRole('button', { name: 'Apuntar hoy' }).click();
  const hoja = page.getByRole('dialog', { name: 'Miércoles 16 de diciembre' });
  await expect(hoja.getByText('Aún no tienes outfits guardados. Crea uno en Crear y vuelve para apuntarlo.')).toBeVisible();
  await expectNoViolations(page);
  await hoja.getByRole('button', { name: 'Ir a Crear' }).click();
  await expect(page).toHaveTitle('Crear · Armario');
});

test('diario con datos: axe sin violaciones, objetivos de 48 dp y captura', async ({ page }) => {
  await abrirDiario(page);
  await page.evaluate(() => document.fonts.ready);
  await expectNoViolations(page);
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
  await page.screenshot({ path: 'artifacts/capturas/diario-con-datos.png', fullPage: true });
});

// Capturas con simulación de daltonismo (CDP): estados, «Hoy» y la vista activa deben leerse
// por icono, texto, borde y peso, sin depender del color.
for (const deficiencia of ['protanopia', 'deuteranopia', 'tritanopia', 'achromatopsia'] as const) {
  test(`diario con ${deficiencia}: captura`, async ({ page, context }) => {
    await abrirDiario(page);
    const cdp = await context.newCDPSession(page);
    await cdp.send('Emulation.setEmulatedVisionDeficiency', { type: deficiencia });
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: `artifacts/daltonismo/${deficiencia}-diario.png`, fullPage: true });

    await page.getByRole('button', { name: 'Cambiar el martes 15 de diciembre' }).click();
    const hoja = page.getByRole('dialog', { name: 'Martes 15 de diciembre' });
    await elegir(hoja.getByRole('radio', { name: /camiseta · blanco vaquero · denim/ }));
    await page.screenshot({ path: `artifacts/daltonismo/${deficiencia}-diario-hoja.png` });
  });
}
