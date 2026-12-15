// Datos sintéticos para las pruebas E2E del Diario y Estadísticas. Se escriben directamente en
// IndexedDB (la base `armario` que abre la app) y luego se recarga la página.
import type { Page } from '@playwright/test';
import { hexToLab } from '../../src/engine/color';
import { PALETTE } from '../../src/engine/palette';
import type { Outfit, Slot, Wear } from '../../src/db/schema';

/** Miércoles: la semana del Diario va del lunes 14 al domingo 20 de diciembre de 2026. */
export const AHORA = new Date('2026-12-16T10:00:00');

type PrendaSemilla = {
  id: string;
  slot: Slot;
  sub: string;
  color: string;
  wears?: number;
  lastWorn?: string;
  formality?: 1 | 2 | 3 | 4 | 5;
  warmth?: 1 | 2 | 3 | 4 | 5;
};

export type Semilla = { prendas: PrendaSemilla[]; outfits: Outfit[]; wears: Omit<Wear, 'id'>[] };

const hex = (nombre: string) => {
  const p = PALETTE.find((x) => x.name === nombre);
  if (!p) throw new Error(`Color fuera de la paleta: ${nombre}`);
  return p;
};

const outfit = (id: string, items: Outfit['items'], favorite = false): Outfit => ({
  id,
  items,
  tags: [],
  favorite,
  source: 'manual',
  createdAt: '2026-11-05T10:00:00.000Z',
});

/** Armario pequeño con historia: 7 prendas, 3 outfits (1 favorito) y 5 apuntes. */
export const ARMARIO: Semilla = {
  prendas: [
    { id: 'g-cam', slot: 'top', sub: 'camiseta', color: 'blanco', wears: 3, lastWorn: '2026-12-14' },
    { id: 'g-jer', slot: 'top', sub: 'jersey', color: 'gris', wears: 5, lastWorn: '2026-11-20', warmth: 3 },
    { id: 'g-vaq', slot: 'bottom', sub: 'vaquero', color: 'denim', wears: 3, lastWorn: '2026-12-14', warmth: 3 },
    { id: 'g-pan', slot: 'bottom', sub: 'pantalón', color: 'negro', formality: 3, warmth: 3 },
    { id: 'g-zap', slot: 'shoes', sub: 'zapatilla', color: 'blanco', wears: 3, lastWorn: '2026-12-14' },
    { id: 'g-bot', slot: 'shoes', sub: 'botín', color: 'marrón', formality: 3 },
    { id: 'g-abr', slot: 'outer', sub: 'abrigo', color: 'camel', formality: 4, warmth: 4 },
  ],
  outfits: [
    outfit('o-fav', { top: 'g-cam', bottom: 'g-vaq', shoes: 'g-zap' }, true),
    outfit('o-jer', { top: 'g-jer', bottom: 'g-pan', shoes: 'g-bot' }),
    outfit('o-mix', { top: 'g-cam', bottom: 'g-pan', shoes: 'g-bot' }),
  ],
  wears: [
    { date: '2026-10-02', outfitId: 'o-fav', garmentIds: ['g-cam', 'g-vaq', 'g-zap'], status: 'puesto' },
    { date: '2026-12-01', outfitId: 'o-fav', garmentIds: ['g-cam', 'g-vaq', 'g-zap'], status: 'puesto' },
    { date: '2026-12-14', outfitId: 'o-fav', garmentIds: ['g-cam', 'g-vaq', 'g-zap'], status: 'puesto' },
    { date: '2026-12-15', outfitId: 'o-mix', garmentIds: ['g-cam', 'g-pan', 'g-bot'], status: 'planeado' },
    { date: '2026-12-18', outfitId: 'o-jer', garmentIds: ['g-jer', 'g-pan', 'g-bot'], status: 'planeado' },
  ],
};

/** Armario grande (48 prendas, sin historia) para medir que «Qué me falta» no bloquea la pantalla. */
export function armarioGrande(): Semilla {
  const reparto: [Slot, string, string[]][] = [
    ['top', 'camiseta', ['blanco', 'negro', 'gris', 'azul', 'rosa palo', 'verde salvia', 'crudo', 'lila']],
    ['top', 'jersey', ['gris marengo', 'beige', 'burdeos', 'azul marino']],
    ['bottom', 'vaquero', ['denim', 'denim claro', 'negro']],
    ['bottom', 'pantalón', ['beige', 'gris', 'verde oliva', 'camel', 'blanco']],
    ['bottom', 'falda', ['negro', 'mostaza', 'azul marino']],
    ['onepiece', 'vestido', ['negro', 'rojo', 'celeste', 'verde botella']],
    ['outer', 'chaqueta', ['denim', 'negro', 'camel']],
    ['outer', 'abrigo', ['gris', 'azul marino']],
    ['shoes', 'zapatilla', ['blanco', 'negro', 'gris claro']],
    ['shoes', 'botín', ['marrón', 'negro']],
    ['shoes', 'bailarina', ['rojo', 'beige']],
    ['bag', 'bolso', ['marrón', 'negro', 'camel']],
    ['acc', 'pañuelo', ['rosa', 'azul', 'mostaza']],
  ];
  const prendas: PrendaSemilla[] = [];
  for (const [slot, sub, colores] of reparto) {
    colores.forEach((color, i) =>
      prendas.push({
        id: `${slot}-${sub}-${i}`,
        slot,
        sub,
        color,
        formality: (([2, 3, 2, 4, 3] as const)[i % 5]),
        warmth: slot === 'outer' ? (sub === 'abrigo' ? 5 : 3) : (([2, 3, 1, 2] as const)[i % 4]),
      }),
    );
  }
  return { prendas, outfits: [], wears: [] };
}

