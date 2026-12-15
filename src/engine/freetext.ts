// Texto libre → restricciones (PLAN §6.6). Sin IA, un parser de palabras clave en español;
// con IA (H8) el modelo devuelve el mismo esquema y se valida con `validarRestricciones`.
// Nada se ejecuta sin pasar por zod: lo que no encaja en el esquema no llega al motor.
import { z } from 'zod';
import {
  NOMBRES_COLOR,
  OCASIONES,
  PALABRAS_ABRIGO,
  PALABRAS_COLOR,
  PALABRAS_FORMALIDAD,
  TIPOS,
  canon,
} from './lexicon';
import { normalizar } from './prepare';
import { SLOTS, type Constraints, type IncludeRule } from './types';

const color = z.string().refine((c) => NOMBRES_COLOR.includes(c), { message: 'Color fuera de la paleta' });

export const restriccionesSchema = z.object({
  include: z
    .array(z.object({ slot: z.enum(SLOTS).optional(), sub: z.string().trim().min(1).max(40).optional(), color: color.optional() }))
    .max(6)
    .optional(),
  excludeColors: z.array(color).max(8).optional(),
  preferColor: color.optional(),
  formality: z.enum(['casual', 'arreglado', 'de vestir']).optional(),
  warmth: z.enum(['fresco', 'entretiempo', 'abrigo']).optional(),
  occasion: z.string().trim().min(1).max(40).optional(),
});

export type Validacion = { ok: true; constraints: Constraints } | { ok: false; error: string };

/** Valida la salida de un LLM (o cualquier JSON) contra el esquema. */
export function validarRestricciones(raw: unknown): Validacion {
  let r: ReturnType<typeof restriccionesSchema.safeParse>;
  try {
    r = restriccionesSchema.safeParse(raw);
  } catch {
    return { ok: false, error: 'raíz: no se puede leer el objeto' };
  }
  if (!r.success) return { ok: false, error: r.error.issues.map((i) => `${i.path.join('.') || 'raíz'}: ${i.message}`).join('; ') };
  return { ok: true, constraints: r.data };
}

export type ResultadoTexto = {
  /** true si hay algo que el motor pueda usar y no hay contradicciones. */
  ok: boolean;
  constraints: Constraints;
  /** Lo que se ha entendido, en palabras ("falda roja", "ocasión: cena"). */
  entendido: string[];
  /** Palabras que no encajan en nada. */
  noEntendido: string[];
  /** Explicación en español cuando hay algo que decir (vacío si todo fue bien). */
  mensaje: string;
};

const MAX_CARACTERES = 400;
const RELLENO = new Set(
  (
    'quiero querria apetece ponerme ponerlo poner pongo llevar llevo vestirme vestir hoy manana esta noche tarde ' +
    'algo con un una unos unas el la los las lo de del al en y o u e para por que me mi mis tu tus se es ser sea sean tenga lleve ' +
    'color colores tono tonos estilo look outfit conjunto ropa prenda prendas toque pero mas muy poco bastante ' +
    'favor porfa pon dame busca buscame necesito hacer ir voy tipo como quedada a'
  ).split(' '),
);
/** Solo propiedades propias: «constructor» o «toString» no son palabras del léxico. */
const propio = <T,>(obj: Record<string, T>, clave: string): T | undefined => (Object.hasOwn(obj, clave) ? obj[clave] : undefined);
const CONECTORES = new Set(['y', 'ni', 'o', ',', 'e', 'u']);
const PUENTES = new Set(['de', 'en', 'color', 'tono', 'tonos', 'un', 'una', 'unos', 'unas', 'el', 'la', 'los', 'las', 'bien']);
const NEGADORES = ['nada de', 'sin', 'evita', 'evitar', 'evitando', 'no quiero', 'no', 'ni'];

type Tok =
  | { k: 'tipo'; slot?: IncludeRule['slot']; sub: string; texto: string }
  | { k: 'color'; nombre: string; texto: string }
  | { k: 'neg'; texto: string }
  | { k: 'formalidad'; v: NonNullable<Constraints['formality']>; texto: string }
  | { k: 'abrigo'; v: NonNullable<Constraints['warmth']>; texto: string }
  | { k: 'ocasion'; v: string; formalidad: NonNullable<Constraints['formality']>; texto: string }
  | { k: 'palabra'; texto: string };

const FRASES_COLOR = new Map<string, string>(PALABRAS_COLOR.map(([f, n]) => [f, n]));
const FRASES_FORMALIDAD = Object.entries(PALABRAS_FORMALIDAD);
const FRASES_ABRIGO = Object.entries(PALABRAS_ABRIGO);

