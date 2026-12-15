import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];
const ROUTES = ['hoy', 'armario', 'crear', 'diario', 'ajustes'] as const;

async function expectNoViolations(page: Page) {
  // Las listas entran en cascada desde opacidad 0: el contraste se mide con todo ya quieto.
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));
  const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  const resumen = violations.map((v) => ({ regla: v.id, nodos: v.nodes.map((n) => n.target.join(' ')) }));
  expect(resumen, JSON.stringify(resumen, null, 1)).toEqual([]);
}

for (const id of ROUTES) {
  test(`${id}: axe sin violaciones y captura`, async ({ page }) => {
    await page.goto(`./#/${id}`);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await expectNoViolations(page);
    await page.screenshot({ path: `artifacts/capturas/${id}.png` });
  });
}

test('armario con la hoja abierta: axe sin violaciones y captura', async ({ page }) => {
  await page.goto('./#/armario');
  await page.getByRole('button', { name: 'Añadir prenda' }).click();
  await expect(page.getByRole('dialog', { name: 'Añadir prenda' })).toBeVisible();
  await expectNoViolations(page);
  await page.screenshot({ path: 'artifacts/capturas/armario-hoja.png' });
});

test('crear con la hoja de un hueco abierta: axe sin violaciones', async ({ page }) => {
  await page.goto('./#/crear');
  await page.getByRole('button', { name: 'Calzado' }).click();
  await expect(page.getByRole('dialog', { name: 'Calzado' })).toBeVisible();
  await expectNoViolations(page);
});
