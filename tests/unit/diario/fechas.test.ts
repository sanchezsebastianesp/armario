import { describe, expect, it } from 'vitest';
import { capitalizar, diasDeSemana, etiquetaDia, etiquetaSemana, hoyIso, lunesDe, sumarDias } from '../../../src/features/calendar/fechas';

describe('fechas del Diario', () => {
  it('hoy en hora local, también a última hora de la noche', () => {
    expect(hoyIso(new Date(2026, 11, 15, 23, 59))).toBe('2026-12-15');
    expect(hoyIso(new Date(2026, 0, 1, 0, 1))).toBe('2026-01-01');
  });

  it('la semana va de lunes a domingo', () => {
    expect(lunesDe('2026-12-15')).toBe('2026-12-14'); // martes
    expect(lunesDe('2026-12-14')).toBe('2026-12-14'); // lunes
    expect(lunesDe('2026-12-20')).toBe('2026-12-14'); // domingo
    expect(diasDeSemana('2026-12-14')).toEqual([
      '2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20',
    ]);
  });

  it('sumar días cruza meses, años y el cambio de hora', () => {
    expect(sumarDias('2026-12-28', 7)).toBe('2027-01-04');
    expect(sumarDias('2026-03-28', 2)).toBe('2026-03-30');
    expect(sumarDias('2026-03-02', -2)).toBe('2026-02-28');
  });

  it('etiquetas en español', () => {
    expect(etiquetaSemana('2026-12-14')).toBe('14–20 de diciembre');
    expect(etiquetaSemana('2026-12-28')).toBe('28 de diciembre – 3 de enero');
    expect(etiquetaDia('2026-12-15')).toEqual({ corto: 'mar', numero: 15, largo: 'martes 15 de diciembre' });
    expect(capitalizar(etiquetaDia('2026-12-15').largo)).toBe('Martes 15 de diciembre');
  });

  it('una fecha mala lanza RangeError', () => {
    expect(() => lunesDe('ayer')).toThrow(RangeError);
  });
});
