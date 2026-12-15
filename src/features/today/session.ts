// Lógica pura de Hoy: arma el mazo con el motor y aplica cada decisión al modelo aprendido.
// Sin React ni IndexedDB, para poder probarla con Vitest.
import {
  buildDeck,
  CONFIG,
  featuresOf,
  generate,
  hashSeed,
  update,
  type Constraints,
  type Diagnostics,
  type ModelState,
  type Request,
  type ScoredOutfit,
  type SwipeLite,
  type Weather,
} from '../../engine';
import type { Closet, PG } from '../../engine/prepare';

export type Modo =
  | { tipo: 'hoy' }
  | { tipo: 'ancla'; garmentId: string }
  | { tipo: 'texto'; texto: string; constraints: Constraints; entendido: string[]; mensaje: string };

/** no = descartar · si = me gusta · hoy = me lo pongo hoy (like con peso 1,5 y un `Wear`). */
export type Decision = 'no' | 'si' | 'hoy';

/** Cartas que se ven a la vez: la de delante y dos detrás. */
export const CARTAS_VISIBLES = 3;
/** Tamaño del mazo que se mantiene por delante. */
export const TAMANO_MAZO = 10;

export function peticion(modo: Modo): Request {
  if (modo.tipo === 'ancla') return { mode: 'anchor', anchorId: modo.garmentId };
  if (modo.tipo === 'texto') return { mode: 'constraints', constraints: modo.constraints };
  return { mode: 'today' };
}

export type EntradaMazo = {
  closet: Closet;
  modo: Modo;
  /** 'AAAA-MM-DD' de hoy. */
  ahora: string;
  weather: Weather | null;
  swipes: readonly SwipeLite[];
  model: ModelState;
  /** Claves de las propuestas que ya se han visto en esta sesión. */
  vistas: ReadonlySet<string>;
  /** Cartas que no se mueven (las que ya se ven detrás de la de delante). */
  fijas?: readonly ScoredOutfit[];
  /** Claves de cartas que se conservan al principio si siguen siendo válidas con el armario y el tiempo actuales
   *  (para no cambiar la carta que la usuaria tiene delante cuando solo cambia el tiempo o el armario). */
  conservar?: readonly string[];
  total?: number;
};

export type Mazo = {
  cartas: ScoredOutfit[];
  diagnostics: Diagnostics;
  /** El motor sí tiene propuestas, pero ya se han visto todas. */
  agotado: boolean;
};

const claveModo = (m: Modo) => (m.tipo === 'ancla' ? `ancla:${m.garmentId}` : m.tipo === 'texto' ? `texto:${m.texto}` : 'hoy');

export function crearMazo(e: EntradaMazo): Mazo {
  const total = e.total ?? TAMANO_MAZO;
  const seed = hashSeed(`${e.ahora}|${claveModo(e.modo)}|${e.vistas.size}`);
  const { outfits, diagnostics } = generate(e.closet, peticion(e.modo), {
    now: e.ahora,
    weather: e.weather,
    swipes: e.swipes,
    model: e.model,
    seed,
  });
  const conservadas = (e.conservar ?? [])
    .filter((k) => !e.vistas.has(k))
    .map((k) => outfits.find((o) => o.key === k))
    .filter((o): o is ScoredOutfit => o !== undefined);
  const fijas = [...conservadas, ...(e.fijas ?? []).filter((f) => !conservadas.some((c) => c.key === f.key))];
  const excluir = new Set<string>([...e.vistas, ...fijas.map((f) => f.key)]);
  const nuevas = buildDeck(outfits, { count: Math.max(0, total - fijas.length), model: e.model, seed, exclude: excluir });
  const cartas = [...fijas, ...nuevas];
  return { cartas, diagnostics, agotado: cartas.length === 0 && outfits.length > 0 };
}

/** Prendas de una propuesta, en el orden de los huecos. */
export function prendasDe(closet: Closet, carta: ScoredOutfit): PG[] {
  const out: PG[] = [];
  for (const id of Object.values(carta.items)) {
    const pg = typeof id === 'string' ? closet.byId.get(id) : undefined;
    if (pg) out.push(pg);
  }
  return out;
}

export type Aplicada = { model: ModelState; features: string[]; liked: boolean; peso: number };

/**
 * Aplica una decisión al modelo. OJO: el motor NO aplica el peso de "me lo pongo hoy" solo
 * (NOTAS-H3): quien guarda el swipe lo pasa a `update` con `CONFIG.learn.todayWeight` (1,5).
 */
export function aplicarDecision(model: ModelState, closet: Closet, carta: ScoredOutfit, decision: Decision): Aplicada | null {
  const prendas = prendasDe(closet, carta);
  if (prendas.length === 0) return null;
  const features = featuresOf(prendas);
  const liked = decision !== 'no';
  const peso = decision === 'hoy' ? CONFIG.learn.todayWeight : 1;
  return { model: update(model, features, liked, peso), features, liked, peso };
}

/** Nombre corto de una prenda para leerla en voz alta: "camiseta blanco". */
export function nombrePrenda(pg: PG, etiquetaHueco: string): string {
  const tipo = pg.sub.trim() || etiquetaHueco;
  return `${tipo} · ${pg.colors.map((c) => c.name).join(', ')}`;
}

export function hoyISO(d: Date = new Date()): string {
  const mes = String(d.getMonth() + 1).padStart(2, '0');
  const dia = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mes}-${dia}`;
}

export function haceDias(dias: number, d: Date = new Date()): string {
  return new Date(d.getTime() - dias * 86_400_000).toISOString();
}
