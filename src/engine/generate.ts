// Generación de outfits (PLAN §6.5): núcleo base + completado voraz + top-K con diversidad.
//   1. Núcleo: top×bottom×shoes y onepiece×shoes que cumplen las reglas duras que solo pueden
//      empeorar al añadir prendas; se ordenan por puntuación y se completan los 200 mejores.
//   2. Completar: abrigo (si hace falta o mejora), bolso y accesorio (solo si suman más de 0,02).
//   3. Top-K = 30: una prenda principal sale como mucho en 2 outfits (salvo ancla, fijadas o
//      huecos con una sola opción). Se descartan los outfits con dislike de los últimos 30 días.
// Es determinista: mismos datos y misma semilla, mismo resultado.
import { CONFIG, resolveTemperature } from './config';
import { colorMatcher, expandirColor, mismoTipo } from './lexicon';
import { makeLearned, isColdStart } from './learn';
import { itemsToIds, outfitKey } from './outfit';
import { prepararArmario, isMainSlot, type Closet, type PG } from './prepare';
import { motivo } from './explain';
import {
  coldBroken,
  firstMonotonicBroken,
  firstViolation,
  itemRule,
  outerRequiredBroken,
  violations,
  type Env,
} from './rules';
import { metaOf, scoreItems } from './score';
import { parseDay, seasonOf } from './time';
import {
  SLOTS,
  type Diagnostics,
  type EngineContext,
  type EngineGarment,
  type GenerateResult,
  type IncludeRule,
  type Request,
  type RuleCode,
  type ScoredOutfit,
  type Slot,
  type Weather,
} from './types';

const OPTIONALES = ['outer', 'bag', 'acc'] as const;
/** Tope de combinaciones base que se evalúan (protege la interfaz si el armario es enorme). */
const MAX_NUCLEOS = 60_000;

const ETIQUETAS: Record<Slot, string> = {
  top: 'una prenda de arriba',
  bottom: 'una prenda de abajo',
  onepiece: 'un vestido o mono',
  outer: 'un abrigo',
  shoes: 'calzado',
  bag: 'un bolso',
  acc: 'un accesorio',
};

const NOMBRES_HUECO: Record<Slot, string> = {
  top: 'arriba',
  bottom: 'abajo',
  onepiece: 'vestido o mono',
  outer: 'abrigo',
  shoes: 'calzado',
  bag: 'bolso',
  acc: 'accesorio',
};

const FRASES_PRENDA: Partial<Record<RuleCode, string>> = {
  season: 'no son de esta temporada',
  recent: 'las has usado hace menos de 3 días',
  excludedColor: 'llevan colores que has descartado',
};

const FRASES_REGLA: Partial<Record<RuleCode, string>> = {
  season: 'la temporada deja fuera muchas prendas',
  recent: 'has usado casi todo hace menos de 3 días',
  excludedColor: 'has descartado colores que llevan casi todas las prendas',
  formality: 'las prendas se alejan demasiado en formalidad',
  patternScale: 'solo cabe un estampado protagonista',
  patternCount: 'hay demasiados estampados',
  strongColors: 'hay demasiados colores fuertes a la vez',
  redGreen: 'rojo y verde no combinan',
  redPink: 'el rojo y el rosa se parecen demasiado',
  outerRequired: 'hace falta un abrigo que encaje',
  outerTooWarm: 'con este calor sobra un abrigo gordo',
  cold: 'para este frío faltan prendas que abriguen',
  include: 'ninguna combinación incluye lo que pides',
  formalityBand: 'nada tiene la formalidad pedida',
  warmthBand: 'nada tiene el abrigo pedido',
};

function sanitizeWeather(w: Weather | null | undefined): Weather | null {
  if (!w || !Number.isFinite(w.apparentMax) || !Number.isFinite(w.apparentMin)) return null;
  const rain = typeof w.rainProb === 'number' && Number.isFinite(w.rainProb) ? w.rainProb : undefined;
  return {
    apparentMax: Math.max(w.apparentMax, w.apparentMin),
    apparentMin: Math.min(w.apparentMax, w.apparentMin),
    rainProb: rain,
  };
}

