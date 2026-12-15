// Recordatorio de copia cada 14 días (H7). Puro: sin Dexie.
export const DIAS_ENTRE_COPIAS = 14;
const MS_DIA = 24 * 60 * 60 * 1000;

export type EstadoCopia =
  | { tipo: 'nunca' }
  | { tipo: 'vieja'; fecha: string; dias: number }
  | { tipo: 'al-dia'; fecha: string; dias: number };

export function estadoCopia(ultima: unknown, ahora = new Date()): EstadoCopia {
  if (typeof ultima !== 'string' || Number.isNaN(Date.parse(ultima))) return { tipo: 'nunca' };
  const dias = Math.max(0, Math.floor((ahora.getTime() - Date.parse(ultima)) / MS_DIA));
  return dias > DIAS_ENTRE_COPIAS ? { tipo: 'vieja', fecha: ultima, dias } : { tipo: 'al-dia', fecha: ultima, dias };
}
