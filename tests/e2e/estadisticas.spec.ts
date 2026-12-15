import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { AHORA, ARMARIO, armarioGrande, sembrar, type Semilla } from './semilla';

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];
const SUGERENCIA = /^(Un|Una|Unos|Unas) .+: \d+ outfits? nuevos?$/;

async function expectNoViolations(page: Page) {
  // La cascada de entrada empieza con opacidad 0: el contraste se mide con todo ya quieto.
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));
  const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  const resumen = violations.map((v) => ({ regla: v.id, nodos: v.nodes.map((n) => n.target.join(' ')) }));
  expect(resumen, JSON.stringify(resumen, null, 1)).toEqual([]);
}

async function abrir(page: Page, semilla: Semilla | null = ARMARIO) {
  await page.clock.setFixedTime(AHORA);
  await page.goto('./#/estadisticas');
  await expect(page.getByRole('heading', { level: 1, name: 'Estadísticas' })).toBeVisible();
  if (semilla) {
    await expect(page.getByRole('heading', { name: 'Aún no hay nada que contar' })).toBeVisible();
    await sembrar(page, semilla);
    await expect(page.getByRole('heading', { level: 2, name: 'Lo más usado' })).toBeVisible();
  }
}

const textos = (page: Page, lista: string) => page.getByRole('list', { name: lista }).getByRole('listitem');

test('se llega desde el Diario y la pestaña Diario sigue marcada', async ({ page }) => {
  await page.goto('./#/diario');
  const vistas = page.getByRole('navigation', { name: 'Vistas del diario' });
  await expect(vistas.getByRole('link', { name: 'Semana' })).toHaveAttribute('aria-current', 'page');
  await vistas.getByRole('link', { name: 'Estadísticas' }).click();
  await expect(page).toHaveTitle('Estadísticas · Armario');
  await expect(vistas.getByRole('link', { name: 'Estadísticas' })).toHaveAttribute('aria-current', 'page');
  const nav = page.getByRole('navigation', { name: 'Principal' });
  await expect(nav.getByRole('link', { name: 'Diario' })).toHaveAttribute('aria-current', 'page');
  await expect(nav.locator('[aria-current="page"]')).toHaveCount(1);
});

test('sin prendas: estado vacío con salida al armario', async ({ page }) => {
  await abrir(page, null);
  await expect(page.getByRole('heading', { name: 'Aún no hay nada que contar' })).toBeVisible();
  await expectNoViolations(page);
  await page.getByRole('button', { name: 'Ir al armario' }).click();
  await expect(page).toHaveTitle('Armario · Armario');
});

test('lo más usado en 30 días y en total, con barras y números', async ({ page }) => {
  await abrir(page);
  const periodo = page.getByRole('group', { name: 'Periodo' });
  await expect(periodo.getByRole('button', { name: 'Últimos 30 días' })).toHaveAttribute('aria-pressed', 'true');
  await expect(textos(page, 'Más usadas en los últimos 30 días')).toHaveText([
    'camiseta · blanco: 2 usos',
    'vaquero · denim: 2 usos',
    'zapatilla · blanco: 2 usos',
  ]);

  await periodo.getByRole('button', { name: 'En total' }).click();
  await expect(periodo.getByRole('button', { name: 'En total' })).toHaveAttribute('aria-pressed', 'true');
  await expect(textos(page, 'Más usadas en total')).toHaveText([
    'jersey · gris: 5 usos',
    'camiseta · blanco: 3 usos',
    'vaquero · denim: 3 usos',
    'zapatilla · blanco: 3 usos',
  ]);
  // La barra mayor ocupa todo el ancho y las demás, su proporción.
  const anchos = await textos(page, 'Más usadas en total').evaluateAll((lis) =>
    lis.map((li) => {
      const pistas = li.querySelectorAll('[aria-hidden="true"]');
      const relleno = pistas[pistas.length - 1].firstElementChild as HTMLElement;
      return Math.round((relleno.getBoundingClientRect().width / relleno.parentElement!.getBoundingClientRect().width) * 100);
    }),
  );
  expect(anchos).toEqual([100, 60, 60, 60]);
  const numero = page.getByText('5 usos', { exact: true });
  await expect(numero).toHaveCSS('font-variant-numeric', 'tabular-nums');
});

