import { useEffect, useState } from 'react';
import { AJUSTE_TIEMPO, guardarAjuste, leerAjuste } from '../db/settings';
import { cargarTiempo, edadHoras, esUbicacion, type CacheTiempo, type Pronostico, type Ubicacion } from './openMeteo';

export type EstadoTiempo =
  | { fase: 'cargando' }
  | { fase: 'sinUbicacion' }
  | { fase: 'ok'; pronostico: Pronostico; obtenidoEn: string; antiguo: boolean; horas: number }
  | { fase: 'error'; mensaje: string };

/**
 * Tiempo de la ubicación guardada: caché de 3 h, último dato sin conexión y reintento al volver la red.
 * `ubicacion`: undefined = cargando los ajustes · null = sin elegir.
 */
export function useTiempo(ubicacion: Ubicacion | null | undefined): EstadoTiempo {
  const [estado, setEstado] = useState<EstadoTiempo>({ fase: 'cargando' });
  const [reintento, setReintento] = useState(0);
  const valida = ubicacion && esUbicacion(ubicacion) ? ubicacion : ubicacion === undefined ? undefined : null;
  const lat = valida?.latitude;
  const lon = valida?.longitude;
  const zona = valida?.timezone;

  useEffect(() => {
    if (valida === undefined) {
      setEstado({ fase: 'cargando' });
      return;
    }
    if (valida === null) {
      setEstado({ fase: 'sinUbicacion' });
      return;
    }
    let vivo = true;
    setEstado((prev) => (prev.fase === 'ok' ? prev : { fase: 'cargando' }));
    (async () => {
      const cache = await leerAjuste<CacheTiempo>(AJUSTE_TIEMPO);
      const r = await cargarTiempo(valida, cache, { guardar: (c) => guardarAjuste(AJUSTE_TIEMPO, c) });
      if (!vivo) return;
      if (r.estado === 'error') setEstado({ fase: 'error', mensaje: r.mensaje });
      else {
        const horas = edadHoras(r.obtenidoEn, new Date());
        // Mismos datos que ya se mostraban: no se cambia el estado (evita rehacer el mazo de Hoy).
        setEstado((prev) =>
          prev.fase === 'ok' && prev.obtenidoEn === r.obtenidoEn && prev.antiguo === r.antiguo
            ? prev
            : { fase: 'ok', pronostico: r.pronostico, obtenidoEn: r.obtenidoEn, antiguo: r.antiguo, horas },
        );
      }
    })();
    return () => {
      vivo = false;
    };
    // `valida` se recrea en cada render; lo que importa son sus coordenadas.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lat, lon, zona, valida === undefined, valida === null, reintento]);

  // Al volver la conexión, reintenta si el último dato era viejo o hubo error.
  useEffect(() => {
    const alVolver = () => setReintento((n) => n + 1);
    window.addEventListener('online', alVolver);
    return () => window.removeEventListener('online', alVolver);
  }, []);

  return estado;
}
