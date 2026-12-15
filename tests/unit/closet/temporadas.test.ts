// Temporadas de una prenda (H9): «Entretiempo» ya no deja fuera el invierno y hay propuestas en diciembre.
import { describe, expect, it } from 'vitest';
import { generate } from '../../../src/engine/generate';
import { temporadasDesde } from '../../../src/db/temporadas';
import { SLOTS, type Slot, type Warmth } from '../../../src/db/schema';
import type { EngineGarment } from '../../../src/engine/types';
import { ctx, prenda, TIEMPO_FRIO } from '../engine/helpers';

describe('temporadasDesde', () => {
  it('Entretiempo (3) y 2 valen todo el año', () => {
    expect(temporadasDesde(3, 'bottom')).toEqual([]);
    expect(temporadasDesde(2, 'top')).toEqual([]);
  });

  it('Abrigo (4-5) no sale en verano y Fresquito (1) no sale en invierno', () => {
    for (const w of [4, 5] as Warmth[]) {
      expect(temporadasDesde(w, 'outer')).toEqual(['otoño', 'invierno']);
      expect(temporadasDesde(w, 'outer')).not.toContain('verano');
    }
    expect(temporadasDesde(1, 'top')).not.toContain('invierno');
    expect(temporadasDesde(1, 'top')).toContain('verano');
  });

  it('bolsos y complementos no se acotan nunca', () => {
    for (const w of [1, 2, 3, 4, 5] as Warmth[]) {
      expect(temporadasDesde(w, 'bag')).toEqual([]);
      expect(temporadasDesde(w, 'acc')).toEqual([]);
    }
  });

  it('para cualquier hueco y abrigo, la prenda sirve en alguna estación', () => {
    for (const slot of SLOTS as readonly Slot[]) {
      for (const w of [1, 2, 3, 4, 5] as Warmth[]) {
        const t = temporadasDesde(w, slot);
        expect(t.length === 0 || t.length >= 2).toBe(true);
      }
    }
  });
});

describe('con esas temporadas, Hoy propone en invierno', () => {
  /** Armario real: lo que el usuario marca con los chips de la hoja (Fresquito 1, Entretiempo 3, Abrigo 5). */
  function armarioConChips(): EngineGarment[] {
    const con = (slot: Slot, warmth: Warmth) => ({ slot, warmth, seasons: temporadasDesde(warmth, slot) });
    return [
      prenda({ id: 'cam', color: 'blanco', ...con('top', 1) }),
      prenda({ id: 'jer', color: 'gris marengo', ...con('top', 5) }),
      prenda({ id: 'cam2', color: 'rojo', ...con('top', 3) }),
      prenda({ id: 'vaq', color: 'denim', ...con('bottom', 3) }),
      prenda({ id: 'pan', color: 'negro', ...con('bottom', 3) }),
      prenda({ id: 'bot', color: 'marrón', ...con('shoes', 3) }),
      prenda({ id: 'zap', color: 'blanco', ...con('shoes', 3) }),
      prenda({ id: 'abr', color: 'camel', ...con('outer', 5) }),
    ];
  }

  it('en diciembre con frío hay propuestas y salen los vaqueros de Entretiempo', () => {
    const r = generate(armarioConChips(), { mode: 'today' }, ctx({ now: '2026-12-15', weather: TIEMPO_FRIO }));
    expect(r.outfits.length).toBeGreaterThan(0);
    expect(r.outfits.some((o) => Object.values(o.items).includes('vaq'))).toBe(true);
  });

  it('con la regla vieja (Entretiempo = primavera y otoño) no había ni un pantalón en diciembre', () => {
    const viejo = armarioConChips().map((g) =>
      g.slot === 'bottom' ? { ...g, seasons: ['primavera', 'otoño'] as EngineGarment['seasons'] } : g,
    );
    const r = generate(viejo, { mode: 'today' }, ctx({ now: '2026-12-15', weather: TIEMPO_FRIO }));
    expect(r.outfits).toHaveLength(0);
  });
});

describe('etiquetasConLluvia', () => {
  it('añade y quita «impermeable» sin tocar el resto, y no la duplica', async () => {
    const { etiquetasConLluvia, ETIQUETA_LLUVIA } = await import('../../../src/features/closet/labels');
    expect(ETIQUETA_LLUVIA).toBe('impermeable');
    expect(etiquetasConLluvia(['oficina'], true)).toEqual(['oficina', 'impermeable']);
    expect(etiquetasConLluvia(['oficina', 'impermeable'], true)).toEqual(['oficina', 'impermeable']);
    expect(etiquetasConLluvia(['Impermeable', 'oficina'], false)).toEqual(['oficina']);
    expect(etiquetasConLluvia([], false)).toEqual([]);
  });
});
