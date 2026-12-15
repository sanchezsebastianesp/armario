// Propiedades: 0 outfits inválidos en 1 000 armarios aleatorios (PLAN §9, H3).
// El oráculo reimplementa las reglas duras desde el texto del PLAN, sin usar rules.ts.
import { describe, expect, it } from 'vitest';
import { chroma } from '../../../src/engine/color';
import { generate } from '../../../src/engine/generate';
import { PALETTE } from '../../../src/engine/palette';
import { mulberry32 } from '../../../src/engine/rng';
import type { EngineContext, EngineGarment, Request, ScoredOutfit, Slot } from '../../../src/engine/types';
import { ciede2000 } from '../../../src/engine/color';
import { armarioSintetico, type Reparto } from './helpers';

const DIA = 86_400_000;
const dia = (iso: string) => Math.floor(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / DIA);
const estacion = (iso: string) => {
  const m = +iso.slice(5, 7);
  return m === 12 || m <= 2 ? 'invierno' : m <= 5 ? 'primavera' : m <= 8 ? 'verano' : 'otoño';
};
const familia = (n: string) => PALETTE.find((p) => p.name === n)?.family;

function coloresDe(g: EngineGarment) {
  const orden = [...g.colors].sort((a, b) => b.share - a.share);
  return orden.filter((c, i) => i === 0 || c.share >= 0.15).map((c) => ({
    name: c.name,
    lab: c.lab,
    neutro: familia(c.name) === 'neutro' || chroma(c.lab) < 12,
    fuerte: !(familia(c.name) === 'neutro' || chroma(c.lab) < 12) && chroma(c.lab) > 35,
  }));
}

/** Reglas duras del PLAN §6.1, escritas aparte del motor. Devuelve los incumplimientos. */
function oraculo(items: EngineGarment[], c: EngineContext, fijas: string[] = [], ancla?: string): string[] {
  const rotas: string[] = [];
  const por = (s: Slot) => items.filter((i) => i.slot === s);
  const [top, bottom, vestido, abrigo, calzado] = [por('top'), por('bottom'), por('onepiece'), por('outer'), por('shoes')];
  if (items.length !== new Set(items.map((i) => i.slot)).size) rotas.push('hueco repetido');
  const dosPiezas = top.length === 1 && bottom.length === 1 && vestido.length === 0;
  const unaPieza = vestido.length === 1 && top.length === 0 && bottom.length === 0;
  if (!(dosPiezas || unaPieza)) rotas.push('base');
  if (calzado.length !== 1) rotas.push('calzado');

  const w = c.weather;
  if (w) {
    const max = Math.max(w.apparentMax, w.apparentMin);
    const min = Math.min(w.apparentMax, w.apparentMin);
    if (max < 15 && abrigo.length === 0) rotas.push('abrigo obligatorio');
    if (max >= 20 && abrigo.some((o) => o.warmth > 2)) rotas.push('abrigo gordo con calor');
    if (min < 10) {
      const arriba = (vestido[0] ?? top[0])?.warmth ?? 0;
      if (arriba + (abrigo[0]?.warmth ?? 0) < 5) rotas.push('frío');
    }
  }
  const est = c.season ?? estacion(c.now);
  for (const g of items) if (g.seasons.length > 0 && !g.seasons.includes(est)) rotas.push(`temporada ${g.id}`);

  const formales = items.filter((i) => i.slot !== 'acc').map((i) => i.formality);
  if (Math.max(...formales) - Math.min(...formales) > 2) rotas.push('formalidad');

  const estampadas = items.filter((i) => i.pattern !== 'liso');
  if (estampadas.length > 2) rotas.push('estampados');
  if (estampadas.filter((i) => i.patternScale === 3).length > 1) rotas.push('estampado protagonista');

  const colores = items.flatMap(coloresDe);
  if (new Set(colores.filter((x) => x.fuerte).map((x) => x.name)).size > 1) rotas.push('dos colores fuertes');
  const rojos = colores.filter((x) => x.name === 'rojo' || x.name === 'burdeos');
  const verdes = colores.filter((x) => x.name.startsWith('verde'));
  if (rojos.length > 0 && verdes.length > 0) rotas.push('rojo con verde');
  for (const r of rojos) for (const p of colores.filter((x) => x.name === 'rosa' || x.name === 'rosa palo')) if (ciede2000(r.lab, p.lab) < 20) rotas.push('rojo con rosa cercano');

  if (ancla && !items.some((i) => i.id === ancla)) rotas.push('ancla');
  for (const f of fijas) if (!items.some((i) => i.id === f)) rotas.push(`fijada ${f}`);
  const hoy = dia(c.now);
  for (const g of items) {
    if (!['top', 'bottom', 'onepiece'].includes(g.slot) || !g.lastWorn || g.id === ancla || fijas.includes(g.id)) continue;
    if (hoy - dia(g.lastWorn) < 3) rotas.push(`uso reciente ${g.id}`);
  }
  return rotas;
}

