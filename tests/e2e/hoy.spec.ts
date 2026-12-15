import { expect, test } from '@playwright/test';
import { armarioDePrueba } from '../fixtures/armario';
import {
  anuncioActual,
  arrastrar,
  bloquearRed,
  decidirYEsperar,
  fechaDeHoy,
  frente,
  leerTabla,
  prepararHoy,
  sembrar,
  simularCiudades,
  simularTiempo,
  sinViolaciones,
  textoPrendas,
  UBICACION_PRUEBA,
} from './hoy-helpers';

// Sin service worker (el tiempo se simula con page.route) y sin red real.
test.use({ serviceWorkers: 'block' });

const FRIO = { actual: 3, max: 5, min: 0, lluvia: 10 };
const TEMPLADO = { actual: 21, max: 22, min: 14, lluvia: 5 };

type Swipe = { liked: boolean; peso?: number; features: string[]; outfitKey: string };
type Modelo = { key: string; n: number; w: Record<string, number> };

test.describe('Hoy: estados sin propuestas', () => {
  test('con menos de 5 prendas explica cuántas faltan y lleva al armario', async ({ page }) => {
    await bloquearRed(page);
    await sembrar(page, armarioDePrueba().slice(0, 3));
    await page.goto('./#/hoy');
    await expect(page.getByRole('heading', { name: 'Fotografía 5 prendas para empezar' })).toBeVisible();
    await expect(page.getByText('Llevas 3. Con 2 más ya te propongo outfits que combinan.')).toBeVisible();
    await expect(page.getByRole('progressbar', { name: 'Prendas añadidas' })).toHaveAttribute('aria-valuenow', '3');
    await sinViolaciones(page);
    await page.screenshot({ path: 'artifacts/capturas/hoy-pocas-prendas.png' });
  });

  test('con 5 prendas que no combinan, dice por qué y qué hacer', async ({ page }) => {
    await bloquearRed(page);
    const soloArriba = armarioDePrueba().filter((p) => p.slot === 'top').slice(0, 5);
    await sembrar(page, soloArriba);
    await page.goto('./#/hoy');
    await expect(page.getByRole('heading', { name: 'No encuentro propuestas' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Añadir prenda' })).toBeVisible();
    await sinViolaciones(page);
  });
});

test.describe('Hoy: tiempo y ubicación', () => {
  test('sin ubicación, Hoy funciona sin tiempo, lo dice en texto y deja elegir ciudad', async ({ page }) => {
    const abierto: string[] = [];
    page.on('request', (r) => r.url().includes('open-meteo') && abierto.push(r.url()));
    await prepararHoy(page);
    await expect(page.getByText('Sin tiempo: no has elegido ciudad')).toBeVisible();
    await expect(frente(page)).toBeVisible();
    expect(abierto).toEqual([]);
    await page.waitForTimeout(700);
    await sinViolaciones(page);
    await page.screenshot({ path: 'artifacts/capturas/hoy-sin-ubicacion.png' });
    await page.getByRole('button', { name: 'Elegir ciudad' }).click();
    await expect(page).toHaveTitle('Ajustes · Armario');
    await expect(page.getByRole('heading', { name: 'Ubicación para el tiempo' })).toBeVisible();
  });

  test('Ajustes: se busca una ciudad (solo se envía el nombre), se guarda en el móvil y Hoy muestra el tiempo', async ({ page }) => {
    await bloquearRed(page);
    const ciudades = await simularCiudades(page);
    const tiempos = await simularTiempo(page, TEMPLADO);
    await sembrar(page);
    await page.goto('./#/ajustes');
    await expect(page.getByText('Todavía no has elegido ciudad')).toBeVisible();

    await page.getByLabel('Busca tu ciudad').fill('Ciudad de Pru');
    await page.getByRole('button', { name: 'Buscar', exact: true }).click();
    const opcion = page.getByRole('list', { name: 'Ciudades encontradas' }).getByRole('button', { name: /Ciudad de Prueba/ });
    await expect(opcion).toBeVisible();
    await sinViolaciones(page);
    await page.screenshot({ path: 'artifacts/capturas/ajustes-ubicacion.png' });

    // Solo viaja el nombre escrito.
    const q = new URL(ciudades[0]).searchParams;
    expect(q.get('name')).toBe('Ciudad de Pru');
    expect([...q.keys()].sort()).toEqual(['count', 'format', 'language', 'name']);

    await opcion.click();
    await expect(page.getByText('Ciudad elegida: Ciudad de Prueba')).toBeVisible();
    const ajustes = await leerTabla<{ key: string; value: unknown }>(page, 'settings');
    expect(ajustes.find((a) => a.key === 'location')?.value).toEqual(UBICACION_PRUEBA);

    await page.goto('./#/hoy');
    await expect(page.getByText('21 °C, nubes y claros').or(page.getByText('21 °C, cubierto'))).toBeVisible();
    await expect(frente(page)).toBeVisible();
    expect(tiempos).toHaveLength(1);
    const p = new URL(tiempos[0]).searchParams;
    expect(p.get('latitude')).toBe('12.5');
    expect(p.get('timezone')).toBe('UTC');
    await sinViolaciones(page);
  });

  test('una búsqueda sin conexión o sin resultados explica qué pasa', async ({ page }) => {
    await bloquearRed(page);
    await sembrar(page);
    await page.goto('./#/ajustes');
    await page.getByLabel('Busca tu ciudad').fill('Ciudad');
    await page.getByRole('button', { name: 'Buscar', exact: true }).click();
    await expect(page.getByText(/Comprueba la conexión/)).toBeVisible();
    await page.getByLabel('Busca tu ciudad').fill('a');
    await page.getByRole('button', { name: 'Buscar', exact: true }).click();
    await expect(page.getByText('Escribe al menos dos letras del nombre de la ciudad.')).toBeVisible();
  });

  test('con frío (tiempo simulado) todas las propuestas llevan abrigo y el tiempo se cachea 3 h', async ({ page }) => {
    const peticiones = await prepararHoy(page, FRIO);
    await expect(page.getByText('3 °C, cubierto')).toBeVisible();
    await expect(frente(page)).toBeVisible();
    for (let i = 0; i < 4; i++) {
      const prendas = await textoPrendas(page);
      expect(prendas.some((t) => /^(abrigo|gabardina|cazadora) ·/.test(t)), prendas.join(' | ')).toBe(true);
      await decidirYEsperar(page, () => page.getByRole('button', { name: 'No', exact: true }).click());
    }
    // La caché de 3 h evita volver a pedirlo al recargar.
    await page.reload();
    await expect(frente(page)).toBeVisible();
    expect(peticiones).toHaveLength(1);

  });

  test('con 22 °C ninguna propuesta lleva el abrigo gordo', async ({ page }) => {
    await prepararHoy(page, TEMPLADO);
    await expect(page.getByText('21 °C, cubierto')).toBeVisible();
    await expect(frente(page)).toBeVisible();
    for (let i = 0; i < 4; i++) {
      const prendas = await textoPrendas(page);
      expect(prendas.some((t) => /^(abrigo|gabardina) ·/.test(t)), prendas.join(' | ')).toBe(false);
      await decidirYEsperar(page, () => page.getByRole('button', { name: 'No', exact: true }).click());
    }
  });

  test('con lluvia de 50 % o más prefiere el abrigo impermeable y lo dice', async ({ page }) => {
    await prepararHoy(page, { actual: 9, max: 10, min: 6, lluvia: 80, codigo: 61 });
    await expect(page.getByText('9 °C, lluvia probable')).toBeVisible();
    await expect(frente(page)).toBeVisible();
    const prendas = await textoPrendas(page);
    expect(prendas.some((t) => t.startsWith('gabardina ·')), prendas.join(' | ')).toBe(true);
  });

  test('sin conexión usa el último tiempo y avisa de su edad en texto', async ({ page }) => {
    await bloquearRed(page);
    const hoy = await fechaDeHoy(page);
    const hace5h = new Date(Date.now() - 5 * 3_600_000).toISOString();
    const dia = { fecha: hoy, tMax: 14, tMin: 6, apMax: 14, apMin: 6, lluvia: 10, codigo: 3 };
    const cache = {
      obtenidoEn: hace5h,
      latitude: UBICACION_PRUEBA.latitude,
      longitude: UBICACION_PRUEBA.longitude,
      data: { actual: { temperatura: 13, aparente: 12, codigo: 3 }, dias: [dia] },
    };
    await sembrar(page, armarioDePrueba(), [
      { key: 'location', value: UBICACION_PRUEBA },
      { key: 'weatherCache', value: cache },
    ]);
    await page.goto('./#/hoy');
    await expect(page.getByText(/Entre 6 y 14 °C, cubierto/)).toBeVisible();
    await expect(page.getByText(/Tiempo de hace 5 h, sin conexión/)).toBeVisible();
    await expect(frente(page)).toBeVisible();
    await sinViolaciones(page);
  });

  test('si falla Open-Meteo y no hay caché, Hoy sigue y lo explica', async ({ page }) => {
    await bloquearRed(page);
    await sembrar(page, armarioDePrueba(), [{ key: 'location', value: UBICACION_PRUEBA }]);
    await page.goto('./#/hoy');
    await expect(page.getByText(/No he podido consultar el tiempo/)).toBeVisible();
    await expect(frente(page)).toBeVisible();
  });
});

test.describe('Hoy: pila, swipe y aprendizaje', () => {
  test('10 swipes (botones, teclado y arrastre) actualizan los pesos y se guardan', async ({ page }) => {
    await prepararHoy(page);
    await expect(frente(page)).toBeVisible();
    const decisiones: ('si' | 'no')[] = ['si', 'no', 'si', 'si', 'no', 'si', 'no', 'no', 'si', 'si'];
    for (const [i, d] of decisiones.entries()) {
      await decidirYEsperar(page, async () => {
        if (i % 3 === 0) await page.getByRole('button', { name: d === 'si' ? 'Me gusta' : 'No', exact: true }).click();
        else if (i % 3 === 1) {
          await frente(page).focus();
          await page.keyboard.press(d === 'si' ? 'ArrowRight' : 'ArrowLeft');
        } else await arrastrar(page, d === 'si' ? 220 : -220);
      });
      expect(await anuncioActual(page)).toMatch(d === 'si' ? /^Me gusta:/ : /^No me gusta:/);
    }
    await expect.poll(async () => (await leerTabla<Swipe>(page, 'swipes')).length).toBe(10);
    const swipes = await leerTabla<Swipe>(page, 'swipes');
    expect(swipes.map((s) => (s.liked ? 'si' : 'no'))).toEqual(decisiones);
    expect(swipes.every((s) => s.peso === 1 && s.features.length > 3)).toBe(true);
    expect(new Set(swipes.map((s) => s.outfitKey)).size).toBe(10);

    const [modelo] = await leerTabla<Modelo>(page, 'model');
    expect(modelo.n).toBe(10);
    const pesos = Object.values(modelo.w);
    expect(pesos.some((v) => v > 0)).toBe(true);
    expect(pesos.some((v) => v < 0)).toBe(true);

    // Los pesos se conservan al recargar: el siguiente swipe parte de n = 10.
    await page.reload();
    await expect(frente(page)).toBeVisible();
    await decidirYEsperar(page, () => page.getByRole('button', { name: 'Me gusta', exact: true }).click());
    await expect.poll(async () => (await leerTabla<Modelo>(page, 'model'))[0].n).toBe(11);
  });

  test('"Me lo pongo hoy" crea un Wear, cuenta como like con peso 1,5 y no repite esas prendas', async ({ page }) => {
    await prepararHoy(page);
    await expect(frente(page)).toBeVisible();
    const hoy = await fechaDeHoy(page);
    await decidirYEsperar(page, () => page.getByRole('button', { name: 'Me lo pongo hoy' }).click());
    expect(await anuncioActual(page)).toMatch(/^Te lo pones hoy:/);
    await expect(page.getByText('Anotado: hoy te pones este outfit.')).toBeVisible();

    await expect.poll(async () => (await leerTabla(page, 'wears')).length).toBe(1);
    const [wear] = await leerTabla<{ date: string; status: string; outfitId: string; garmentIds: string[] }>(page, 'wears');
    expect(wear).toMatchObject({ date: hoy, status: 'puesto' });
    expect(wear.garmentIds.length).toBeGreaterThanOrEqual(3);
    const outfits = await leerTabla<{ id: string; source: string; items: Record<string, string> }>(page, 'outfits');
    expect(outfits.find((o) => o.id === wear.outfitId)?.source).toBe('motor');

    const [swipe] = await leerTabla<Swipe>(page, 'swipes');
    expect(swipe).toMatchObject({ liked: true, peso: 1.5 });
    expect((await leerTabla<Modelo>(page, 'model'))[0].n).toBe(1);

    // Cada prenda suma un uso y queda marcada como puesta hoy.
    const garments = await leerTabla<{ id: string; wears: number; lastWorn?: string }>(page, 'garments');
    for (const id of wear.garmentIds) expect(garments.find((g) => g.id === id)).toMatchObject({ wears: 1, lastWorn: hoy });

    // "No repite en 3 días": ninguna propuesta siguiente lleva las prendas principales (arriba, abajo, vestido) que acaba de ponerse.
    const puestas = armarioDePrueba()
      .filter((p) => wear.garmentIds.includes(p.id) && ['top', 'bottom', 'onepiece'].includes(p.slot))
      .map((p) => `${p.sub} · ${p.colors[0].name}`);
    expect(puestas.length).toBeGreaterThanOrEqual(2);
    for (let i = 0; i < 4; i++) {
      for (const t of await textoPrendas(page)) expect(puestas).not.toContain(t);
      await decidirYEsperar(page, () => page.getByRole('button', { name: 'No', exact: true }).click());
    }
  });

  test('"Me lo pongo hoy" y el Diario comparten las cuentas: el mismo outfit no se cuenta dos veces y quitarlo lo deja a cero', async ({ page }) => {
    await prepararHoy(page);
    await expect(frente(page)).toBeVisible();
    const hoy = await fechaDeHoy(page);
    await decidirYEsperar(page, () => page.getByRole('button', { name: 'Me lo pongo hoy' }).click());
    await expect.poll(async () => (await leerTabla(page, 'wears')).length).toBe(1);
    const [wear] = await leerTabla<{ garmentIds: string[]; outfitId: string }>(page, 'wears');
    type Uso = { id: string; wears: number; lastWorn?: string };
    const usos = async () => (await leerTabla<Uso>(page, 'garments')).filter((g) => wear.garmentIds.includes(g.id));
    for (const g of await usos()) expect(g).toMatchObject({ wears: 1, lastWorn: hoy });

    // En el Diario, apuntar ese mismo outfit el mismo día como «Me lo puse» no suma otro uso.
    await page.goto('./#/diario');
    await page.getByRole('button', { name: /^Cambiar el / }).click();
    const hoja = page.getByRole('dialog');
    await hoja.getByRole('radio', { name: / · / }).first().locator('xpath=ancestor::label[1]').click();
    await hoja.getByRole('button', { name: 'Guardar en el diario' }).click();
    await expect(page.getByText('Ya estaba apuntado como Me lo puse.')).toBeVisible();
    expect(await leerTabla(page, 'wears')).toHaveLength(1);
    for (const g of await usos()) expect(g).toMatchObject({ wears: 1, lastWorn: hoy });

    // Quitarlo devuelve el uso exacto que sumó Hoy: ni queda uno de más ni se pasa a negativo.
    await page.getByRole('button', { name: /^Cambiar el / }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Quitar' }).click();
    await expect.poll(async () => (await leerTabla(page, 'wears')).length).toBe(0);
    for (const g of await usos()) {
      expect(g.wears).toBe(0);
      expect(g.lastWorn).toBeUndefined();
    }
  });

  test('arrastre corto: la carta vuelve; arrastre largo: se descarta. Con movimiento reducido no gira', async ({ page }) => {
    await prepararHoy(page);
    const carta = frente(page);
    await expect(carta).toBeVisible();
    await page.waitForTimeout(600);
    const antes = await textoPrendas(page);

    await arrastrar(page, 60); // < 30 % del ancho
    await page.waitForTimeout(400);
    expect(await textoPrendas(page)).toEqual(antes);
    expect(await carta.evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).m41)).toBeCloseTo(0, 0);

    // Mientras se arrastra, gira x/20 grados (máximo 12).
    const caja = (await carta.boundingBox())!;
    await page.mouse.move(caja.x + caja.width / 2, caja.y + 80);
    await page.mouse.down();
    await page.mouse.move(caja.x + caja.width / 2 + 100, caja.y + 80, { steps: 8 });
    const angulo = await carta.evaluate((el) => {
      const m = new DOMMatrix(getComputedStyle(el).transform);
      return (Math.atan2(m.b, m.a) * 180) / Math.PI;
    });
    expect(angulo).toBeGreaterThan(3);
    expect(angulo).toBeLessThanOrEqual(12);
    await page.mouse.up();
    await page.waitForTimeout(400);

    await decidirYEsperar(page, () => arrastrar(page, 200));
    expect(await anuncioActual(page)).toMatch(/^Me gusta:/);
  });

  test('con movimiento reducido la carta no gira al arrastrar', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await prepararHoy(page);
    const carta = frente(page);
    await expect(carta).toBeVisible();
    await page.waitForTimeout(400);
    const caja = (await carta.boundingBox())!;
    await page.mouse.move(caja.x + caja.width / 2, caja.y + 80);
    await page.mouse.down();
    await page.mouse.move(caja.x + caja.width / 2 + 100, caja.y + 80, { steps: 8 });
    const angulo = await carta.evaluate((el) => {
      const m = new DOMMatrix(getComputedStyle(el).transform);
      return Math.abs((Math.atan2(m.b, m.a) * 180) / Math.PI);
    });
    expect(angulo).toBeLessThan(0.01);
    await page.mouse.up();
  });

  test('mantener pulsada una flecha decide una sola carta (no vale repetir sin ver)', async ({ page }) => {
    await prepararHoy(page);
    await frente(page).focus();
    await page.keyboard.down('ArrowRight');
    for (let i = 0; i < 4; i++) await page.keyboard.down('ArrowRight'); // repeticiones automáticas (repeat = true)
    await page.keyboard.up('ArrowRight');
    await page.waitForTimeout(800);
    await expect.poll(async () => (await leerTabla(page, 'swipes')).length).toBe(1);
  });

  test('si IndexedDB no deja guardar, avisa, no cuenta el swipe y la carta vuelve', async ({ page }) => {
    await prepararHoy(page);
    await expect(frente(page)).toBeVisible();
    await page.waitForTimeout(500);
    const antes = await textoPrendas(page);
    await page.evaluate(() => {
      const original = IDBObjectStore.prototype.add;
      IDBObjectStore.prototype.add = function (...args: Parameters<typeof original>) {
        if (this.name === 'swipes') throw new DOMException('Sin espacio', 'QuotaExceededError');
        return original.apply(this, args);
      };
    });
    await page.getByRole('button', { name: 'Me gusta', exact: true }).click();
    await expect(page.getByText(/No he podido guardar tu respuesta/)).toBeVisible();
    await expect.poll(() => textoPrendas(page)).toEqual(antes);
    expect(await leerTabla(page, 'swipes')).toHaveLength(0);
    expect(await leerTabla(page, 'model')).toHaveLength(0);
  });

  test('los tres botones miden 56 dp o más, hay motivo de 10 palabras o menos y la pila tiene 3 cartas', async ({ page }) => {
    await prepararHoy(page, FRIO);
    await expect(frente(page)).toBeVisible();
    for (const nombre of ['No', 'Me lo pongo hoy', 'Me gusta']) {
      const caja = (await page.getByRole('button', { name: nombre, exact: true }).boundingBox())!;
      expect(caja.height, nombre).toBeGreaterThanOrEqual(56);
      expect(caja.width, nombre).toBeGreaterThanOrEqual(56);
    }
    const motivo = (await frente(page).locator('p').first().textContent())!;
    expect(motivo.trim().split(/\s+/).length).toBeLessThanOrEqual(10);
    // Dos cartas detrás: ocultas para lectores de pantalla y a escala 0,96 y 0,92.
    const huecos = page.locator('main [aria-hidden="true"][inert]');
    await expect(huecos).toHaveCount(2);
    const escalas = await huecos.evaluateAll((els) => els.map((el) => new DOMMatrix(getComputedStyle(el).transform).a));
    expect(escalas[0]).toBeCloseTo(0.92, 1);
    expect(escalas[1]).toBeCloseTo(0.96, 1);
  });
});

test.describe('Hoy: ancla y texto libre', () => {
  test('"Con esta prenda…" propone outfits que la llevan y se puede quitar', async ({ page }) => {
    await prepararHoy(page);
    await expect(frente(page)).toBeVisible();
    await page.getByRole('button', { name: 'Con esta prenda…' }).click();
    const hoja = page.getByRole('dialog', { name: 'Con esta prenda…' });
    await expect(hoja).toBeVisible();
    await sinViolaciones(page);
    await page.screenshot({ path: 'artifacts/capturas/hoy-ancla.png' });

    await hoja.getByRole('button', { name: /^blusa · rojo/ }).click();
    await expect(hoja).toBeHidden();
    await expect(page.getByText('Con blusa · rojo')).toBeVisible();
    for (let i = 0; i < 3; i++) {
      await expect(frente(page)).toBeVisible();
      expect(await textoPrendas(page)).toContain('blusa · rojo');
      await decidirYEsperar(page, () => page.getByRole('button', { name: 'Me gusta', exact: true }).click());
    }
    // La fuente del outfit queda como "ancla" al ponérselo.
    await page.getByRole('button', { name: 'Me lo pongo hoy' }).click();
    await expect.poll(async () => (await leerTabla(page, 'outfits')).length).toBe(1);
    expect((await leerTabla<{ source: string }>(page, 'outfits'))[0].source).toBe('ancla');

    await page.getByRole('button', { name: 'Quitar' }).click();
    await expect(page.getByText('Con blusa · rojo')).toBeHidden();
    await expect(frente(page)).toBeVisible();
  });

  test('"Describe lo que quieres" entiende el texto y filtra las propuestas', async ({ page }) => {
    await prepararHoy(page);
    await expect(frente(page)).toBeVisible();
    await page.getByRole('button', { name: 'Describe lo que quieres' }).click();
    const hoja = page.getByRole('dialog', { name: 'Describe lo que quieres' });
    await expect(hoja).toBeVisible();
    await expect(hoja.getByRole('button', { name: 'Buscar outfits' })).toBeDisabled();
    await sinViolaciones(page);
    await page.screenshot({ path: 'artifacts/capturas/hoy-texto.png' });

    // Algo que no entiende: lo explica sin cerrar la hoja.
    await hoja.getByLabel('Cuéntame qué te apetece ponerte').fill('zzz qwerty');
    await hoja.getByRole('button', { name: 'Buscar outfits' }).click();
    await expect(hoja).toBeVisible();
    await expect(hoja.getByRole('status').filter({ hasText: /\S/ })).toBeVisible();

    await hoja.getByLabel('Cuéntame qué te apetece ponerte').fill('falda camel');
    await hoja.getByRole('button', { name: 'Buscar outfits' }).click();
    await expect(hoja).toBeHidden();
    await expect(page.getByText(/^Pides:/)).toBeVisible();
    for (let i = 0; i < 3; i++) {
      await expect(frente(page)).toBeVisible();
      expect(await textoPrendas(page)).toContain('falda · camel');
      await decidirYEsperar(page, () => page.getByRole('button', { name: 'No', exact: true }).click());
    }
    await page.getByRole('button', { name: 'Quitar' }).click();
    await expect(page.getByText(/^Pides:/)).toBeHidden();
  });

  test('un texto que no encaja con nada lo dice y deja volver', async ({ page }) => {
    await prepararHoy(page);
    await page.getByRole('button', { name: 'Describe lo que quieres' }).click();
    const hoja = page.getByRole('dialog', { name: 'Describe lo que quieres' });
    await hoja.getByLabel('Cuéntame qué te apetece ponerte').fill('vestido rojo');
    await hoja.getByRole('button', { name: 'Buscar outfits' }).click();
    await expect(hoja).toBeHidden();
    await expect(page.getByRole('heading', { name: 'No encuentro propuestas' })).toBeVisible();
    await page.getByRole('button', { name: 'Volver a las de hoy' }).click();
    await expect(frente(page)).toBeVisible();
  });

  test('al terminar todas las propuestas se puede volver a verlas', async ({ page }) => {
    await prepararHoy(page);
    await page.getByRole('button', { name: 'Describe lo que quieres' }).click();
    const hoja = page.getByRole('dialog', { name: 'Describe lo que quieres' });
    await hoja.getByLabel('Cuéntame qué te apetece ponerte').fill('blusa roja');
    await hoja.getByRole('button', { name: 'Buscar outfits' }).click();
    await expect(frente(page)).toBeVisible();
    for (let i = 0; i < 40; i++) {
      if (await page.getByRole('heading', { name: 'Has visto todas las propuestas' }).isVisible()) break;
      await decidirYEsperar(page, () => page.getByRole('button', { name: 'Me gusta', exact: true }).click()).catch(() => undefined);
    }
    // La pila (con el foco) desaparece: el foco pasa al aviso que la sustituye.
    await expect(page.getByRole('heading', { name: 'Has visto todas las propuestas' })).toBeFocused();
    await sinViolaciones(page);
    await page.getByRole('button', { name: 'Volver a verlas' }).click();
    await expect(frente(page)).toBeVisible();
  });
});

test('Hoy con la pila: axe sin violaciones y captura', async ({ page }) => {
  await prepararHoy(page, { actual: 9, max: 10, min: 6, lluvia: 80, codigo: 61 });
  await expect(frente(page)).toBeVisible();
  await page.waitForTimeout(700);
  await sinViolaciones(page);
  await page.screenshot({ path: 'artifacts/capturas/hoy-pila.png' });
});

// Capturas con simulación de daltonismo de Hoy: pila, hoja de ancla, texto libre y sin ubicación.
for (const deficiencia of ['protanopia', 'deuteranopia', 'tritanopia', 'achromatopsia'] as const) {
  test(`Hoy con ${deficiencia}: pila, ancla, texto libre y sin ubicación`, async ({ page, context }) => {
    const cdp = await context.newCDPSession(page);
    await cdp.send('Emulation.setEmulatedVisionDeficiency', { type: deficiencia });
    const guardar = (nombre: string) => page.screenshot({ path: `artifacts/daltonismo/${deficiencia}-hoy-${nombre}.png` });

    await prepararHoy(page, { actual: 9, max: 10, min: 6, lluvia: 80, codigo: 61 });
    await expect(frente(page)).toBeVisible();
    await page.waitForTimeout(700);
    await guardar('pila');
    await page.getByRole('button', { name: 'Con esta prenda…' }).click();
    await expect(page.getByRole('dialog', { name: 'Con esta prenda…' })).toBeVisible();
    await page.waitForTimeout(300);
    await guardar('ancla');
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Describe lo que quieres' }).click();
    await expect(page.getByRole('dialog', { name: 'Describe lo que quieres' })).toBeVisible();
    await page.waitForTimeout(300);
    await guardar('texto');
    await page.keyboard.press('Escape');

    await page.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((res) => {
        const r = indexedDB.open('armario');
        r.onsuccess = () => res(r.result);
      });
      await new Promise<void>((res) => {
        const tx = db.transaction('settings', 'readwrite');
        tx.objectStore('settings').clear();
        tx.oncomplete = () => res();
      });
      db.close();
    });
    await page.reload();
    await expect(page.getByText('Sin tiempo: no has elegido ciudad')).toBeVisible();
    await expect(frente(page)).toBeVisible();
    await page.waitForTimeout(700);
    await guardar('sin-ubicacion');
  });
}
