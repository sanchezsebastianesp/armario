// Piezas compartidas por Diario y Estadísticas: miniatura de outfit, estado de uso y prendas en texto.
import { CalendarClock, CircleCheck, Shirt, type LucideIcon } from 'lucide-react';
import type { Garment } from '../../db';
import { cx } from '../../ui/cx';
import { Icon } from '../../ui/Icon';
import { describirPrenda } from '../closet/labels';
import { useObjectUrl } from '../closet/useObjectUrl';
import type { Estado } from './usos';
import styles from './piezas.module.css';

function Foto({ garment }: { garment: Garment }) {
  const url = useObjectUrl(garment.cutout ?? garment.photo);
  return <span className={styles.celda}>{url && <img src={url} alt="" className={styles.img} />}</span>;
}

/**
 * Collage de hasta 4 prendas sobre --surface. Es decorativa: el texto de al lado dice qué prendas
 * son y de qué color, así que se oculta a los lectores de pantalla.
 */
export function Miniatura({ prendas, tam = 'md' }: { prendas: readonly Garment[]; tam?: 'sm' | 'md' }) {
  const visibles = prendas.slice(0, 4);
  return (
    <span className={cx(styles.mini, styles[tam])} data-n={visibles.length} aria-hidden="true">
      {visibles.length === 0 ? (
        <span className={styles.sinFoto}>
          <Icon icon={Shirt} size={20} />
        </span>
      ) : (
        visibles.map((g) => <Foto key={g.id} garment={g} />)
      )}
    </span>
  );
}

const ESTADOS: Record<Estado, { texto: string; icono: LucideIcon }> = {
  puesto: { texto: 'Me lo puse', icono: CircleCheck },
  planeado: { texto: 'Planeado', icono: CalendarClock },
};

export const TEXTO_ESTADO: Record<Estado, string> = { puesto: ESTADOS.puesto.texto, planeado: ESTADOS.planeado.texto };

/** El estado se lee por el icono y el texto; el fondo pastel solo acompaña. */
export function EstadoUso({ estado }: { estado: Estado }) {
  const { texto, icono } = ESTADOS[estado];
  return (
    <span className={cx(styles.estado, styles[estado])}>
      <Icon icon={icono} size={20} />
      <span>{texto}</span>
    </span>
  );
}

/** Prendas en texto («camiseta · blanco»): el color siempre por su nombre. */
export function ListaPrendas({ prendas, max = 4 }: { prendas: readonly Garment[]; max?: number }) {
  const resto = prendas.length - max;
  return (
    <ul className={styles.prendas}>
      {prendas.slice(0, max).map((g) => (
        <li key={g.id}>{describirPrenda(g)}</li>
      ))}
      {resto > 0 && <li>{resto === 1 ? 'y 1 prenda más' : `y ${resto} prendas más`}</li>}
    </ul>
  );
}