function repartoAleatorio(rng: () => number): Reparto {
  const n = (max: number) => Math.floor(rng() * (max + 1));
  return { top: n(12), bottom: n(10), onepiece: n(5), outer: n(6), shoes: 1 + n(7), bag: n(5), acc: n(6) };
}

describe('propiedades del motor', () => {
  it('0 outfits inválidos en 1 000 armarios aleatorios (hoy, ancla y completar)', () => {
    const rng = mulberry32(2026);
    let armariosConOutfits = 0;
    let outfitsVistos = 0;
    let rojoYVerdeEnArmario = 0;
    for (let k = 0; k < 1000; k++) {
      const hoy = `2026-${String(1 + Math.floor(rng() * 12)).padStart(2, '0')}-${String(1 + Math.floor(rng() * 28)).padStart(2, '0')}`;
      const g = armarioSintetico(1000 + k, repartoAleatorio(rng), { hoy, conUso: true });
      const max = -5 + rng() * 43;
      const sinTiempo = rng() < 0.1;
      const c: EngineContext = {
        now: hoy,
        weather: sinTiempo ? null : { apparentMax: max, apparentMin: max - (2 + rng() * 10), rainProb: rng() * 100 },
        seed: k,
      };
      if (g.some((x) => x.colors.some((co) => co.name === 'rojo' || co.name === 'burdeos')) && g.some((x) => x.colors.some((co) => co.name.startsWith('verde')))) rojoYVerdeEnArmario += 1;

      const peticiones: { req: Request; ancla?: string; fijas: string[] }[] = [{ req: { mode: 'today' }, fijas: [] }];
      if (g.length > 0) {
        const a = g[Math.floor(rng() * g.length)];
        peticiones.push({ req: { mode: 'anchor', anchorId: a.id }, ancla: a.id, fijas: [a.id] });
        const parcial: Partial<Record<Slot, string>> = {};
        const f = g[Math.floor(rng() * g.length)];
        parcial[f.slot] = f.id;
        peticiones.push({ req: { mode: 'complete', partial: parcial }, fijas: [f.id] });
      }
      let hubo = false;
      for (const { req, ancla, fijas } of peticiones) {
        const r = generate(g, req, c);
        for (const o of r.outfits) {
          hubo = true;
          outfitsVistos += 1;
          const items = (Object.values(o.items) as string[]).map((id) => g.find((x) => x.id === id)!);
          const rotas = oraculo(items, c, fijas, ancla);
          expect(rotas, `armario ${k} ${req.mode} ${o.key} ${JSON.stringify(c.weather)}`).toEqual([]);
          expect(o.items.top ? !o.items.onepiece : true).toBe(true);
        }
        expect(r.outfits.length).toBeLessThanOrEqual(30);
        checkEstructura(r.outfits);
      }
      if (hubo) armariosConOutfits += 1;
    }
    // La prueba no puede ser vacía: tiene que haber outfits reales que comprobar.
    expect(armariosConOutfits).toBeGreaterThan(300);
    expect(outfitsVistos).toBeGreaterThan(3000);
    expect(rojoYVerdeEnArmario).toBeGreaterThan(50); // y aun así nunca salen juntos
  }, 180_000);
});

function checkEstructura(outfits: ScoredOutfit[]) {
  const claves = new Set<string>();
  for (const o of outfits) {
    expect(claves.has(o.key)).toBe(false);
    claves.add(o.key);
    expect(o.reason.split(/\s+/).filter(Boolean).length).toBeLessThanOrEqual(10);
    expect(Number.isFinite(o.score)).toBe(true);
  }
}
