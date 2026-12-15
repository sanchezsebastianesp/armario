import { useEffect, useState } from 'react';
import { hoyISO } from './session';

/** Fecha local de hoy ('AAAA-MM-DD'), al día aunque la app se quede abierta pasada la medianoche. */
export function useHoyISO(): string {
  const [hoy, setHoy] = useState(() => hoyISO());
  useEffect(() => {
    const revisar = () => setHoy(hoyISO());
    const timer = window.setInterval(revisar, 60_000);
    document.addEventListener('visibilitychange', revisar);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', revisar);
    };
  }, []);
  return hoy;
}
