// Regla única de temporadas de una prenda (la usan la hoja de prenda y la migración de la base).
import type { Season, Slot, Warmth } from './schema';

/**
 * Estaciones en las que se propone la prenda (el motor las usa como filtro duro). Solo se acota lo que
 * claramente no vale en una estación: un abrigo no sale en verano y lo «fresquito» no sale en invierno.
 * «Entretiempo» (vaqueros, pantalones, zapatos) sirve todo el año, y bolsos y complementos no se acotan
 * nunca: el motor ya ajusta el abrigo con el tiempo. Vacío = todo el año. El usuario no las edita.
 */
export function temporadasDesde(warmth: Warmth, slot?: Slot): Season[] {
  if (slot === 'bag' || slot === 'acc') return [];
  if (warmth <= 1) return ['primavera', 'verano', 'otoño'];
  if (warmth >= 4) return ['otoño', 'invierno'];
  return [];
}