function tokenizar(texto: string): Tok[] {
  const limpio = normalizar(texto.slice(0, MAX_CARACTERES))
    .replace(/[,;]/g, ' , ')
    .replace(/[^a-z0-9ñ, ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const w = limpio ? limpio.split(' ') : [];
  const out: Tok[] = [];
  for (let i = 0; i < w.length; i++) {
    const uno = w[i];
    const dos = i + 1 < w.length ? `${w[i]} ${w[i + 1]}` : '';
    const tipoDos = (frases: [string, unknown][]) => frases.find(([f]) => f === dos);
    // Frases de dos palabras primero.
    const neg2 = NEGADORES.find((n) => n === dos);
    if (neg2) {
      out.push({ k: 'neg', texto: dos });
      i += 1;
      continue;
    }
    const col2 = dos && FRASES_COLOR.get(dos);
    if (col2) {
      out.push({ k: 'color', nombre: col2, texto: dos });
      i += 1;
      continue;
    }
    const f2 = tipoDos(FRASES_FORMALIDAD);
    if (f2) {
      out.push({ k: 'formalidad', v: f2[1] as never, texto: dos });
      i += 1;
      continue;
    }
    const a2 = tipoDos(FRASES_ABRIGO);
    if (a2) {
      out.push({ k: 'abrigo', v: a2[1] as never, texto: dos });
      i += 1;
      continue;
    }
    if (NEGADORES.includes(uno)) {
      out.push({ k: 'neg', texto: uno });
      continue;
    }
    const col1 = FRASES_COLOR.get(uno);
    if (col1) {
      out.push({ k: 'color', nombre: col1, texto: uno });
      continue;
    }
    const base = canon(uno);
    const tipo = propio(TIPOS, base);
    if (tipo) {
      out.push({ k: 'tipo', slot: tipo.slot, sub: tipo.sub, texto: uno });
      continue;
    }
    const form = propio(PALABRAS_FORMALIDAD, uno);
    if (form) {
      out.push({ k: 'formalidad', v: form, texto: uno });
      continue;
    }
    const abr = propio(PALABRAS_ABRIGO, uno);
    if (abr) {
      out.push({ k: 'abrigo', v: abr, texto: uno });
      continue;
    }
    const oc = propio(OCASIONES, uno) ?? propio(OCASIONES, uno.replace(/s$/, ''));
    if (oc) {
      out.push({ k: 'ocasion', v: oc.nombre, formalidad: oc.formalidad, texto: uno });
      continue;
    }
    out.push({ k: 'palabra', texto: uno });
  }
  return out;
}

const dedupe = <T,>(xs: T[], clave: (x: T) => string) => xs.filter((x, i) => xs.findIndex((y) => clave(y) === clave(x)) === i);

export function parsearTexto(texto: string): ResultadoTexto {
  const toks = tokenizar(typeof texto === 'string' ? texto : '');
  const incluye: IncludeRule[] = [];
  const excluidos: string[] = [];
  const entendido: string[] = [];
  const noEntendido: string[] = [];
  const usados = new Set<number>();
  let formalidad: Constraints['formality'];
  let abrigo: Constraints['warmth'];
  let ocasion: string | undefined;
  let formalidadOcasion: Constraints['formality'];
  const colores: { nombre: string; i: number }[] = [];

  // Negación: afecta a los colores/tipos que siguen unidos por «y», «ni», «o» o comas.
  const negados = new Set<number>();
  for (let i = 0; i < toks.length; i++) {
    if (toks[i].k !== 'neg') continue;
    usados.add(i);
    let j = i + 1;
    while (j < toks.length) {
      const t = toks[j];
      if (t.k === 'color' || t.k === 'tipo') {
        negados.add(j);
        j += 1;
        while (j < toks.length && (CONECTORES.has(toks[j].texto) || (toks[j].k === 'neg' && toks[j].texto === 'ni'))) {
          if (toks[j].k === 'neg') usados.add(j);
          j += 1;
        }
        continue;
      }
      if (t.k === 'palabra' && (PUENTES.has(t.texto) || RELLENO.has(t.texto)) && j - i < 3) {
        j += 1;
        continue;
      }
      break;
    }
  }

  // Tipos de prenda con su color (justo después, o antes: «rojo el vestido» no, pero «un vestido rojo» sí).
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    if (t.k !== 'tipo') continue;
    usados.add(i);
    if (negados.has(i)) {
      // «sin falda roja»: el color va con la falda, no se descarta en todo el armario.
      let j = i + 1;
      while (j < toks.length && j <= i + 4 && toks[j].k === 'palabra' && PUENTES.has(toks[j].texto)) j += 1;
      const pegado = j < toks.length && toks[j].k === 'color' && negados.has(j) ? j : -1;
      if (pegado >= 0) {
        negados.delete(pegado);
        usados.add(pegado);
      }
      noEntendido.push(`nada de ${[t.texto, pegado >= 0 ? toks[pegado].texto : ''].filter(Boolean).join(' ')}`);
      continue;
    }
    let ligado: { nombre: string; j: number } | null = null;
    for (let j = i + 1; j < toks.length && j <= i + 4; j++) {
      const s = toks[j];
      if (s.k === 'color' && !negados.has(j) && !usados.has(j)) {
        ligado = { nombre: s.nombre, j };
        break;
      }
      if (!(s.k === 'palabra' && PUENTES.has(s.texto))) break;
    }
    const regla: IncludeRule = { ...(t.slot ? { slot: t.slot } : {}), sub: t.sub };
    if (ligado) {
      regla.color = ligado.nombre;
      usados.add(ligado.j);
    }
    incluye.push(regla);
    entendido.push([t.texto, ligado ? toks[ligado.j].texto : ''].filter(Boolean).join(' '));
  }

  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    if (usados.has(i)) continue;
    if (t.k === 'color') {
      usados.add(i);
      if (negados.has(i)) {
        excluidos.push(t.nombre);
        entendido.push(`sin ${t.texto}`);
      } else colores.push({ nombre: t.nombre, i });
    } else if (t.k === 'formalidad') {
      usados.add(i);
      formalidad ??= t.v;
      entendido.push(t.texto);
    } else if (t.k === 'abrigo') {
      usados.add(i);
      abrigo ??= t.v;
      entendido.push(t.texto);
    } else if (t.k === 'ocasion') {
      usados.add(i);
      ocasion ??= t.v;
      formalidadOcasion ??= t.formalidad;
      entendido.push(`ocasión: ${t.v}`);
    }
  }

  let preferido: string | undefined;
  for (const c of colores) {
    if (!preferido) {
      preferido = c.nombre;
      entendido.push(`con ${toks[c.i].texto}`);
    } else if (c.nombre !== preferido) noEntendido.push(`${toks[c.i].texto} (solo uso un color preferido)`);
  }

  toks.forEach((t, i) => {
    if (usados.has(i) || t.k !== 'palabra') return;
    if (RELLENO.has(t.texto) || PUENTES.has(t.texto) || CONECTORES.has(t.texto) || /^\d+$/.test(t.texto)) return;
    noEntendido.push(t.texto);
  });

  const constraints: Constraints = {};
  const include = dedupe(incluye, (r) => `${r.slot}|${r.sub}|${r.color}`);
  if (include.length) constraints.include = include.slice(0, 6);
  const excludeColors = [...new Set(excluidos)];
  if (excludeColors.length) constraints.excludeColors = excludeColors;
  if (preferido) constraints.preferColor = preferido;
  const formality = formalidad ?? formalidadOcasion;
  if (formality) constraints.formality = formality;
  if (abrigo) constraints.warmth = abrigo;
  if (ocasion) constraints.occasion = ocasion;

  // Contradicciones: pedir y descartar el mismo color.
  const choque = excludeColors.find((c) => include.some((r) => r.color === c) || constraints.preferColor === c);
  if (choque) {
    return {
      ok: false,
      constraints: {},
      entendido,
      noEntendido,
      mensaje: `Pides y descartas «${choque}» a la vez. Dime cuál de las dos.`,
    };
  }

  const valido = restriccionesSchema.safeParse(constraints);
  const vacio = Object.keys(constraints).length === 0;
  if (!valido.success || vacio) {
    return {
      ok: false,
      constraints: {},
      entendido,
      noEntendido,
      mensaje: noEntendido.some((p) => p.startsWith('nada de '))
        ? 'Solo sé descartar colores («nada de rojo»), no tipos de prenda. Prueba con una prenda, un color o una ocasión.'
        : noEntendido.length
        ? `No he entendido «${noEntendido.join(' ')}». Prueba con una prenda, un color o una ocasión: «falda roja para una cena».`
        : 'Cuéntame qué te apetece: una prenda, un color o una ocasión, por ejemplo «falda roja para una cena».',
    };
  }
  return {
    ok: true,
    constraints: valido.data,
    entendido,
    noEntendido,
    mensaje: noEntendido.length ? `No he entendido «${noEntendido.join(' ')}», lo demás sí.` : '',
  };
}
