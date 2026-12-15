import { describe, expect, it, vi } from 'vitest';
import {
  avisoEdad,
  buscarCiudades,
  cargarTiempo,
  esUbicacion,
  parsearPronostico,
  textoTiempo,
  tiempoDelDia,
  urlCiudades,
  urlPronostico,
  type CacheTiempo,
  type Ubicacion,
} from '../../../src/weather/openMeteo';
import { respuestaPronostico } from '../../fixtures/armario';

const HOY = '2026-12-15';
const LUGAR: Ubicacion = { nombre: 'Ciudad de Prueba', latitude: 12.5, longitude: 34.5, timezone: 'UTC' };
const AHORA = new Date('2026-12-15T10:00:00Z');
const json = (cuerpo: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(cuerpo), { status }));

describe('Open-Meteo: URLs', () => {
  it('la previsión pide lo de PLAN §7 para la ubicación guardada', () => {
    const u = new URL(urlPronostico(LUGAR));
    expect(u.origin + u.pathname).toBe('https://api.open-meteo.com/v1/forecast');
    expect(u.searchParams.get('latitude')).toBe('12.5');
    expect(u.searchParams.get('longitude')).toBe('34.5');
    expect(u.searchParams.get('timezone')).toBe('UTC');
    expect(u.searchParams.get('forecast_days')).toBe('3');
    expect(u.searchParams.get('current')).toContain('apparent_temperature');
    expect(u.searchParams.get('daily')).toContain('precipitation_probability_max');
  });

  it('la búsqueda de ciudad solo envía el nombre escrito', () => {
    const u = new URL(urlCiudades('  Ciudad de Prueba '));
    expect(u.hostname).toBe('geocoding-api.open-meteo.com');
    expect(u.searchParams.get('name')).toBe('Ciudad de Prueba');
    expect([...u.searchParams.keys()].sort()).toEqual(['count', 'format', 'language', 'name']);
  });
});

describe('Open-Meteo: respuesta', () => {
  const r = respuestaPronostico(HOY, { actual: 12, max: 14, min: 6, lluvia: 70, codigo: 61 });

  it('se valida y se reduce', () => {
    const p = parsearPronostico(r);
    expect(p?.dias).toHaveLength(1);
    expect(p?.dias[0]).toMatchObject({ fecha: HOY, apMax: 14, apMin: 6, lluvia: 70 });
    expect(p?.actual?.temperatura).toBe(12);
  });

  it('rechaza lo que no es una previsión', () => {
    expect(parsearPronostico(null)).toBeNull();
    expect(parsearPronostico({ daily: { time: [] } })).toBeNull();
    expect(parsearPronostico({ daily: { time: ['mañana'] } })).toBeNull();
    expect(parsearPronostico({ error: true })).toBeNull();
  });

  it('da el tiempo del día para el motor y nada si no hay datos de hoy', () => {
    const p = parsearPronostico(r);
    expect(tiempoDelDia(p, HOY)).toEqual({ apparentMax: 14, apparentMin: 6, rainProb: 70 });
    expect(tiempoDelDia(p, '2026-12-16')).toBeNull();
    expect(tiempoDelDia(null, HOY)).toBeNull();
  });

  it('con huecos en la previsión usa la temperatura real y, sin nada, no inventa', () => {
    const sinAparente = parsearPronostico({ daily: { time: [HOY], temperature_2m_max: [10], temperature_2m_min: [2] } });
    expect(tiempoDelDia(sinAparente, HOY)).toEqual({ apparentMax: 10, apparentMin: 2, rainProb: undefined });
    const vacio = parsearPronostico({ daily: { time: [HOY], temperature_2m_max: [null] } });
    expect(tiempoDelDia(vacio, HOY)).toBeNull();
  });
});

describe('Open-Meteo: texto', () => {
  it('"12 °C, lluvia probable" con lluvia de 50 % o más', () => {
    const p = parsearPronostico(respuestaPronostico(HOY, { actual: 12, max: 14, min: 6, lluvia: 50, codigo: 3 }))!;
    expect(textoTiempo(p, HOY)).toBe('12 °C, lluvia probable');
  });

  it('con poca lluvia, describe el cielo', () => {
    const p = parsearPronostico(respuestaPronostico(HOY, { actual: 21.4, max: 24, min: 12, lluvia: 10, codigo: 0 }))!;
    expect(textoTiempo(p, HOY)).toBe('21 °C, despejado');
  });

  it('con datos viejos da el rango del día en vez de la temperatura de entonces', () => {
    const p = parsearPronostico(respuestaPronostico(HOY, { actual: 21, max: 24, min: 12, lluvia: 10, codigo: 0 }))!;
    expect(textoTiempo(p, HOY, { actual: false })).toBe('Entre 12 y 24 °C, despejado');
  });

  it('si no hay datos de hoy, lo dice', () => {
    const p = parsearPronostico(respuestaPronostico('2026-12-01', { actual: 5, max: 6, min: 1, lluvia: 0 }))!;
    expect(textoTiempo(p, HOY)).toBe('Sin datos del tiempo de hoy');
  });

  it('avisa de la edad en horas', () => {
    expect(avisoEdad(5.4)).toBe('Tiempo de hace 5 h');
    expect(avisoEdad(0.2)).toBe('Tiempo de hace menos de 1 h');
    expect(avisoEdad(72)).toBe('Tiempo de hace 3 días');
  });
});

