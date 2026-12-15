// Huecos de Crear: vestido o mono ocupa arriba y abajo; etiquetas normalizadas; borrador con cambios.
import { describe, expect, it } from 'vitest';
import { firma, hayCambios, BORRADOR_VACIO } from '../../../src/features/builder/borrador';
import {
  anadirEtiqueta,
  colocar,
  contarPrendas,
  enumerar,
  etiquetaHueco,
  hueco,
  huecosVacios,
  huecosVisibles,
  limpiar,
  MAX_ETIQUETAS,
  normalizarEtiqueta,
  ocupante,
  quitar,
} from '../../../src/features/builder/huecos';

describe('huecos', () => {
  it('son seis: arriba, abajo o vestido, abrigo, calzado, bolso y accesorio', () => {
    expect(huecosVisibles({}).map((h) => h.label)).toEqual(['Arriba', 'Abajo o vestido', 'Abrigo', 'Calzado', 'Bolso', 'Accesorio']);
  });

  it('un vestido o mono ocupa arriba y abajo: quita las dos y el hueco Arriba desaparece', () => {
    const items = colocar({ top: 't', bottom: 'b', shoes: 's' }, 'onepiece', 'v');
    expect(items).toEqual({ onepiece: 'v', shoes: 's' });
    expect(huecosVisibles(items).map((h) => h.id)).not.toContain('arriba');
    expect(etiquetaHueco(hueco('abajo'), items)).toBe('Vestido o mono');
    expect(ocupante(items, hueco('abajo'))).toEqual({ slot: 'onepiece', id: 'v' });
  });

  it('elegir arriba o abajo quita el vestido', () => {
    expect(colocar({ onepiece: 'v', shoes: 's' }, 'top', 't')).toEqual({ top: 't', shoes: 's' });
    expect(colocar({ onepiece: 'v' }, 'bottom', 'b')).toEqual({ bottom: 'b' });
  });

  it('cambiar la prenda de un hueco la sustituye', () => {
    expect(colocar({ shoes: 's1' }, 'shoes', 's2')).toEqual({ shoes: 's2' });
  });

  it('quitar vacía el hueco, también el del vestido', () => {
    expect(quitar({ onepiece: 'v', shoes: 's' }, hueco('abajo'))).toEqual({ shoes: 's' });
    expect(quitar({ top: 't', shoes: 's' }, hueco('calzado'))).toEqual({ top: 't' });
  });

  it('huecos vacíos y número de prendas', () => {
    expect(huecosVacios({ top: 't', shoes: 's' }).map((h) => h.id)).toEqual(['abajo', 'abrigo', 'bolso', 'accesorio']);
    expect(huecosVacios({ onepiece: 'v', outer: 'o', shoes: 's', bag: 'b', acc: 'a' })).toEqual([]);
    expect(contarPrendas({ top: 't', shoes: 's' })).toBe(2);
  });

  it('limpiar quita prendas borradas o que ya no son de ese tipo', () => {
    const existe = (slot: string, id: string) => (id === 't' && slot === 'top') || id === 's';
    expect(limpiar({ top: 't', bottom: 'borrada', shoes: 's' }, existe)).toEqual({ top: 't', shoes: 's' });
  });
});

describe('etiquetas', () => {
  it('se normalizan: minúsculas, sin espacios de más, 24 caracteres como mucho', () => {
    expect(normalizarEtiqueta('  Boda   de  ANA ')).toBe('boda de ana');
    expect(normalizarEtiqueta('x'.repeat(40))).toHaveLength(24);
    expect(normalizarEtiqueta('   ')).toBe('');
  });

  it('no se repiten, no se aceptan vacías y hay un máximo; los errores dicen qué hacer', () => {
    expect(anadirEtiqueta(['oficina'], 'Oficina')).toEqual({ tags: ['oficina'], error: 'Ya tiene la etiqueta «oficina».' });
    expect(anadirEtiqueta([], '  ').error).toMatch(/^Escribe/);
    const llenas = Array.from({ length: MAX_ETIQUETAS }, (_, i) => `e${i}`);
    expect(anadirEtiqueta(llenas, 'otra').error).toContain('Quita alguna');
    expect(anadirEtiqueta(['oficina'], 'Cena')).toEqual({ tags: ['oficina', 'cena'], error: null });
  });

  it('enumerar une con comas e «y»', () => {
    expect(enumerar([])).toBe('');
    expect(enumerar(['a'])).toBe('a');
    expect(enumerar(['a', 'b'])).toBe('a y b');
    expect(enumerar(['a', 'b', 'c'])).toBe('a, b y c');
  });
});

describe('borrador', () => {
  it('detecta cambios sin guardar y no depende del orden de los huecos', () => {
    const b = { ...BORRADOR_VACIO, items: { shoes: 's', top: 't' } };
    expect(hayCambios(b)).toBe(true);
    const guardado = { ...b, guardadoId: 'x', guardadoFirma: firma({ ...b, items: { top: 't', shoes: 's' } }) };
    expect(hayCambios(guardado)).toBe(false);
    expect(hayCambios({ ...guardado, favorite: true })).toBe(true);
    expect(hayCambios({ ...guardado, tags: ['cena'] })).toBe(true);
  });
});