/** Escribe la semilla en IndexedDB (con fotos sintéticas dibujadas en un canvas) y recarga. */
export async function sembrar(page: Page, semilla: Semilla): Promise<void> {
  const prendas = semilla.prendas.map((p) => {
    const c = hex(p.color);
    return { ...p, hex: c.hex, lab: hexToLab(c.hex), neutral: c.family === 'neutro' };
  });
  await page.evaluate(
    async ({ prendas, outfits, wears }) => {
      async function dibujo(slot: string, color: string, fondo: string | null): Promise<Blob> {
        const canvas = new OffscreenCanvas(120, 150);
        const ctx = canvas.getContext('2d')!;
        if (fondo) {
          ctx.fillStyle = fondo;
          ctx.fillRect(0, 0, 120, 150);
        }
        ctx.fillStyle = color;
        ctx.strokeStyle = '#2E2A33';
        ctx.lineWidth = 2;
        ctx.beginPath();
        if (slot === 'shoes') ctx.ellipse(60, 100, 48, 22, 0, 0, Math.PI * 2);
        else if (slot === 'bag') ctx.rect(24, 50, 72, 64);
        else if (slot === 'acc') ctx.ellipse(60, 75, 40, 40, 0, 0, Math.PI * 2);
        else if (slot === 'bottom') {
          ctx.moveTo(30, 15);
          ctx.lineTo(90, 15);
          ctx.lineTo(100, 140);
          ctx.lineTo(66, 140);
          ctx.lineTo(60, 60);
          ctx.lineTo(54, 140);
          ctx.lineTo(20, 140);
          ctx.closePath();
        } else {
          const largo = slot === 'outer' || slot === 'onepiece' ? 140 : 120;
          ctx.moveTo(38, 15);
          ctx.lineTo(82, 15);
          ctx.lineTo(112, 45);
          ctx.lineTo(96, 60);
          ctx.lineTo(90, 50);
          ctx.lineTo(90, largo);
          ctx.lineTo(30, largo);
          ctx.lineTo(30, 50);
          ctx.lineTo(24, 60);
          ctx.lineTo(8, 45);
          ctx.closePath();
        }
        ctx.fill();
        ctx.stroke();
        return canvas.convertToBlob({ type: 'image/png' });
      }

      const garments: Record<string, unknown>[] = [];
      for (const p of prendas) {
        garments.push({
          id: p.id,
          slot: p.slot,
          sub: p.sub,
          photo: await dibujo(p.slot, p.hex, '#E8E4E0'),
          cutout: await dibujo(p.slot, p.hex, null),
          colors: [{ name: p.color, lab: p.lab, share: 1 }],
          neutral: p.neutral,
          pattern: 'liso',
          patternScale: 1,
          formality: p.formality ?? 2,
          warmth: p.warmth ?? 2,
          seasons: [],
          volume: 'regular',
          texture: 'lisa',
          tags: [],
          favorite: false,
          tagStatus: 'manual',
          wears: p.wears ?? 0,
          ...(p.lastWorn ? { lastWorn: p.lastWorn } : {}),
          createdAt: '2026-11-01T10:00:00.000Z',
        });
      }

      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const req = indexedDB.open('armario');
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(['garments', 'outfits', 'wears'], 'readwrite');
        for (const g of garments) tx.objectStore('garments').put(g);
        for (const o of outfits) tx.objectStore('outfits').put(o);
        for (const w of wears) tx.objectStore('wears').add(w);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
    },
    { prendas, outfits: semilla.outfits, wears: semilla.wears },
  );
  await page.reload();
}

/** Lee una prenda de IndexedDB (para comprobar `wears` y `lastWorn`). */
export async function leerPrenda(page: Page, id: string): Promise<{ wears: number; lastWorn?: string }> {
  return page.evaluate(async (id) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('armario');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    const g = await new Promise<{ wears: number; lastWorn?: string }>((resolve, reject) => {
      const req = db.transaction('garments').objectStore('garments').get(id);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return { wears: g.wears, lastWorn: g.lastWorn };
  }, id);
}