function includeMatcher(rule: IncludeRule): ((pg: PG) => boolean) | null {
  const sub = rule.sub?.trim();
  const color = rule.color?.trim();
  if (!rule.slot && !sub && !color) return null;
  const porColor = color ? colorMatcher(color) : null;
  return (pg) => (!rule.slot || pg.slot === rule.slot) && (!sub || mismoTipo(pg.sub, sub)) && (!porColor || porColor(pg));
}

export function describirRegla(rule: IncludeRule): string {
  return [rule.sub ?? (rule.slot ? ETIQUETAS[rule.slot].replace(/^(un|una) /, '') : ''), rule.color].filter(Boolean).join(' ') || 'esa prenda';
}

export type Setup = {
  env: Env;
  anchor: PG | null;
  pinnedBySlot: Partial<Record<Slot, PG>>;
  slotFilters: Partial<Record<Slot, ((pg: PG) => boolean)[]>>;
  rules: { rule: IncludeRule; match: (pg: PG) => boolean }[];
  disliked: Set<string>;
  error?: string;
};

function buildSetup(closet: Closet, request: Request, ctx: EngineContext): Setup {
  const nowDay = parseDay(ctx.now);
  if (nowDay === null) throw new RangeError(`ctx.now debe ser una fecha AAAA-MM-DD, no «${String(ctx.now)}»`);
  const season = ctx.season ?? seasonOf(ctx.now);
  const ds = closet.all.map((pg) => (pg.lastWornDay === null ? Infinity : Math.max(0, nowDay - pg.lastWornDay)));

  const pinnedBySlot: Partial<Record<Slot, PG>> = {};
  const pinned = new Set<string>();
  let anchor: PG | null = null;
  let error: string | undefined;
  const rules: Setup['rules'] = [];
  const excluded = new Set<string>();
  let prefer: Env['prefer'] = null;
  let formalityBand: Env['formalityBand'] = null;
  let warmthBand: Env['warmthBand'] = null;

  if (request.mode === 'anchor') {
    anchor = closet.byId.get(request.anchorId) ?? null;
    if (!anchor) error = 'No encuentro la prenda que quieres llevar.';
    else {
      pinnedBySlot[anchor.slot] = anchor;
      pinned.add(anchor.id);
    }
  } else if (request.mode === 'complete') {
    for (const [slot, id] of Object.entries(request.partial) as [Slot, string | undefined][]) {
      if (!id) continue;
      const pg = closet.byId.get(id);
      if (!pg || pg.slot !== slot) {
        error = 'Una de las prendas que has elegido ya no está en el armario.';
        continue;
      }
      pinnedBySlot[slot] = pg;
      pinned.add(pg.id);
    }
  } else if (request.mode === 'constraints') {
    const c = request.constraints;
    for (const rule of c.include ?? []) {
      const match = includeMatcher(rule);
      if (match) rules.push({ rule, match });
    }
    for (const name of c.excludeColors ?? []) for (const n of expandirColor(name)) excluded.add(n);
    if (c.preferColor) {
      const nombres = expandirColor(c.preferColor);
      prefer = (pg) => nombres.includes(pg.main.name);
    }
    formalityBand = c.formality ?? null;
    warmthBand = c.warmth ?? null;
  }

  if (pinnedBySlot.onepiece && (pinnedBySlot.top || pinnedBySlot.bottom)) {
    error = 'Un vestido o mono no se combina con prenda de arriba o de abajo.';
  }

  const slotFilters: Setup['slotFilters'] = {};
  for (const { rule, match } of rules) {
    if (rule.slot) (slotFilters[rule.slot] ??= []).push(match);
  }

  const swipes = ctx.swipes ?? [];
  const disliked = new Set<string>();
  for (const s of swipes) {
    if (!s || typeof s !== 'object') continue;
    const day = parseDay(s.at);
    if (!s.liked && day !== null && nowDay - day >= 0 && nowDay - day < CONFIG.learn.dislikeDays) disliked.add(s.outfitKey);
  }

  const env: Env = {
    closet,
    season,
    weather: sanitizeWeather(ctx.weather),
    temp: resolveTemperature(ctx.temperature),
    nowDay,
    ds,
    pinned,
    anchorId: anchor?.id ?? null,
    excluded,
    includes: rules.map((r) => r.match),
    formalityBand,
    warmthBand,
    prefer,
    learned: makeLearned(ctx.model),
  };
  return { env, anchor, pinnedBySlot, slotFilters, rules, disliked, error };
}

