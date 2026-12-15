// Motor de estilismo: TypeScript puro, sin React ni IndexedDB (PLAN §6).
export * from './types';
export { CONFIG, W, DEFAULT_TEMPERATURE, resolveTemperature } from './config';
export { generate, explorar, validateOutfit, describirRegla } from './generate';
export { prepararArmario, normalizar } from './prepare';
export { buildDeck, categoriasCubiertas } from './deck';
export { newModel, update, trainFromSwipes, featuresOf, predict, isColdStart, itemFeatures, outfitFeatures, makeLearned } from './learn';
export { parsearTexto, validarRestricciones, restriccionesSchema } from './freetext';
export { queMeFalta, textoNuevos } from './missing';
export { estadisticas } from './stats';
export { BASICOS } from './basics';
export { analyzeColor } from './score';
export { sonConfundibles, paresConfundibles } from './daltonismo';
export { outfitKey } from './outfit';
export { contarPalabras } from './explain';
export { seasonOf } from './time';
export { mulberry32, hashSeed } from './rng';
