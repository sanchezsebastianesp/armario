// Tiempo con Open-Meteo (PLAN §7): gratis, sin clave y con CORS. Licencia CC BY 4.0 (crédito en Ajustes).
// La ubicación no está en el código: la elige la usuaria en Ajustes y vive solo en IndexedDB.
//   · Búsqueda de ciudad: solo se envía el nombre escrito.
//   · Previsión: se envían las coordenadas de la ciudad elegida.
// Caché de 3 h; sin conexión se usa el último dato con un aviso en texto.
import { z } from 'zod';
import type { Weather } from '../engine';

export type Ubicacion = { nombre: string; latitude: number; longitude: number; timezone: string };

export type DiaTiempo = {
  /** 'AAAA-MM-DD' en la zona de la ciudad. */
  fecha: string;
  tMax: number | null;
  tMin: number | null;
  apMax: number | null;
  apMin: number | null;
  /** Probabilidad máxima de precipitación del día (%). */
  lluvia: number | null;
  codigo: number | null;
};

export type Pronostico = {
  actual: { temperatura: number | null; aparente: number | null; codigo: number | null } | null;
  dias: DiaTiempo[];
};

export type CacheTiempo = { obtenidoEn: string; latitude: number; longitude: number; data: Pronostico };

export const CACHE_HORAS = 3;
const HORA_MS = 3_600_000;
const URL_PRONOSTICO = 'https://api.open-meteo.com/v1/forecast';
const URL_CIUDADES = 'https://geocoding-api.open-meteo.com/v1/search';

export class ErrorTiempo extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = 'ErrorTiempo';
  }
}

export function esUbicacion(x: unknown): x is Ubicacion {
  if (!x || typeof x !== 'object') return false;
  const u = x as Record<string, unknown>;
  return (
    typeof u.nombre === 'string' &&
    typeof u.timezone === 'string' &&
    typeof u.latitude === 'number' &&
    Number.isFinite(u.latitude) &&
    Math.abs(u.latitude) <= 90 &&
    typeof u.longitude === 'number' &&
    Number.isFinite(u.longitude) &&
    Math.abs(u.longitude) <= 180
  );
}

export function urlPronostico(u: Pick<Ubicacion, 'latitude' | 'longitude' | 'timezone'>): string {
  const q = new URLSearchParams({
    latitude: String(u.latitude),
    longitude: String(u.longitude),
    timezone: u.timezone || 'auto',
    current: 'temperature_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m',
    daily:
      'temperature_2m_max,temperature_2m_min,apparent_temperature_max,apparent_temperature_min,precipitation_probability_max,weather_code',
    forecast_days: '3',
  });
  return `${URL_PRONOSTICO}?${q.toString()}`;
}

export function urlCiudades(nombre: string): string {
  const q = new URLSearchParams({ name: nombre.trim(), count: '6', language: 'es', format: 'json' });
  return `${URL_CIUDADES}?${q.toString()}`;
}

// ---------- Respuesta de la previsión ----------

const numero = z.number().nullable().optional();
const respuestaSchema = z.object({
  current: z
    .object({ temperature_2m: numero, apparent_temperature: numero, weather_code: numero })
    .optional()
    .nullable(),
  daily: z.object({
    time: z.array(z.string()),
    temperature_2m_max: z.array(numero).optional(),
    temperature_2m_min: z.array(numero).optional(),
    apparent_temperature_max: z.array(numero).optional(),
    apparent_temperature_min: z.array(numero).optional(),
    precipitation_probability_max: z.array(numero).optional(),
    weather_code: z.array(numero).optional(),
  }),
});

const fin = (n: number | null | undefined): number | null => (typeof n === 'number' && Number.isFinite(n) ? n : null);

