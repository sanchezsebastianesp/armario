// «Impermeable» (H9): se marca desde la hoja de prenda y, con lluvia, Hoy prefiere ese abrigo.
import { expect, test } from '@playwright/test';
import { armarioDePrueba } from '../fixtures/armario';
import {
  bloquearRed,
  frente,
  leerTabla,
  sembrar,
  simularTiempo,
  sinViolaciones,
  textoPrendas,
  UBICACION_PRUEBA,
} from './hoy-helpers';

test.use({ serviceWorkers: 'block' });

const LLUVIA = { actual: 9, max: 10, min: 6, lluvia: 80, codigo: 61 };

type Fila = { id: string; tags: string[] };
const etiquetas = async (page: import('@playwright/test').Page, id: string) =>
  (await leerTabla<Fila>(page, 'garments')).find((g) => g.id === id)?.tags ?? [];

test('se marca una prenda como impermeable y con lluvia Hoy la prefiere; solo sale en abrigos', async ({ page }) => {
  await bloquearRed(page);
  await simularTiempo(page, LLUVIA);
  // Armario de prueba sin ninguna prenda impermeable.
  const sinLluvia = armarioDePrueba().map((p) => (p.id === 'abr-gabardina' ? { ...p, tags: [] } : p));
  await sembrar(page, sinLluvia, [{ key: 'location', value: UBICACION_PRUEBA }]);

  // Antes de marcarla, la gabardina no es la elegida con lluvia.
  await page.goto('./#/hoy');
  await expect(frente(page)).toBeVisible();
  expect((await textoPrendas(page)).some((t) => t.startsWith('gabardina ·'))).toBe(false);

  // En una camiseta no hay interruptor de lluvia: el motor solo mira el abrigo.
  await page.goto('./#/armario');
  await page.getByRole('button', { name: /^Opciones de camiseta/ }).first().click();
  await page.getByRole('button', { name: 'Editar' }).click();
  const hojaCamiseta = page.getByRole('dialog', { name: 'Editar prenda' });
  await expect(hojaCamiseta.getByRole('group', { name: 'Abrigo' })).toBeVisible();
  await expect(hojaCamiseta.getByRole('group', { name: 'Lluvia' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(hojaCamiseta).toBeHidden();

  // En la gabardina (abrigo o chaqueta) sí: se marca, se explica y se guarda.
  await page.getByRole('button', { name: 'Opciones de gabardina · beige' }).click();
  await page.getByRole('button', { name: 'Editar' }).click();
  const hoja = page.getByRole('dialog', { name: 'Editar prenda' });
  const lluvia = hoja.getByRole('group', { name: 'Lluvia' });
  await expect(lluvia).toBeVisible();
  await expect(lluvia.getByText('Con lluvia, Hoy prefiere las prendas marcadas así.')).toBeVisible();
  const interruptor = lluvia.getByRole('button', { name: 'Impermeable' });
  await expect(interruptor).toHaveAttribute('aria-pressed', 'false');
  await interruptor.click();
  await expect(interruptor).toHaveAttribute('aria-pressed', 'true'); // el estado se lee sin color
  await sinViolaciones(page);
  await page.screenshot({ path: 'artifacts/capturas/armario-impermeable.png' });
  await hoja.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect.poll(() => etiquetas(page, 'abr-gabardina')).toEqual(['impermeable']);

  // Con lluvia, Hoy la propone.
  await page.goto('./#/hoy');
  await page.reload();
  await expect(frente(page)).toBeVisible();
  const prendas = await textoPrendas(page);
  expect(prendas.some((t) => t.startsWith('gabardina ·')), prendas.join(' | ')).toBe(true);

  // Se puede quitar: la etiqueta desaparece y el resto de etiquetas no se toca.
  await page.goto('./#/armario');
  await page.getByRole('button', { name: 'Opciones de gabardina · beige' }).click();
  await page.getByRole('button', { name: 'Editar' }).click();
  await page.getByRole('dialog', { name: 'Editar prenda' }).getByRole('button', { name: 'Impermeable' }).click();
  await page.getByRole('dialog', { name: 'Editar prenda' }).getByRole('button', { name: 'Guardar cambios' }).click();
  await expect.poll(() => etiquetas(page, 'abr-gabardina')).toEqual([]);
});
