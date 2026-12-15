import { describe, expect, it } from 'vitest';
import type { Garment } from '../../../src/db/schema';
import { generate } from '../../../src/engine/generate';
import type { EngineGarment } from '../../../src/engine/types';
import { armarioBasico, ctx } from './helpers';

// Si el modelo de datos cambia de forma incompatible, esta asignación deja de compilar (npm run typecheck).
const _compatible = (g: Garment): EngineGarment => g;
void _compatible;

describe('tipos del motor', () => {
  it('una prenda de la base de datos (con fotos) encaja sin conversión', () => {
    const desdeDb = armarioBasico().map(
      (g): Garment => ({ ...g, photo: new Blob(['x']), cutout: null, tagStatus: 'manual', createdAt: '2026-01-01T00:00:00Z' }),
    );
    const r = generate(desdeDb, { mode: 'today' }, ctx());
    expect(r.outfits.length).toBeGreaterThan(0);
  });
});
