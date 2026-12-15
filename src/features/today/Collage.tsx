import { motion } from 'motion/react';
import type { Garment, Slot } from '../../db';
import { useObjectUrl } from '../closet/useObjectUrl';
import styles from './Collage.module.css';

export const EASE = [0.2, 0.8, 0.2, 1] as const;
const CASCADA_S = 0.06;

export type Pieza = { id: string; slot: Slot; garment: Garment | undefined };

const PRINCIPALES: readonly Slot[] = ['onepiece', 'top', 'bottom'];

function Imagen({ garment }: { garment: Garment | undefined }) {
  const url = useObjectUrl(garment ? (garment.cutout ?? garment.photo) : null);
  if (!url) return <span className={styles.hueco} />;
  return <img src={url} alt="" className={styles.imagen} draggable={false} />;
}

/**
 * Prendas recortadas sobre --surface: arriba y abajo (o vestido) a la izquierda, el resto a la derecha.
 * Entran en cascada de 60 ms (fundido + 8 px); con movimiento reducido, sin cascada.
 */
export function Collage({ piezas, animar }: { piezas: Pieza[]; animar: boolean }) {
  const principales = PRINCIPALES.flatMap((s) => piezas.filter((p) => p.slot === s));
  const secundarias = piezas.filter((p) => !PRINCIPALES.includes(p.slot));
  const orden = [...principales, ...secundarias];

  const tile = (p: Pieza) => (
    <motion.div
      key={p.id}
      className={styles.tile}
      initial={animar ? { opacity: 0, y: 8 } : false}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, ease: EASE, delay: orden.indexOf(p) * CASCADA_S }}
    >
      <Imagen garment={p.garment} />
    </motion.div>
  );

  return (
    <div className={styles.collage}>
      <div className={styles.principal}>{principales.map(tile)}</div>
      {secundarias.length > 0 && <div className={styles.lateral}>{secundarias.map(tile)}</div>}
    </div>
  );
}
