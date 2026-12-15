import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];
const RECORTE_MAX_MS = 150_000; // carga del modelo (primera vez) + 20 s de inferencia

async function expectNoViolations(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  const resumen = violations.map((v) => ({ regla: v.id, nodos: v.nodes.map((n) => n.target.join(' ')) }));
  expect(resumen, JSON.stringify(resumen, null, 1)).toEqual([]);
}

/** Camiseta sintética sobre fondo gris claro: el recorte debe quitar el fondo. */
async function fotoDePrueba(page: Page, color: string): Promise<Buffer> {
  const dataUrl = await page.evaluate((c) => {
    const canvas = document.createElement('canvas');
    canvas.width = 480;
    canvas.height = 600;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('sin canvas');
    ctx.fillStyle = '#EDEDED';
    ctx.fillRect(0, 0, 480, 600);
    ctx.fillStyle = c;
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
  }, color);
  return Buffer.from(dataUrl.split(',')[1], 'base64');
}

/** Abre la hoja, sube una foto, espera a la confirmación y guarda con el nombre dado. */
async function anadirPrenda(page: Page, color: string, nombre: string) {
  await page.getByRole('button', { name: 'Añadir prenda', exact: true }).click();
  const hoja = page.getByRole('dialog', { name: 'Añadir prenda' });
  await hoja.locator('input[type="file"]').first().setInputFiles({
    name: `${nombre}.png`,
    mimeType: 'image/png',
    buffer: await fotoDePrueba(page, color),
  });
  const guardar = hoja.getByRole('button', { name: 'Guardar prenda' });
  await expect(guardar).toBeEnabled({ timeout: RECORTE_MAX_MS });
  await hoja.getByLabel('Qué es (opcional)').fill(nombre);
  return { hoja, guardar };
}

test('añade una prenda, la ve en el armario y sigue tras recargar', async ({ page }) => {
  test.setTimeout(RECORTE_MAX_MS + 60_000);
  await page.goto('./#/armario');
  await expect(page.getByRole('heading', { name: 'Tu armario está vacío' })).toBeVisible();

  const { hoja, guardar } = await anadirPrenda(page, '#B3262E', 'camiseta');
  await expectNoViolations(page); // hoja de confirmación
  await guardar.click();
  await expect(hoja).toBeHidden();

  // Color exacto: #B3262E es justo el "rojo" de la paleta. En las otras dos se exige el nombre
  // completo del color principal (sin aceptar "verde" o "azul" a secas); los secundarios del borde varían.
  const tarjeta = page.getByRole('list', { name: 'Prendas' }).getByText('camiseta · rojo', { exact: true });
  await expect(tarjeta).toBeVisible();
  await expectNoViolations(page); // armario con una prenda
  await page.screenshot({ path: 'artifacts/capturas/armario-con-prenda.png' });

  await page.reload();
  await expect(page.getByRole('list', { name: 'Prendas' }).getByText('camiseta · rojo', { exact: true })).toBeVisible();
});

test('sin conexión, el recorte sigue funcionando con los pesos ya guardados', async ({ page, context }) => {
  test.setTimeout(RECORTE_MAX_MS * 2 + 60_000);
  await page.goto('./');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload(); // ya controlado por el service worker

  // Primera prenda online: baja y guarda en caché los pesos del modelo.
  await page.goto('./#/armario');
  const primera = await anadirPrenda(page, '#2E4B3A', 'pantalon');
  await primera.guardar.click();
  await expect(primera.hoja).toBeHidden();
  await expect(page.getByRole('list', { name: 'Prendas' }).getByText(/^pantalon · verde botella(, [^·]+)?$/)).toBeVisible();

  await context.setOffline(true);
  const segunda = await anadirPrenda(page, '#4A6A8F', 'vaquero');
  await expect(segunda.hoja.getByText(/guardamos la foto tal cual/)).toHaveCount(0);
  await segunda.guardar.click();
  await expect(segunda.hoja).toBeHidden();
  await expect(page.getByRole('list', { name: 'Prendas' }).getByText(/^vaquero · denim(, [^·]+)?$/)).toBeVisible();
});
