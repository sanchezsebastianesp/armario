// Motivos de una línea (PLAN §6.7): plantillas según la regla que más destaca en el outfit.
// Siempre ≤ 10 palabras. Sin IA el motivo es la plantilla; con IA (H8) se puede reescribir.
import { CONFIG } from './config';
import { fitOf } from './outfit';
import type { PG } from './prepare';
import type { Env } from './rules';
import type { Scored } from './score';
import type { ReasonKind } from './types';

export function contarPalabras(texto: string): number {
  return texto.split(/\s+/).filter(Boolean).length;
}

const MASCULINAS_EN_A = new Set(['pijama', 'mapa', 'dia', 'sistema', 'problema', 'tema']);

/** "esta falda", "estos vaqueros"… según la primera palabra del tipo (el sustantivo). */
export function demostrativo(sub: string): string {
  const cabeza = sub.trim().toLowerCase().split(/\s+/)[0]?.normalize('NFD').replace(/[\u0300-\u036f]/g, '') ?? '';
  if (!cabeza) return 'esta prenda';
  const plural = cabeza.endsWith('s');
  const singular = plural ? cabeza.replace(/(es|s)$/, '') : cabeza;
  const femenino = /a$/.test(plural ? cabeza.slice(0, -1) : cabeza) && !MASCULINAS_EN_A.has(singular);
  if (plural) return femenino ? 'estas' : 'estos';
  return femenino ? 'esta' : 'este';
}

/** Tipo corto para el motivo: como mucho 2 palabras y 24 caracteres, sin saltos de línea. */
export function tipoCorto(pg: PG): string {
  const limpio = pg.sub.replace(/\s+/g, ' ').trim().toLowerCase();
  if (!limpio) return 'prenda';
  return limpio.split(' ').slice(0, 2).join(' ').slice(0, 24).trim() || 'prenda';
}

function mismaPrenda(pg: PG): string {
  const t = tipoCorto(pg);
  return t === 'prenda' ? 'esta prenda' : `${demostrativo(pg.sub)} ${t}`;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const corto = (nombre: string) => (nombre === 'azul marino' ? 'marino' : nombre);

type Candidato = { kind: ReasonKind; fuerza: number; texto: string };

export type MotivoOpts = { anchor?: PG | null };

export function motivo(items: readonly PG[], scored: Scored, env: Env, opts: MotivoOpts = {}): { text: string; kind: ReasonKind } {
  const fit = fitOf(items);
  const { color, parts } = scored;
  const c: Candidato[] = [];

  if (color.chromatic.length === 1 && color.redAccent) {
    c.push({ kind: 'redAccent', fuerza: 0.95, texto: `Neutros con un toque de ${color.chromatic[0].name}` });
  }
  if (color.trio) {
    c.push({ kind: 'classicTrio', fuerza: 0.97, texto: `${cap(corto(color.trio[0]))}, ${corto(color.trio[1])} y ${corto(color.trio[2])}: clásico` });
  }
  if (color.chromatic.length === 2 && color.sameTemperature) {
    const frio = color.chromatic[0].temperature === 'frío';
    c.push({
      kind: frio ? 'coolTogether' : 'warmTogether',
      fuerza: 0.8,
      texto: frio ? 'Colores fríos juntos, sin contraste' : 'Colores cálidos juntos, sin contraste',
    });
  }
  const nombres = new Set(items.filter((i) => i.slot !== 'acc').map((i) => i.main.name));
  const mismoGrupo = nombres.size <= 2 && [...nombres].every((n) => n === [...nombres][0] || CONFIG.toneGroups.some((g) => g.includes(n) && [...nombres].every((m) => g.includes(m))));
  if (mismoGrupo && new Set(items.map((i) => i.texture)).size >= 2 && color.chromatic.length <= 1) {
    c.push({ kind: 'sameTone', fuerza: 0.7, texto: 'Mismo tono, distintas texturas' });
  }
  if (parts.silhouette >= CONFIG.silhouette.opposite && fit.top && fit.bottom) {
    const apretadoArriba = fit.top.volume === 'ajustado';
    c.push({ kind: 'silhouette', fuerza: 0.65, texto: apretadoArriba ? 'Ajustado arriba, holgado abajo' : 'Holgado arriba, ajustado abajo' });
  }

  const w = env.weather;
  if (w) {
    const ref = (w.apparentMax + w.apparentMin) / 2;
    const grados = Math.round(ref);
    if (ref <= 10 && parts.weather >= 0.7) c.push({ kind: 'coldWeather', fuerza: 0.85, texto: `Abrigado para ${grados} °C` });
    if (ref >= 27 && parts.weather >= 0.7) c.push({ kind: 'hotWeather', fuerza: 0.8, texto: `Fresquito para ${grados} °C` });
    if ((w.rainProb ?? 0) >= CONFIG.weather.rainProbMin && fit.outer?.tags.some((t) => t.toLowerCase() === CONFIG.weather.rainTag)) {
      c.push({ kind: 'rain', fuerza: 0.92, texto: 'Impermeable por si llueve' });
    }
  }

  let masDias: PG | null = null;
  let masDiasN = -1;
  let sinEstrenar: PG | null = null;
  for (const it of items) {
    if (it.slot === 'shoes' || it.slot === 'bag' || it.slot === 'acc') continue;
    const ds = env.ds[it.idx];
    if (Number.isFinite(ds) && ds >= CONFIG.longUnwornDays && ds > masDiasN) {
      masDias = it;
      masDiasN = ds;
    }
    if (!Number.isFinite(ds) && it.wears === 0 && !sinEstrenar) sinEstrenar = it;
  }
  if (masDias) c.push({ kind: 'longUnworn', fuerza: 0.75, texto: `Hace días que no te pones ${mismaPrenda(masDias)}` });
  if (sinEstrenar) c.push({ kind: 'neverWorn', fuerza: 0.55, texto: `Todavía no has estrenado ${mismaPrenda(sinEstrenar)}` });

  if (parts.learned >= 0.75 && parts.learned !== CONFIG.learn.coldStartValue) {
    c.push({ kind: 'learned', fuerza: 0.6, texto: 'Se parece a lo que te ha gustado' });
  }
  if (color.chromatic.length === 0) c.push({ kind: 'neutrals', fuerza: 0.5, texto: 'Neutros que combinan sin esfuerzo' });
  if (opts.anchor) c.push({ kind: 'anchor', fuerza: 0.3, texto: `Con ${mismaPrenda(opts.anchor)} de protagonista` });
  c.push({ kind: 'balanced', fuerza: 0.1, texto: 'Combinación equilibrada y fácil de llevar' });

  // Gana el motivo más llamativo; a igualdad, el que aparece antes en la lista.
  c.sort((a, b) => b.fuerza - a.fuerza);
  const elegido = c[0];
  const texto = contarPalabras(elegido.texto) > CONFIG.maxReasonWords ? 'Combinación equilibrada y fácil de llevar' : elegido.texto;
  return { text: texto, kind: texto === elegido.texto ? elegido.kind : 'balanced' };
}