/** Valida y reduce la respuesta de Open-Meteo. null si no es lo esperado. */
export function parsearPronostico(json: unknown): Pronostico | null {
  const r = respuestaSchema.safeParse(json);
  if (!r.success) return null;
  const { current, daily } = r.data;
  const dias: DiaTiempo[] = daily.time
    .map((fecha, i) => ({
      fecha,
      tMax: fin(daily.temperature_2m_max?.[i]),
      tMin: fin(daily.temperature_2m_min?.[i]),
      apMax: fin(daily.apparent_temperature_max?.[i]),
      apMin: fin(daily.apparent_temperature_min?.[i]),
      lluvia: fin(daily.precipitation_probability_max?.[i]),
      codigo: fin(daily.weather_code?.[i]),
    }))
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d.fecha));
  if (dias.length === 0) return null;
  return {
    actual: current
      ? {
          temperatura: fin(current.temperature_2m),
          aparente: fin(current.apparent_temperature),
          codigo: fin(current.weather_code),
        }
      : null,
    dias,
  };
}

/** Tiempo del día para el motor (temperaturas aparentes y probabilidad de lluvia), o null si no hay datos de ese día. */
export function tiempoDelDia(p: Pronostico | null | undefined, hoy: string): Weather | null {
  const dia = p?.dias.find((d) => d.fecha === hoy);
  if (!dia) return null;
  const max = dia.apMax ?? dia.tMax;
  const min = dia.apMin ?? dia.tMin;
  if (max === null || min === null) return null;
  return { apparentMax: max, apparentMin: min, rainProb: dia.lluvia ?? undefined };
}

// ---------- Texto ----------

/** Códigos WMO que usa Open-Meteo, en palabras. */
export function descripcionCodigo(codigo: number | null | undefined): string {
  if (codigo === null || codigo === undefined) return 'sin datos';
  if (codigo === 0) return 'despejado';
  if (codigo === 1) return 'casi despejado';
  if (codigo === 2) return 'nubes y claros';
  if (codigo === 3) return 'cubierto';
  if (codigo === 45 || codigo === 48) return 'niebla';
  if (codigo >= 51 && codigo <= 57) return 'llovizna';
  if (codigo >= 61 && codigo <= 67) return 'lluvia';
  if (codigo >= 71 && codigo <= 77) return 'nieve';
  if (codigo >= 80 && codigo <= 82) return 'chubascos';
  if (codigo === 85 || codigo === 86) return 'chubascos de nieve';
  if (codigo >= 95 && codigo <= 99) return 'tormenta';
  return 'variable';
}

const grados = (n: number) => `${Math.round(n)} °C`;

/** "12 °C, lluvia probable". Con datos viejos da el rango del día en lugar de la temperatura actual. */
export function textoTiempo(p: Pronostico, hoy: string, opts: { actual?: boolean } = {}): string {
  const dia = p.dias.find((d) => d.fecha === hoy);
  if (!dia) return 'Sin datos del tiempo de hoy';
  const lluvioso = (dia.lluvia ?? 0) >= 50;
  const codigo = p.actual?.codigo ?? dia.codigo;
  const cielo = lluvioso && ![71, 73, 75, 77, 85, 86, 95, 96, 99].includes(codigo ?? -1) ? 'lluvia probable' : descripcionCodigo(codigo);
  const ahora = opts.actual !== false ? p.actual?.temperatura : null;
  if (ahora !== null && ahora !== undefined) return `${grados(ahora)}, ${cielo}`;
  const min = dia.tMin ?? dia.apMin;
  const max = dia.tMax ?? dia.apMax;
  if (min !== null && max !== null) return `Entre ${Math.round(min)} y ${grados(max)}, ${cielo}`;
  return cielo.charAt(0).toUpperCase() + cielo.slice(1);
}

export function edadHoras(obtenidoEn: string, ahora: Date): number {
  const t = Date.parse(obtenidoEn);
  if (!Number.isFinite(t)) return Infinity;
  return (ahora.getTime() - t) / HORA_MS;
}

/** "Tiempo de hace 5 h". */
export function avisoEdad(horas: number): string {
  if (!Number.isFinite(horas)) return 'Tiempo guardado, de fecha desconocida';
  if (horas < 1) return 'Tiempo de hace menos de 1 h';
  if (horas < 48) return `Tiempo de hace ${Math.floor(horas)} h`;
  return `Tiempo de hace ${Math.floor(horas / 24)} días`;
}

// ---------- Carga con caché ----------

