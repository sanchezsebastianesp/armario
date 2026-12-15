import { expect, test } from '@playwright/test';

test('las pestañas navegan, marcan la activa y actualizan el título', async ({ page }) => {
  await page.goto('./');
  const nav = page.getByRole('navigation', { name: 'Principal' });
  await expect(nav.getByRole('link', { name: 'Hoy' })).toHaveAttribute('aria-current', 'page');

  for (const nombre of ['Armario', 'Crear', 'Diario', 'Hoy']) {
    await nav.getByRole('link', { name: nombre }).click();
    await expect(nav.getByRole('link', { name: nombre })).toHaveAttribute('aria-current', 'page');
    await expect(nav.locator('[aria-current="page"]')).toHaveCount(1);
    await expect(page).toHaveTitle(`${nombre} · Armario`);
  }
});

test('una ruta desconocida vuelve a Hoy', async ({ page }) => {
  await page.goto('./#/no-existe');
  await expect(page).toHaveTitle('Hoy · Armario');
});

test('"Saltar al contenido" es lo primero que enfoca el teclado y lleva a <main>', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  // En Edge sin ventana, la página a veces no tiene el foco del sistema y el primer Tab solo se lo da al documento.
  // Se le da el foco como lo tendría una persona que acaba de abrir la app, sin tocar nada de la app.
  await page.bringToFront();
  await expect.poll(() => page.evaluate(() => document.hasFocus())).toBe(true);
  await page.keyboard.press('Tab');
  const skip = page.getByRole('link', { name: 'Saltar al contenido' });
  await expect(skip).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('main')).toBeFocused();
});

test('el botón de Hoy lleva a Armario y el foco no se pierde', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Añadir primera prenda' }).click();
  await expect(page).toHaveTitle('Armario · Armario');
  await expect(page.locator('main')).toBeFocused();
});

test('la hoja se cierra con Esc y devuelve el foco al botón', async ({ page }) => {
  await page.goto('./#/armario');
  const boton = page.getByRole('button', { name: 'Añadir prenda' });
  await boton.click();
  const hoja = page.getByRole('dialog', { name: 'Añadir prenda' });
  await expect(hoja).toBeVisible();
  await expect(hoja.getByRole('button', { name: 'Cerrar' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(hoja).toBeHidden();
  await expect(boton).toBeFocused();
});

test('crear: un hueco abre su hoja y "Ir al armario" navega', async ({ page }) => {
  await page.goto('./#/crear');
  await page.getByRole('button', { name: 'Abrigo' }).click();
  const hoja = page.getByRole('dialog', { name: 'Abrigo' });
  await expect(hoja.getByText('Aún no tienes prendas de esta categoría.')).toBeVisible();
  await hoja.getByRole('button', { name: 'Ir al armario' }).click();
  await expect(page).toHaveTitle('Armario · Armario');
});

test('ajustes se abre desde la cabecera y vuelve a Hoy', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('link', { name: 'Ajustes' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Ajustes' })).toBeVisible();
  await page.getByRole('link', { name: 'Volver a Hoy' }).click();
  await expect(page).toHaveTitle('Hoy · Armario');
});

test('la galería de componentes no existe en producción', async ({ page }) => {
  await page.goto('./#/componentes');
  await expect(page).toHaveTitle('Hoy · Armario');
});

test('los objetivos táctiles miden al menos 48 dp', async ({ page }) => {
  for (const ruta of ['hoy', 'armario', 'crear', 'diario']) {
    await page.goto(`./#/${ruta}`);
    const cajas = await page.locator('a[href], button').evaluateAll((els) =>
      els
        .filter((el) => el.checkVisibility())
        .map((el) => {
          const r = el.getBoundingClientRect();
          return { nombre: (el.textContent ?? '').trim() || el.getAttribute('aria-label') || '?', w: r.width, h: r.height };
        }),
    );
    expect(cajas.length).toBeGreaterThan(0);
    for (const c of cajas) {
      expect(c.w, `${ruta}: ancho de "${c.nombre}"`).toBeGreaterThanOrEqual(48);
      expect(c.h, `${ruta}: alto de "${c.nombre}"`).toBeGreaterThanOrEqual(48);
    }
  }
});

test('la app es instalable (sin errores de instalación)', async ({ page, context }) => {
  await page.goto('./');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  const cdp = await context.newCDPSession(page);
  const { installabilityErrors } = (await cdp.send('Page.getInstallabilityErrors')) as {
    installabilityErrors: Array<{ errorId: string }>;
  };
  // Playwright abre contextos efímeros, que Chromium cuenta como incógnito: ese aviso es del entorno.
  const reales = installabilityErrors.map((e) => e.errorId).filter((id) => id !== 'in-incognito');
  expect(reales).toEqual([]);
});

test('funciona sin conexión una vez instalado el service worker', async ({ page, context }) => {
  await page.goto('./');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload(); // ya controlado por el service worker
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.getByRole('link', { name: 'Armario' }).click();
  await expect(page.getByRole('heading', { name: 'Tu armario está vacío' })).toBeVisible();
});
