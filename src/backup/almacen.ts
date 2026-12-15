// Copia de seguridad (H7): la parte que toca IndexedDB, compartir/descargar y el estado de persistencia.
import { useLiveQuery } from 'dexie-react-hooks';
import { db, pedirAlmacenamientoPersistente } from '../db';
import type { ArmarioDB } from '../db/schema';
import {
  archivoATablas,
  CLAVE_ULTIMA_COPIA,
  planFusion,
  serializar,
  tablasAArchivo,
  ultimaCopiaTras,
  type Tablas,
} from './copia';
import type { CopiaArchivo } from './format';
import { estadoCopia, type EstadoCopia } from './recordatorio';

export async function leerTablas(base: ArmarioDB = db): Promise<Tablas> {
  const [garments, outfits, swipes, wears, model, settings] = await Promise.all([
    base.garments.toArray(),
    base.outfits.toArray(),
    base.swipes.toArray(),
    base.wears.toArray(),
    base.model.toArray(),
    base.settings.toArray(),
  ]);
  return { garments, outfits, swipes, wears, model, settings };
}

export function nombreArchivo(ahora = new Date()): string {
  return `armario-copia-${ahora.toISOString().slice(0, 10)}.json`;
}

export type ResultadoExportar = 'compartida' | 'descargada' | 'cancelada';

/** Comparte con la hoja del sistema si puede; si no, descarga el archivo. */
export async function compartirODescargar(texto: string, nombre: string): Promise<ResultadoExportar> {
  const archivo = new File([texto], nombre, { type: 'application/json' });
  if (typeof navigator.canShare === 'function' && typeof navigator.share === 'function') {
    let puede = false;
    try {
      puede = navigator.canShare({ files: [archivo] });
    } catch {
      puede = false;
    }
    if (puede) {
      try {
        await navigator.share({ files: [archivo], title: 'Copia de seguridad de Armario' });
        return 'compartida';
      } catch (e) {
        if (e instanceof DOMException && e.name === 'AbortError') return 'cancelada';
        // Cualquier otro fallo del compartir: se cae a la descarga.
      }
    }
  }
  const url = URL.createObjectURL(archivo);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  document.body.append(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return 'descargada';
}

export async function guardarUltimaCopia(iso: string, base: ArmarioDB = db): Promise<void> {
  await base.settings.put({ key: CLAVE_ULTIMA_COPIA, value: iso });
}

/** Exporta todo el armario. Si sale bien, apunta la fecha de la copia y pide almacenamiento persistente. */
export async function hacerCopia(base: ArmarioDB = db): Promise<ResultadoExportar> {
  const ahora = new Date();
  const copia = await tablasAArchivo(await leerTablas(base), ahora);
  const resultado = await compartirODescargar(serializar(copia), nombreArchivo(ahora));
  if (resultado !== 'cancelada') {
    await guardarUltimaCopia(ahora.toISOString(), base);
    await pedirAlmacenamientoPersistente();
  }
  return resultado;
}

export type ModoImportar = 'fusionar' | 'reemplazar';
export type ResultadoImportar = { prendas: number; outfits: number; omitidas: number };

/** Todo en una sola transacción: si algo falla, no queda nada a medias. */
export async function importarCopia(
  copia: CopiaArchivo,
  modo: ModoImportar,
  base: ArmarioDB = db,
): Promise<ResultadoImportar> {
  const entrante = archivoATablas(copia); // aquí se decodifica el base64, antes de tocar nada
  const tablas = [base.garments, base.outfits, base.swipes, base.wears, base.model, base.settings];
  return base.transaction('rw', tablas, async () => {
    const ajustesEntrantes = entrante.settings.filter((s) => s.key !== CLAVE_ULTIMA_COPIA);
    if (modo === 'reemplazar') {
      await Promise.all(tablas.map((t) => t.clear()));
      await base.garments.bulkAdd(entrante.garments);
      await base.outfits.bulkAdd(entrante.outfits);
      await base.swipes.bulkAdd(entrante.swipes);
      await base.wears.bulkAdd(entrante.wears);
      await base.model.bulkAdd(entrante.model);
      await base.settings.bulkAdd(ajustesEntrantes);
      await guardarUltimaCopia(copia.exportedAt, base);
      return { prendas: entrante.garments.length, outfits: entrante.outfits.length, omitidas: 0 };
    }
    const plan = planFusion(await leerTablas(base), entrante);
    await base.garments.bulkAdd(plan.garments);
    await base.outfits.bulkAdd(plan.outfits);
    await base.swipes.bulkAdd(plan.swipes);
    await base.wears.bulkAdd(plan.wears);
    await base.model.bulkAdd(plan.model);
    await base.settings.bulkAdd(plan.settings);
    const local = (await base.settings.get(CLAVE_ULTIMA_COPIA))?.value;
    await guardarUltimaCopia(ultimaCopiaTras(local, copia.exportedAt), base);
    return { prendas: plan.garments.length, outfits: plan.outfits.length, omitidas: plan.omitidas };
  });
}

// --- Recordatorio ---------------------------------------------------------------------------

/** `undefined` mientras carga. */
export function useEstadoCopia(): EstadoCopia | undefined {
  return useLiveQuery(async () => estadoCopia((await db.settings.get(CLAVE_ULTIMA_COPIA))?.value), []);
}

// --- Almacenamiento persistente -------------------------------------------------------------

export type Persistencia = 'si' | 'no' | 'desconocido';

export async function estadoPersistencia(): Promise<Persistencia> {
  try {
    if (navigator.storage?.persisted) return (await navigator.storage.persisted()) ? 'si' : 'no';
  } catch {
    /* sin soporte */
  }
  return 'desconocido';
}