export type ResultadoTiempo =
  | { estado: 'ok'; pronostico: Pronostico; obtenidoEn: string; /** true: datos de la caché tras fallar la red. */ antiguo: boolean }
  | { estado: 'error'; mensaje: string };

type OpcionesCarga = {
  ahora?: Date;
  fetchFn?: typeof fetch;
  timeoutMs?: number;
  guardar?: (c: CacheTiempo) => Promise<void> | void;
};

async function pedirJson(url: string, fetchFn: typeof fetch, timeoutMs: number): Promise<unknown> {
  const control = new AbortController();
  const timer = setTimeout(() => control.abort(), timeoutMs);
  try {
    const r = await fetchFn(url, { signal: control.signal });
    if (!r.ok) throw new ErrorTiempo(`Open-Meteo respondió ${r.status}`);
    return await r.json();
  } finally {
    clearTimeout(timer);
  }
}

const mismaCiudad = (c: CacheTiempo, u: Ubicacion) => c.latitude === u.latitude && c.longitude === u.longitude;

export async function cargarTiempo(
  u: Ubicacion,
  cache: CacheTiempo | null | undefined,
  { ahora = new Date(), fetchFn = (...a) => fetch(...a), timeoutMs = 4000, guardar }: OpcionesCarga = {},
): Promise<ResultadoTiempo> {
  const util = cache && mismaCiudad(cache, u) && cache.data?.dias?.length ? cache : null;
  if (util) {
    const h = edadHoras(util.obtenidoEn, ahora);
    if (h >= 0 && h < CACHE_HORAS) return { estado: 'ok', pronostico: util.data, obtenidoEn: util.obtenidoEn, antiguo: false };
  }
  try {
    const pronostico = parsearPronostico(await pedirJson(urlPronostico(u), fetchFn, timeoutMs));
    if (!pronostico) throw new ErrorTiempo('Respuesta de Open-Meteo no válida');
    const nuevo: CacheTiempo = { obtenidoEn: ahora.toISOString(), latitude: u.latitude, longitude: u.longitude, data: pronostico };
    try {
      await guardar?.(nuevo);
    } catch {
      /* sin caché el tiempo sigue sirviendo */
    }
    return { estado: 'ok', pronostico, obtenidoEn: nuevo.obtenidoEn, antiguo: false };
  } catch {
    if (util) return { estado: 'ok', pronostico: util.data, obtenidoEn: util.obtenidoEn, antiguo: true };
    return { estado: 'error', mensaje: 'No he podido consultar el tiempo. Te propongo outfits sin tenerlo en cuenta.' };
  }
}

// ---------- Búsqueda de ciudad ----------

export type Ciudad = Ubicacion & { detalle: string };

const ciudadesSchema = z.object({
  results: z
    .array(
      z.object({
        name: z.string(),
        latitude: z.number(),
        longitude: z.number(),
        timezone: z.string().optional(),
        country: z.string().optional(),
        admin1: z.string().optional(),
      }),
    )
    .optional(),
});

/** Busca ciudades por nombre. Solo se envía el texto escrito. Lanza ErrorTiempo si no hay red. */
export async function buscarCiudades(
  nombre: string,
  { fetchFn = (...a) => fetch(...a), timeoutMs = 6000 }: { fetchFn?: typeof fetch; timeoutMs?: number } = {},
): Promise<Ciudad[]> {
  const limpio = nombre.trim();
  if (limpio.length < 2) return [];
  let json: unknown;
  try {
    json = await pedirJson(urlCiudades(limpio), fetchFn, timeoutMs);
  } catch {
    throw new ErrorTiempo('No he podido buscar la ciudad. Comprueba la conexión e inténtalo de nuevo.');
  }
  const r = ciudadesSchema.safeParse(json);
  if (!r.success) throw new ErrorTiempo('La búsqueda no ha devuelto lo esperado. Inténtalo de nuevo.');
  return (r.data.results ?? [])
    .map((c) => ({
      nombre: c.name,
      latitude: c.latitude,
      longitude: c.longitude,
      timezone: c.timezone ?? 'auto',
      detalle: [c.admin1, c.country].filter((x): x is string => !!x && x !== c.name).join(', '),
    }))
    .filter((c) => esUbicacion(c));
}
