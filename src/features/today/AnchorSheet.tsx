import { SLOTS, type Garment } from '../../db';
import { Sheet } from '../../ui/Sheet';
import { describirPrenda, SLOT_LABELS } from '../closet/labels';
import { useObjectUrl } from '../closet/useObjectUrl';
import styles from './AnchorSheet.module.css';

function Opcion({ garment, onElegir }: { garment: Garment; onElegir: (g: Garment) => void }) {
  const url = useObjectUrl(garment.cutout ?? garment.photo);
  return (
    <li>
      <button type="button" className={styles.opcion} onClick={() => onElegir(garment)}>
        <span className={styles.foto}>{url && <img src={url} alt="" className={styles.imagen} />}</span>
        <span className={styles.nombre}>{describirPrenda(garment)}</span>
      </button>
    </li>
  );
}

type Props = { open: boolean; onClose: () => void; garments: Garment[]; onElegir: (g: Garment) => void };

/** Hoja "Con esta prenda…": elige la prenda ancla y Hoy propone outfits que la incluyen. */
export function AnchorSheet({ open, onClose, garments, onElegir }: Props) {
  return (
    <Sheet open={open} onClose={onClose} title="Con esta prenda…">
      <p className={styles.intro}>Elige lo que quieres ponerte y te propongo outfits que lo llevan.</p>
      {SLOTS.map((slot) => {
        const delHueco = garments.filter((g) => g.slot === slot);
        if (delHueco.length === 0) return null;
        return (
          <section key={slot} className={styles.grupo} aria-label={SLOT_LABELS[slot]}>
            <h3 className={styles.titulo}>{SLOT_LABELS[slot]}</h3>
            <ul className={styles.rejilla}>
              {delHueco.map((g) => (
                <Opcion key={g.id} garment={g} onElegir={onElegir} />
              ))}
            </ul>
          </section>
        );
      })}
    </Sheet>
  );
}
