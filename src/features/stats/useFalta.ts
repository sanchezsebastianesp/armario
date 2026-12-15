import { useEffect, useMemo, useState } from 'react';
import type { Falta } from '../../engine/missing';
import type { Garment } from '../../db/schema';
import { calculadoraFalta } from './falta';
import { huellaFalta } from './resumen';

export type EstadoFalta = { estado: 'calculando' } | { estado: 'listo'; falta: Falta } | { estado: 'error' };

/** «Qué me falta» del armario actual: se calcula en un worker y se recuerda mientras no cambie. */
export function useFalta(garments: readonly Garment[] | undefined, hoy: string): EstadoFalta & { reintentar: () => void } {
  const clave = useMemo(() => (garments ? huellaFalta(garments, hoy) : null), [garments, hoy]);
  const [resultado, setResultado] = useState<{ clave: string; falta?: Falta; error?: true } | null>(null);
  const [intento, setIntento] = useState(0);

  useEffect(() => {
    if (!garments || clave === null || calculadoraFalta.enCache(clave)) return;
    let vivo = true;
    calculadoraFalta.calcular(garments, hoy, clave).then(
      (falta) => vivo && setResultado({ clave, falta }),
      () => vivo && setResultado({ clave, error: true }),
    );
    return () => {
      vivo = false;
    };
    // Solo se recalcula si cambia la huella (o se pide otro intento), no con cada lectura de la base.
  }, [clave, intento]);

  const reintentar = () => {
    setResultado(null);
    setIntento((n) => n + 1);
  };

  const enCache = clave !== null ? calculadoraFalta.enCache(clave) : undefined;
  if (enCache) return { estado: 'listo', falta: enCache, reintentar };
  if (resultado && resultado.clave === clave) {
    return resultado.falta ? { estado: 'listo', falta: resultado.falta, reintentar } : { estado: 'error', reintentar };
  }
  return { estado: 'calculando', reintentar };
}
