// Cuentas de uso al marcar «Me lo puse» y al deshacerlo.
import { describe, expect, it } from 'vitest';
import { deltaDeUso, prendasDeOutfit, restarUso, sumarUso } from '../../../src/features/calendar/usos';
import { outfit } from './semilla';

describe('prendas de un outfit', () => {
  it('en el orden de los huecos, solo las que siguen en el armario y sin repetir', () => {
    const o = outfit('o', { shoes: 's', top: 't', bottom: 'b', bag: 'borrada', acc: 't' });
    expect(prendasDeOutfit(o, new Set(['t', 'b', 's']))).toEqual(['t', 'b', 's']);
    expect(prendasDeOutfit(o, new Set())).toEqual([]);
  });
});

describe('sumar un uso', () => {
  it('suma 1 y lastWorn pasa a la fecha si es más reciente', () => {
    expect(sumarUso({ id: 'a', wears: 2, lastWorn: '2026-12-01' }, '2026-12-10')).toEqual({ wears: 3, lastWorn: '2026-12-10' });
  });
  it('un día anterior no hace retroceder lastWorn', () => {
    expect(sumarUso({ id: 'a', wears: 2, lastWorn: '2026-12-10' }, '2026-12-01')).toEqual({ wears: 3, lastWorn: '2026-12-10' });
  });
  it('sin usos previos ni lastWorn', () => {
    expect(sumarUso({ id: 'a', wears: 0 }, '2026-12-10')).toEqual({ wears: 1, lastWorn: '2026-12-10' });
    expect(sumarUso({ id: 'a', wears: Number.NaN }, '2026-12-10').wears).toBe(1);
  });
});

describe('restar un uso', () => {
  const quedan = [
    { date: '2026-12-03', garmentIds: ['a'], status: 'puesto' as const },
    { date: '2026-12-08', garmentIds: ['a'], status: 'puesto' as const },
    { date: '2026-12-09', garmentIds: ['a'], status: 'planeado' as const },
    { date: '2026-12-09', garmentIds: ['b'], status: 'puesto' as const },
  ];

  it('resta 1 y lastWorn vuelve al último «Me lo puse» que queda de esa prenda', () => {
    expect(restarUso({ id: 'a', wears: 3, lastWorn: '2026-12-10' }, '2026-12-10', quedan)).toEqual({ wears: 2, lastWorn: '2026-12-08' });
  });
  it('si lastWorn es otro día, no se toca', () => {
    expect(restarUso({ id: 'a', wears: 3, lastWorn: '2026-12-12' }, '2026-12-10', quedan)).toEqual({ wears: 2, lastWorn: '2026-12-12' });
  });
  it('sin más usos en el diario, lastWorn se borra; wears nunca baja de 0', () => {
    expect(restarUso({ id: 'c', wears: 0, lastWorn: '2026-12-10' }, '2026-12-10', quedan)).toEqual({ wears: 0, lastWorn: undefined });
  });
  it('sumar y restar el mismo día deja la prenda como estaba', () => {
    const antes = { id: 'a', wears: 2, lastWorn: '2026-12-08' };
    const tras = sumarUso(antes, '2026-12-10');
    expect(restarUso({ ...antes, ...tras }, '2026-12-10', quedan)).toEqual({ wears: 2, lastWorn: '2026-12-08' });
  });
});

describe('cambio de estado', () => {
  it.each([
    [null, 'puesto', 1],
    [null, 'planeado', 0],
    ['planeado', 'puesto', 1],
    ['puesto', 'planeado', -1],
    ['puesto', null, -1],
    ['planeado', null, 0],
    ['puesto', 'puesto', 0],
  ] as const)('%s → %s: %i', (antes, despues, delta) => {
    expect(deltaDeUso(antes, despues)).toBe(delta);
  });
});