describe('Open-Meteo: caché de 3 h y uso sin conexión', () => {
  const datos = parsearPronostico(respuestaPronostico(HOY, { actual: 9, max: 11, min: 4, lluvia: 20 }))!;
  const cacheDe = (horas: number, u: Ubicacion = LUGAR): CacheTiempo => ({
    obtenidoEn: new Date(AHORA.getTime() - horas * 3_600_000).toISOString(),
    latitude: u.latitude,
    longitude: u.longitude,
    data: datos,
  });

  it('con caché de menos de 3 h no llama a la red', async () => {
    const fetchFn = vi.fn();
    const r = await cargarTiempo(LUGAR, cacheDe(2.9), { ahora: AHORA, fetchFn });
    expect(fetchFn).not.toHaveBeenCalled();
    expect(r).toMatchObject({ estado: 'ok', antiguo: false });
  });

  it('con caché de 3 h o más consulta y guarda el dato nuevo', async () => {
    const fetchFn = vi.fn(() => json(respuestaPronostico(HOY, { actual: 3, max: 5, min: 0, lluvia: 0 })));
    const guardar = vi.fn();
    const r = await cargarTiempo(LUGAR, cacheDe(3), { ahora: AHORA, fetchFn, guardar });
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(r).toMatchObject({ estado: 'ok', antiguo: false });
    expect(guardar).toHaveBeenCalledWith(expect.objectContaining({ latitude: 12.5, longitude: 34.5, obtenidoEn: AHORA.toISOString() }));
  });

  it('sin conexión usa el último dato y lo marca como antiguo', async () => {
    const fetchFn = vi.fn(() => Promise.reject(new TypeError('Failed to fetch')));
    const r = await cargarTiempo(LUGAR, cacheDe(5), { ahora: AHORA, fetchFn });
    expect(r).toMatchObject({ estado: 'ok', antiguo: true });
  });

  it('sin conexión y sin caché da un error con salida, no una excepción', async () => {
    const fetchFn = vi.fn(() => Promise.reject(new TypeError('Failed to fetch')));
    const r = await cargarTiempo(LUGAR, null, { ahora: AHORA, fetchFn });
    expect(r.estado).toBe('error');
    expect(r.estado === 'error' && r.mensaje).toMatch(/sin tenerlo en cuenta/);
  });

  it('una caché de otra ciudad no se usa', async () => {
    const fetchFn = vi.fn(() => json(respuestaPronostico(HOY, { actual: 3, max: 5, min: 0, lluvia: 0 })));
    const otra: Ubicacion = { ...LUGAR, latitude: 1.5 };
    await cargarTiempo(LUGAR, cacheDe(1, otra), { ahora: AHORA, fetchFn });
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it('una respuesta que no es una previsión cuenta como fallo', async () => {
    const r = await cargarTiempo(LUGAR, null, { ahora: AHORA, fetchFn: () => json({ reason: 'mal' }) });
    expect(r.estado).toBe('error');
    const r2 = await cargarTiempo(LUGAR, null, { ahora: AHORA, fetchFn: () => json({}, 500) });
    expect(r2.estado).toBe('error');
  });
});

describe('Open-Meteo: búsqueda de ciudad', () => {
  it('devuelve ubicaciones listas para guardar', async () => {
    const fetchFn = vi.fn(() =>
      json({ results: [{ id: 1, name: 'Ciudad de Prueba', latitude: 12.5, longitude: 34.5, timezone: 'UTC', country: 'País de Prueba', admin1: 'Región de Prueba' }] }),
    );
    const r = await buscarCiudades('Ciudad', { fetchFn });
    expect(r).toEqual([
      { nombre: 'Ciudad de Prueba', latitude: 12.5, longitude: 34.5, timezone: 'UTC', detalle: 'Región de Prueba, País de Prueba' },
    ]);
    expect(esUbicacion(r[0])).toBe(true);
  });

  it('sin resultados devuelve una lista vacía y con menos de 2 letras no pregunta', async () => {
    const fetchFn = vi.fn(() => json({ generationtime_ms: 0.4 }));
    expect(await buscarCiudades('Ciudad', { fetchFn })).toEqual([]);
    fetchFn.mockClear();
    expect(await buscarCiudades(' a ', { fetchFn })).toEqual([]);
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('sin conexión lanza un error legible', async () => {
    await expect(buscarCiudades('Ciudad', { fetchFn: () => Promise.reject(new TypeError('x')) })).rejects.toThrow(/Comprueba la conexión/);
  });

  it('esUbicacion rechaza coordenadas fuera de rango o texto', () => {
    expect(esUbicacion({ nombre: 'x', latitude: 91, longitude: 0, timezone: 'UTC' })).toBe(false);
    expect(esUbicacion({ nombre: 'x', latitude: '1', longitude: 0, timezone: 'UTC' })).toBe(false);
    expect(esUbicacion(null)).toBe(false);
  });
});
