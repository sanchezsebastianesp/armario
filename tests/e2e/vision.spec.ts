import { test } from '@playwright/test';

// Capturas con simulación de daltonismo (CDP). La revisión es visual: en cada una debe poder
// distinguirse la pestaña activa, el botón principal, los chips seleccionados y los estados
// sin depender del color (forma, peso e icono lo llevan).
const DEFICIENCIAS = ['protanopia', 'deuteranopia', 'tritanopia', 'achromatopsia'] as const;
const RUTAS = ['hoy', 'armario', 'crear'] as const;

for (const deficiencia of DEFICIENCIAS) {
  test(`capturas con ${deficiencia}`, async ({ page, context }) => {
    const cdp = await context.newCDPSession(page);
    await cdp.send('Emulation.setEmulatedVisionDeficiency', { type: deficiencia });
    for (const ruta of RUTAS) {
      await page.goto(`./#/${ruta}`);
      await page.getByRole('heading', { level: 1 }).waitFor();
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: `artifacts/daltonismo/${deficiencia}-${ruta}.png` });
    }
  });
}