export type Core = { items: PG[]; score: number; key: string };
export type Done = { items: PG[]; scored: ReturnType<typeof scoreItems>; key: string };

function emptyCandidates(): Record<Slot, PG[]> {
  return Object.fromEntries(SLOTS.map((s) => [s, [] as PG[]])) as Record<Slot, PG[]>;
}

/** Resultado intermedio: todo lo que sale del núcleo y el completado, antes del top-K. */
export type Exploracion = {
  done: Done[];
  cand: Record<Slot, PG[]>;
  env: Env;
  setup: Setup;
  diag: Diagnostics;
  /** Mensaje si no se pudo ni empezar (ancla desconocida, armario vacío…). */
  abortado: boolean;
  /** Prendas descartadas por regla y hueco (para explicar un resultado vacío). */
  descartadas: Record<Slot, Partial<Record<RuleCode, number>>>;
  /** Núcleos ordenados por nota, el índice del primero sin probar y cómo completar uno. */
  cores: Core[];
  siguiente: number;
  intentar: (core: Core) => Done | null;
};

export function explorar(
  input: readonly EngineGarment[] | Closet,
  request: Request,
  ctx: EngineContext,
  limiteNucleos: number = CONFIG.generate.core,
): Exploracion {
  const closet = Array.isArray(input) ? prepararArmario(input as readonly EngineGarment[]) : (input as Closet);
  const setup = buildSetup(closet, request, ctx);
  const { env } = setup;
  const blockedBy: Partial<Record<RuleCode, number>> = {};
  const bump = (code: RuleCode, n = 1) => {
    blockedBy[code] = (blockedBy[code] ?? 0) + n;
  };

  const cand = emptyCandidates();
  const descartadas = Object.fromEntries(SLOTS.map((sl) => [sl, {} as Partial<Record<RuleCode, number>>])) as Record<Slot, Partial<Record<RuleCode, number>>>;
  const diag: Diagnostics = {
    garmentCount: closet.all.length,
    candidates: Object.fromEntries(SLOTS.map((s) => [s, 0])) as Record<Slot, number>,
    coreCount: 0,
    completed: 0,
    blockedBy,
    coldStart: isColdStart(ctx.model),
    noWeather: env.weather === null,
    messages: [],
  };
  const fail = (...messages: string[]): Exploracion => {
    diag.messages.push(...messages);
    return { done: [], cand, env, setup, diag, abortado: true, descartadas, cores: [], siguiente: 0, intentar: () => null };
  };

  if (setup.error) return fail(setup.error);
  if (closet.all.length === 0) return fail('Tu armario está vacío: añade prendas para recibir propuestas.');

  // Candidatas por hueco: reglas por prenda y, con texto libre, filtros por hueco.
  for (const slot of SLOTS) {
    const fijada = setup.pinnedBySlot[slot];
    const lista = fijada ? [fijada] : closet.bySlot[slot];
    for (const pg of lista) {
      const r = itemRule(pg, env);
      if (r) {
        bump(r);
        descartadas[slot][r] = (descartadas[slot][r] ?? 0) + 1;
        continue;
      }
      if (setup.slotFilters[slot]?.some((match) => !match(pg))) continue;
      cand[slot].push(pg);
    }
    diag.candidates[slot] = cand[slot].length;
  }
  if (request.mode === 'anchor' && setup.anchor && !cand[setup.anchor.slot].length) {
    return fail('Esa prenda no encaja con la temporada de hoy.');
  }
  if (request.mode === 'complete') {
    for (const pg of Object.values(setup.pinnedBySlot)) {
      if (pg && !cand[pg.slot].length) return fail('Alguna de las prendas elegidas no encaja con la temporada.');
    }
    const fijas = Object.values(setup.pinnedBySlot).filter((p): p is PG => !!p);
    const roto = firstMonotonicBroken(fijas, env);
    if (roto) return fail(`Las prendas que has elegido no combinan: ${FRASES_REGLA[roto] ?? 'rompen una regla de estilo'}.`);
  }

  const extras = OPTIONALES.map((s) => setup.pinnedBySlot[s]).filter((p): p is PG => !!p);
  const dosPiezas = !setup.pinnedBySlot.onepiece;
  const unaPieza = !setup.pinnedBySlot.top && !setup.pinnedBySlot.bottom;

  // 1. Núcleo.
  const cores: Core[] = [];
  const idsKey = (items: PG[]) => outfitKey(items.map((i) => i.id));
  const push = (items: PG[]) => {
    const r = firstMonotonicBroken(items, env);
    if (r) {
      bump(r);
      return;
    }
    cores.push({ items, score: scoreItems(items, env).score, key: idsKey(items) });
  };
  if (dosPiezas) {
    outerLoop: for (const top of cand.top) {
      for (const bottom of cand.bottom) {
        const par = [top, bottom, ...extras];
        const r = firstMonotonicBroken(par, env);
        if (r) {
          bump(r, Math.max(1, cand.shoes.length));
          continue;
        }
        for (const shoes of cand.shoes) {
          if (cores.length >= MAX_NUCLEOS) break outerLoop;
          push([top, bottom, shoes, ...extras]);
        }
      }
    }
  }
  if (unaPieza) {
    for (const op of cand.onepiece) {
      for (const shoes of cand.shoes) {
        if (cores.length >= MAX_NUCLEOS) break;
        push([op, shoes, ...extras]);
      }
    }
  }
  diag.coreCount = cores.length;
  cores.sort((a, b) => b.score - a.score || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));

  // 2. Completar los mejores núcleos.
  const rellenar = request.mode === 'complete' && request.fill !== false;
  const intentar = (core: Core): Done | null => {
    const hecho = completar(core.items, cand, env, bump, rellenar);
    if (!hecho) return null;
    if (setup.disliked.has(hecho.key)) {
      bump('disliked');
      return null;
    }
    return hecho;
  };
  const done: Done[] = [];
  let siguiente = 0;
  while (siguiente < cores.length && done.length < limiteNucleos) {
    const hecho = intentar(cores[siguiente]);
    siguiente += 1;
    if (hecho) done.push(hecho);
  }
  diag.completed = done.length;
  done.sort((a, b) => b.scored.score - a.scored.score || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  return { done, cand, env, setup, diag, abortado: false, descartadas, cores, siguiente, intentar };
}

