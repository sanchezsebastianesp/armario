// Ayuda de color en palabras para el outfit que se está montando. No decide nada por su cuenta:
// traduce a frases lo que ya calcula el motor (reglas duras de color, análisis de color y pares que
// se confunden con daltonismo). Ella no puede juzgar a ojo ciertos choques, así que la app lo dice.
import { analyzeColor, prepararArmario, sonConfundibles, validateOutfit, type EngineGarment } from '../../engine';
import type { ColorRef, PG } from '../../engine/prepare';
import { metaOf } from '../../engine/score';
import { capitalizar, enumerar } from './huecos';

/** ok: combina. aviso: suele chocar. info: dato útil, sin juicio. Siempre se pinta con icono y texto. */
export type TonoConsejo = 'ok' | 'aviso' | 'info';
export type Consejo = { clave: string; tono: TonoConsejo; texto: string };

function nombres(items: readonly PG[], cumple: (c: ColorRef) => boolean): string[] {
  const out: string[] = [];
  for (const it of items) for (const c of it.colors) if (cumple(c) && !out.includes(c.name)) out.push(c.name);
  return out;
}

/**
 * Consejos de color para las prendas elegidas, de más a menos importante: lo que choca o, si nada
 * choca, el veredicto de la combinación; después, los colores que ella puede no distinguir.
 * `hoy` (AAAA-MM-DD) solo lo pide el validador del motor; las reglas de color no dependen de la fecha.
 */
export function ayudaDeColor(prendas: readonly EngineGarment[], hoy: string): Consejo[] {
  if (prendas.length === 0) {
    return [{ clave: 'vacio', tono: 'info', texto: 'Elige prendas y te digo si los colores combinan.' }];
  }
  const items = prepararArmario(prendas).all;
  if (items.length === 1) {
    return [{ clave: 'una', tono: 'info', texto: 'Añade otra prenda y te digo si combinan los colores.' }];
  }

  const consejos: Consejo[] = [];
  const { violations } = validateOutfit(prendas, items.map((i) => i.id), { now: hoy });

  if (violations.includes('redGreen')) {
    const rojos = nombres(items, (c) => c.red);
    const verdes = nombres(items, (c) => c.green);
    consejos.push({ clave: 'rojoVerde', tono: 'aviso', texto: `${capitalizar(enumerar([...rojos, ...verdes]))} juntos: suele chocar` });
  }
  if (violations.includes('redPink')) {
    const rojos = nombres(items, (c) => c.red);
    const rosas = nombres(items, (c) => c.pink);
    consejos.push({ clave: 'rojoRosa', tono: 'aviso', texto: `${capitalizar(enumerar([...rojos, ...rosas]))}: se parecen demasiado y chocan` });
  }
  if (violations.includes('strongColors')) {
    const fuertes = nombres(items, (c) => c.strong);
    consejos.push({ clave: 'fuertes', tono: 'aviso', texto: `${capitalizar(enumerar(fuertes))} a la vez: demasiado color fuerte` });
  }

  const color = analyzeColor(items);
  const cromaticos = color.chromatic.map((c) => c.name);

  // Pares que con protanopia o deuteranopia parecen el mismo color y el resto ve distintos.
  const info: Consejo[] = [];
  for (let i = 0; i < cromaticos.length; i++) {
    for (let j = i + 1; j < cromaticos.length; j++) {
      if (sonConfundibles(cromaticos[i], cromaticos[j])) {
        info.push({
          clave: `confundibles-${cromaticos[i]}-${cromaticos[j]}`,
          tono: 'info',
          texto: `${capitalizar(cromaticos[i])} y ${cromaticos[j]}: aunque te parezcan el mismo tono, se ven como colores distintos`,
        });
      }
    }
  }

  // Con un choque claro no se da veredicto positivo: primero lo que choca y después lo que puede confundir.
  if (consejos.length > 0) return [...consejos, ...info];

  let veredicto: Consejo;
  if (color.trio) {
    veredicto = { clave: 'trio', tono: 'ok', texto: `${capitalizar(enumerar([...color.trio]))}: un clásico que combina` };
  } else if (cromaticos.length === 0) {
    veredicto = { clave: 'neutros', tono: 'ok', texto: 'Solo neutros: combinan bien' };
  } else if (cromaticos.length === 1) {
    const conNeutros = color.names.some((n) => n !== cromaticos[0]);
    veredicto = conNeutros
      ? { clave: 'unColor', tono: 'ok', texto: `${capitalizar(cromaticos[0])} con neutros: combina bien` }
      : { clave: 'todoUnColor', tono: 'ok', texto: `Todo en ${cromaticos[0]}: combina bien` };
  } else if (cromaticos.length === 2) {
    const [a, b] = color.chromatic;
    if (metaOf(color).harmonicPair) {
      const temperatura = color.sameTemperature ? (a.temperature === 'frío' ? ', los dos fríos' : ', los dos cálidos') : '';
      veredicto = { clave: 'pareja', tono: 'ok', texto: `${capitalizar(a.name)} y ${b.name}${temperatura}: combinan bien` };
    } else {
      veredicto = { clave: 'parejaFloja', tono: 'aviso', texto: `${capitalizar(a.name)} y ${b.name}: no terminan de combinar` };
    }
  } else {
    veredicto = { clave: 'muchos', tono: 'aviso', texto: `${capitalizar(enumerar(cromaticos))} a la vez: demasiados colores` };
  }
  return [veredicto, ...info];
}
