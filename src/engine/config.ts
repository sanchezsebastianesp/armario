// Todos los umbrales y pesos del motor (PLAN §6). Ajustes > Avanzado solo edita `temperature`.
// Para afinar el gusto tras H4 se cambia aquí, sin tocar la lógica.
import type { Season, Slot, TemperatureThresholds, Term } from './types';

/** Pesos de la puntuación blanda. Suman 1. */
export const W: Readonly<Record<Term, number>> = {
  color: 0.3,
  formality: 0.15,
  silhouette: 0.12,
  texture: 0.08,
  weather: 0.1,
  novelty: 0.1,
  learned: 0.15,
};

export const DEFAULT_TEMPERATURE: Readonly<TemperatureThresholds> = {
  outerRequiredBelow: 15,
  outerLightFrom: 20,
  coldBelow: 10,
};

export const CONFIG = {
  /** Abrigo ligero: con calor solo se admite un abrigo de warmth igual o menor. */
  lightOuterMaxWarmth: 2,
  /** Con frío (aparente mínima bajo `coldBelow`): warmth(top|vestido) + warmth(abrigo) ≥ esto. */
  coldMinWarmthSum: 5,

  /** Diferencia máxima de formalidad entre la pieza más y la menos formal (sin accesorio). */
  maxFormalityGap: 2,

  /** Estampados: como mucho 1 protagonista (escala 3) y 2 no lisas. */
  maxProtagonistPatterns: 1,
  maxPatterned: 2,

  color: {
    /** Cromático "fuerte": no neutro y con C* mayor que esto. */
    strongChroma: 35,
    /** Un color cuenta como parte de la prenda a partir de esta cuota de área. */
    significantShare: 0.15,
    /** Rojo con un rosa a menos de esto (ΔE00) está prohibido. */
    redPinkDeltaE: 20,
    /** Neutro: familia neutro en la paleta o C* menor que esto. */
    neutralChroma: 12,
    /** Nombres de la familia roja y verde para la prohibición rojo+verde (cualquier tono). */
    reds: ['rojo', 'burdeos'] as readonly string[],
    greens: ['verde salvia', 'verde oliva', 'verde botella'] as readonly string[],
    pinks: ['rosa', 'rosa palo'] as readonly string[],
    /** Rojo "de acento": sube la puntuación a 1,0 con el resto neutros. */
    accents: ['rojo', 'burdeos'] as readonly string[],
    neutralsOnlyBase: 0.75,
    contrastDeltaL: 25,
    contrastBonus: 0.15,
    oneChromatic: 0.9,
    oneChromaticAccent: 1.0,
    threeOrMoreChromatic: 0.2,
    harmonyCenter: 25,
    harmonyWidth: 30,
    sameTemperatureBonus: 0.2,
    classicTrioBonus: 0.1,
    /** Par cromático que una persona con protanopia/deuteranopia confunde pero otras ven distinto. */
    confusablePenalty: 0.85,
    /** Confundible: ΔE00 normal ≥ confusableNormalMin pero, simulando protanopia o deuteranopia, < confusableSimMax. */
    confusableNormalMin: 20,
    confusableSimMax: 10,
    /** Pareja calzado + bolso del mismo grupo de tono. */
    shoeBagBonus: 0.05,
    fit6030Floor: 0.7,
    harmonicPairMin: 0.6,
    /** Reparto de área por hueco para el ajuste 60-30-10 (calzado, bolso y accesorio se reparten 0,1). */
    areaShare: { top: 0.4, onepiece: 0.4, bottom: 0.3, outer: 0.2, shoes: 0.1, bag: 0.1, acc: 0.1 } as Record<Slot, number>,
    target6030: [0.6, 0.3, 0.1] as readonly number[],
  },

  /** Tríos clásicos (nombres de la paleta). */
  classicTrios: [
    ['azul marino', 'blanco', 'rojo'],
    ['denim', 'blanco', 'camel'],
    ['negro', 'gris', 'burdeos'],
  ] as readonly (readonly string[])[],

  /** Grupos de tono para "calzado y bolso a juego" (cuero con cuero). */
  toneGroups: [
    ['beige', 'arena', 'camel', 'marrón'],
    ['negro', 'gris marengo', 'azul marino'],
    ['blanco', 'crudo', 'gris claro'],
    ['denim', 'denim claro'],
  ] as readonly (readonly string[])[],

  silhouette: { opposite: 1, regularWithAny: 0.7, bothLoose: 0.3, bothTight: 0.6, onepieceAlone: 0.7 },
  texture: { one: 0.7, two: 1, threeOrMore: 0.5 },

  weather: {
    /** Temperatura aparente (°C) → warmth total ideal. Interpolación lineal, extremos fijos. */
    idealTable: [
      [-5, 14],
      [0, 13],
      [5, 11.5],
      [10, 10],
      [15, 8],
      [20, 6],
      [25, 4.5],
      [30, 3.2],
      [35, 3],
    ] as readonly (readonly [number, number])[],
    sigma: 1.6,
    /** Un vestido o mono cuenta como `2·warmth + onepieceOffset` (cubre arriba y abajo). */
    onepieceFactor: 2,
    onepieceOffset: 0.5,
    rainProbMin: 50,
    rainTag: 'impermeable',
    rainBonus: 0.25,
    /** Sin datos del tiempo el término vale esto. */
    unknown: 0.5,
  },

  novelty: {
    /** `1 - exp(-días/tau)` por prenda. */
    tauDays: 5,
    /** Bonus (≤) de rotación para prendas con pocos usos: `rotationBonus · media(1/(1+wears))`. */
    rotationBonus: 0.2,
  },

  /** Prendas principales usadas hace menos de estos días quedan fuera (salvo ancla o fijadas). */
  recentDays: 3,

  learn: {
    learningRate: 0.1,
    l2: 0.01,
    todayWeight: 1.5,
    coldStartSwipes: 15,
    coldStartValue: 0.5,
    epsilon: 0.15,
    maxWeight: 6,
    dislikeDays: 30,
  },

  generate: {
    core: 200,
    topK: 30,
    /** Una misma prenda principal aparece como mucho en tantos outfits del top-K. */
    maxPerMainGarment: 2,
    optionalMinGain: 0.02,
    preferColorBonus: 0.08,
  },

  deck: {
    /** Tamaño de la tanda sobre la que se exige diversidad en el arranque en frío. */
    batch: 10,
  },

  /** Bandas para formalidad y abrigo pedidas por texto libre. */
  bands: {
    /** Media de formalidad (sin accesorio): casual ≤ 2,5 · arreglado ≤ 4 · de vestir > 4. */
    casualMax: 2.5,
    arregladoMax: 4,
    /** Warmth total (el mismo del término del tiempo): fresco ≤ 6 · entretiempo ≤ 9 · abrigo > 9. */
    frescoMax: 6,
    entretiempoMax: 9,
  },

  /** "Qué me falta" (PLAN §6.8). */
  missing: {
    minScore: 0.7,
    top: 3,
    /** Escenarios por estación con el tiempo típico (aparente máx/mín). */
    scenarios: [
      { season: 'invierno', weather: { apparentMax: 8, apparentMin: 1 } },
      { season: 'primavera', weather: { apparentMax: 18, apparentMin: 9 } },
      { season: 'verano', weather: { apparentMax: 31, apparentMin: 20 } },
      { season: 'otoño', weather: { apparentMax: 14, apparentMin: 7 } },
    ] as readonly { season: Season; weather: { apparentMax: number; apparentMin: number } }[],
    /** Tope de outfits que se cuentan por básico y escenario. */
    countCap: 300,
    /** Máximo de prendas por hueco al calcular "Qué me falta" (las repetidas no aportan). */
    maxPerSlot: 25,
    /** Peso de un bolso o accesorio que falta (completa outfits, no los crea). */
    optionalWeight: 0.25,
  },

  stats: { windowDays: 30, top: 5 },

  /** Un motivo tiene como mucho estas palabras. */
  maxReasonWords: 10,
  /** Días sin usar a partir de los cuales el motivo menciona la prenda ("hace días que no…"). */
  longUnwornDays: 14,
} as const;

export function resolveTemperature(over?: Partial<TemperatureThresholds> | null): TemperatureThresholds {
  const out: TemperatureThresholds = { ...DEFAULT_TEMPERATURE };
  if (!over) return out;
  for (const k of Object.keys(out) as (keyof TemperatureThresholds)[]) {
    const v = over[k];
    if (typeof v === 'number' && Number.isFinite(v)) out[k] = v;
  }
  return out;
}
