// Fechas del Diario: días 'AAAA-MM-DD' en hora local del móvil. La aritmética se hace en UTC
// sobre la cadena para que un cambio de horario no mueva un día.

const DAY_MS = 86_400_000;

const MES_LARGO = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const SEMANA_LARGO = new Intl.DateTimeFormat('es-ES', { weekday: 'long', timeZone: 'UTC' });
const SEMANA_CORTO = new Intl.DateTimeFormat('es-ES', { weekday: 'short', timeZone: 'UTC' });
const SOLO_MES = new Intl.DateTimeFormat('es-ES', { month: 'long', timeZone: 'UTC' });

/** Día local de una fecha (por defecto, ahora) como 'AAAA-MM-DD'. */
export function hoyIso(d: Date = new Date()): string {
  const mes = String(d.getMonth() + 1).padStart(2, '0');
  const dia = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mes}-${dia}`;
}

function aUtc(iso: string): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) throw new RangeError(`Fecha no válida: ${iso}`);
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
}

export function sumarDias(iso: string, dias: number): string {
  return new Date(aUtc(iso).getTime() + dias * DAY_MS).toISOString().slice(0, 10);
}

/** Lunes de la semana que contiene el día dado. */
export function lunesDe(iso: string): string {
  const desdeLunes = (aUtc(iso).getUTCDay() + 6) % 7;
  return sumarDias(iso, -desdeLunes);
}

/** Los 7 días (lunes a domingo) de la semana que empieza en `lunes`. */
export function diasDeSemana(lunes: string): string[] {
  return Array.from({ length: 7 }, (_, i) => sumarDias(lunes, i));
}

/** «14–20 de diciembre» o «29 de diciembre – 4 de enero». */
export function etiquetaSemana(lunes: string): string {
  const ini = aUtc(lunes);
  const fin = aUtc(sumarDias(lunes, 6));
  if (ini.getUTCMonth() === fin.getUTCMonth()) {
    return `${ini.getUTCDate()}–${fin.getUTCDate()} de ${SOLO_MES.format(ini)}`;
  }
  return `${MES_LARGO.format(ini)} – ${MES_LARGO.format(fin)}`;
}

export type EtiquetaDia = {
  /** «lun» */
  corto: string;
  /** 14 */
  numero: number;
  /** «lunes 14 de diciembre» */
  largo: string;
};

export function etiquetaDia(iso: string): EtiquetaDia {
  const d = aUtc(iso);
  return {
    corto: SEMANA_CORTO.format(d).replace('.', ''),
    numero: d.getUTCDate(),
    largo: `${SEMANA_LARGO.format(d)} ${MES_LARGO.format(d)}`,
  };
}

/** Primera letra en mayúscula, para títulos. */
export function capitalizar(texto: string): string {
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}