/** Top-K con diversidad: una prenda principal sale como mucho 2 veces (salvo fijadas y huecos con una sola opción). */
function idsLibres(cand: Record<Slot, PG[]>, env: Env): Set<string> {
  const libres = new Set<string>(env.pinned);
  for (const slot of ['top', 'bottom', 'onepiece'] as const) if (cand[slot].length === 1) libres.add(cand[slot][0].id);
  return libres;
}

function diversificar(done: readonly Done[], cand: Record<Slot, PG[]>, env: Env): Done[] {
  const libres = idsLibres(cand, env);
  const usos = new Map<string, number>();
  const elegidos: Done[] = [];
  for (const d of done) {
    if (elegidos.length >= CONFIG.generate.topK) break;
    const principales = d.items.filter((i) => isMainSlot(i.slot) && !libres.has(i.id));
    if (principales.some((i) => (usos.get(i.id) ?? 0) >= CONFIG.generate.maxPerMainGarment)) continue;
    for (const i of principales) usos.set(i.id, (usos.get(i.id) ?? 0) + 1);
    elegidos.push(d);
  }
  return elegidos;
}

export function generate(input: readonly EngineGarment[] | Closet, request: Request, ctx: EngineContext): GenerateResult {
  const closet = Array.isArray(input) ? prepararArmario(input as readonly EngineGarment[]) : (input as Closet);

  // Se completan los 200 mejores núcleos. Si la diversidad (2 usos por prenda principal) deja menos
  // de 30 outfits, se siguen probando núcleos en orden de nota, saltando los que ya no caben.
  const ex = explorar(closet, request, ctx);
  if (ex.abortado) return { outfits: [], diagnostics: ex.diag };
  const elegidos = diversificar(ex.done, ex.cand, ex.env);
  if (elegidos.length < CONFIG.generate.topK) {
    const libres = idsLibres(ex.cand, ex.env);
    const usos = new Map<string, number>();
    const cuenta = (items: readonly PG[]) => {
      for (const i of items) if (isMainSlot(i.slot) && !libres.has(i.id)) usos.set(i.id, (usos.get(i.id) ?? 0) + 1);
    };
    for (const d of elegidos) cuenta(d.items);
    const hayHueco = (items: readonly PG[]) => items.every((i) => !isMainSlot(i.slot) || libres.has(i.id) || (usos.get(i.id) ?? 0) < CONFIG.generate.maxPerMainGarment);
    for (let k = ex.siguiente; k < ex.cores.length && elegidos.length < CONFIG.generate.topK; k++) {
      if (!hayHueco(ex.cores[k].items)) continue;
      const hecho = ex.intentar(ex.cores[k]);
      if (!hecho || !hayHueco(hecho.items)) continue;
      cuenta(hecho.items);
      elegidos.push(hecho);
    }
    elegidos.sort((a, b) => b.scored.score - a.scored.score || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  }
  const { cand, env, setup, diag, descartadas } = ex;

  const outfits: ScoredOutfit[] = elegidos.map((d) => {
    const { text, kind } = motivo(d.items, d.scored, env, { anchor: setup.anchor });
    return {
      key: d.key,
      items: itemsToIds(d.items),
      score: d.scored.score,
      parts: d.scored.parts,
      p: d.scored.parts.learned,
      reason: text,
      reasonKind: kind,
      colorNames: d.scored.color.names,
      meta: metaOf(d.scored.color),
    };
  });

  if (outfits.length === 0) diag.messages.push(...explicarVacio(closet, cand, env, setup, diag.blockedBy, descartadas));
  return { outfits, diagnostics: diag };
}

/** Añade abrigo, bolso y accesorio a un núcleo. null si no hay forma de cumplir las reglas. */
function completar(
  core: PG[],
  cand: Record<Slot, PG[]>,
  env: Env,
  bump: (code: RuleCode, n?: number) => void,
  rellenar: boolean,
): Done | null {
  const items = [...core];
  let actual = scoreItems(items, env);

  // Lo que pide el texto y el núcleo aún no tiene lo tiene que aportar un hueco opcional.
  const asignadas: Record<(typeof OPTIONALES)[number], ((pg: PG) => boolean)[]> = { outer: [], bag: [], acc: [] };
  for (const match of env.includes) {
    if (items.some(match)) continue;
    const hueco = OPTIONALES.find((s) => !items.some((i) => i.slot === s) && cand[s].some(match));
    if (!hueco) {
      bump('include');
      return null;
    }
    asignadas[hueco].push(match);
  }

  for (const slot of OPTIONALES) {
    if (items.some((i) => i.slot === slot)) continue;
    const pedidas = asignadas[slot];
    const hayQueAnadir = pedidas.length > 0 || (slot === 'outer' && (outerRequiredBroken(items, env) || coldBroken(items, env)));
    let mejor: { pg: PG; scored: typeof actual } | null = null;
    for (const pg of cand[slot]) {
      if (pedidas.some((m) => !m(pg))) continue;
      const prueba = [...items, pg];
      const r = firstMonotonicBroken(prueba, env);
      if (r) {
        bump(r);
        continue;
      }
      if (slot === 'outer' && coldBroken(prueba, env)) {
        bump('cold');
        continue;
      }
      const scored = scoreItems(prueba, env);
      if (!mejor || scored.score > mejor.scored.score) mejor = { pg, scored };
    }
    if (!mejor) {
      if (hayQueAnadir) {
        bump(slot === 'outer' && pedidas.length === 0 ? 'outerRequired' : 'include');
        return null;
      }
      continue;
    }
    const ganancia = mejor.scored.score - actual.score;
    // Completar el constructor rellena bolso y accesorio vacíos aunque no sumen; el abrigo solo si mejora.
    const umbral = slot === 'outer' ? 0 : rellenar ? -Infinity : CONFIG.generate.optionalMinGain;
    if (hayQueAnadir || ganancia > umbral) {
      items.push(mejor.pg);
      actual = mejor.scored;
    }
  }

  const roto = firstViolation(items, env);
  if (roto) {
    bump(roto);
    return null;
  }
  return { items, scored: actual, key: outfitKey(items.map((i) => i.id)) };
}

function explicarVacio(
  closet: Closet,
  cand: Record<Slot, PG[]>,
  env: Env,
  setup: Setup,
  blockedBy: Partial<Record<RuleCode, number>>,
  descartadas: Record<Slot, Partial<Record<RuleCode, number>>>,
): string[] {
  const msgs: string[] = [];
  for (const { rule, match } of setup.rules) {
    if (!closet.all.some(match)) msgs.push(`No tienes ninguna prenda que encaje con «${describirRegla(rule)}».`);
  }
  if (msgs.length) return msgs;

  const falta = (slot: Slot) => {
    if (closet.bySlot[slot].length === 0) return `Te falta ${ETIQUETAS[slot]} en el armario.`;
    const [codigo] = (Object.entries(descartadas[slot]) as [RuleCode, number][]).sort((a, b) => b[1] - a[1])[0] ?? [];
    const porque = codigo ? FRASES_PRENDA[codigo] : undefined;
    return `Ninguna prenda de ${NOMBRES_HUECO[slot]} encaja hoy${porque ? `: ${porque}` : ''}.`;
  };
  if (cand.shoes.length === 0) msgs.push(falta('shoes'));
  if (cand.onepiece.length === 0 && (cand.top.length === 0 || cand.bottom.length === 0)) {
    if (cand.top.length === 0) msgs.push(falta('top'));
    if (cand.bottom.length === 0) msgs.push(falta('bottom'));
  }
  if (msgs.length) return msgs;

  const w = env.weather;
  if (w && w.apparentMax < env.temp.outerRequiredBelow && cand.outer.length === 0) {
    return [closet.bySlot.outer.length === 0 ? 'Hace frío y no tienes ningún abrigo.' : 'Hace frío y ningún abrigo encaja con lo demás.'];
  }
  const peor = (Object.entries(blockedBy) as [RuleCode, number][])
    .filter(([code]) => FRASES_REGLA[code])
    .sort((a, b) => b[1] - a[1])[0];
  if (peor) return [`No hay combinaciones: ${FRASES_REGLA[peor[0]]}.`];
  return ['No encuentro combinaciones que cumplan las reglas de estilo.'];
}

// ---- comprobar un outfit hecho a mano --------------------------------------------------------

export type Validacion = { valid: boolean; violations: RuleCode[] };

/**
 * Comprueba un outfit ya montado (por ejemplo, el del constructor) contra las reglas duras.
 * Por defecto no aplica el uso reciente: quien monta el outfit a mano decide qué se pone.
 */
export function validateOutfit(
  input: readonly EngineGarment[] | Closet,
  ids: readonly string[],
  ctx: EngineContext,
  opts: { recent?: boolean } = {},
): Validacion {
  const closet = Array.isArray(input) ? prepararArmario(input as readonly EngineGarment[]) : (input as Closet);
  const { env } = buildSetup(closet, { mode: 'today' }, ctx);
  const items = ids.map((id) => closet.byId.get(id)).filter((p): p is PG => !!p);
  if (items.length !== ids.length) return { valid: false, violations: ['base'] };
  const envOutfit: Env = opts.recent ? env : { ...env, pinned: new Set(ids) };
  const out = violations(items, envOutfit);
  return { valid: out.length === 0, violations: out };
}