test('nunca usadas, uso por categoría y favoritos más repetidos', async ({ page }) => {
  await abrir(page);
  const nunca = textos(page, 'Prendas nunca usadas');
  await expect(nunca).toHaveCount(3);
  for (const t of ['abrigo · camel', 'botín · marrón', 'pantalón · negro']) await expect(nunca.filter({ hasText: t })).toHaveCount(1);
  await expect(page.getByText('3 de 7 prendas sin estrenar.')).toBeVisible();

  await expect(textos(page, 'Usos por categoría')).toHaveText([
    'Parte de arriba: 8 usos · 2 prendas',
    'Parte de abajo: 3 usos · 2 prendas · 1 sin usar',
    'Calzado: 3 usos · 2 prendas · 1 sin usar',
    'Abrigo o chaqueta: 0 usos · 1 prenda · 1 sin usar',
  ]);

  await expect(textos(page, 'Outfits favoritos por usos')).toHaveText([
    'camiseta · blanco + vaquero · denim + zapatilla · blanco: 3 usos',
  ]);
});

test('qué me falta: top 3 con su cifra, sin enlaces a tiendas', async ({ page }) => {
  await abrir(page);
  const seccion = page.getByRole('region', { name: 'Qué me falta' });
  const lista = seccion.getByRole('list', { name: 'Básicos sugeridos' });
  await expect(lista).toBeVisible({ timeout: 30_000 });
  const items = await lista.getByRole('listitem').allTextContents();
  expect(items.length).toBeGreaterThan(0);
  expect(items.length).toBeLessThanOrEqual(3);
  for (const t of items) expect(t).toMatch(SUGERENCIA);
  const cifras = items.map((t) => Number(/: (\d+)/.exec(t)![1]));
  expect([...cifras].sort((a, b) => b - a)).toEqual(cifras);
  await expect(seccion.getByRole('link')).toHaveCount(0);
  await expect(seccion).toHaveAttribute('aria-busy', 'false');
});

test('estadísticas con datos: axe sin violaciones, objetivos de 48 dp y captura', async ({ page }) => {
  await abrir(page);
  await expect(page.getByRole('list', { name: 'Básicos sugeridos' })).toBeVisible({ timeout: 30_000 });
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
  await page.screenshot({ path: 'artifacts/capturas/estadisticas.png', fullPage: true });
});

test('«Qué me falta» se calcula en un worker sin bloquear la pantalla y se recuerda', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { __largas: number[] };
    w.__largas = [];
    new PerformanceObserver((lista) => {
      for (const e of lista.getEntries()) w.__largas.push(e.duration);
    }).observe({ type: 'longtask', buffered: true });
  });
  await abrir(page, armarioGrande());
  const seccion = page.getByRole('region', { name: 'Qué me falta' });
  await page.evaluate(() => ((window as unknown as { __largas: number[] }).__largas = []));

  // Mientras calcula, la pantalla responde.
  await page.getByRole('button', { name: 'En total' }).click();
  await expect(page.getByRole('button', { name: 'En total' })).toHaveAttribute('aria-pressed', 'true');
  await expect(seccion.getByRole('list', { name: 'Básicos sugeridos' })).toBeVisible({ timeout: 60_000 });

  const largas = await page.evaluate(() => (window as unknown as { __largas: number[] }).__largas);
  expect(Math.max(0, ...largas), `tareas largas: ${largas.join(', ')} ms`).toBeLessThan(400);
  expect(page.workers().some((w) => /falta\.worker/.test(w.url()))).toBe(true);

  // Volver a la pantalla no recalcula: el resultado sale al momento.
  await page.getByRole('link', { name: 'Semana' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Diario' })).toBeVisible();
  await page.getByRole('link', { name: 'Estadísticas' }).click();
  await expect(seccion.getByRole('list', { name: 'Básicos sugeridos' })).toBeVisible({ timeout: 1000 });
  await expect(seccion.getByText('Calculando combinaciones…')).toHaveCount(0);
});

for (const deficiencia of ['protanopia', 'deuteranopia', 'tritanopia', 'achromatopsia'] as const) {
  test(`estadísticas con ${deficiencia}: captura`, async ({ page, context }) => {
    await abrir(page);
    await expect(page.getByRole('list', { name: 'Básicos sugeridos' })).toBeVisible({ timeout: 30_000 });
    const cdp = await context.newCDPSession(page);
    await cdp.send('Emulation.setEmulatedVisionDeficiency', { type: deficiencia });
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: `artifacts/daltonismo/${deficiencia}-estadisticas.png`, fullPage: true });
  });
}
