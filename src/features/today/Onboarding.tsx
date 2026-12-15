import { Camera, Plus } from 'lucide-react';
import { navigate } from '../../app/router';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { cx } from '../../ui/cx';
import { Icon } from '../../ui/Icon';
import styles from './Onboarding.module.css';

export const META_PRENDAS = 5;

function Progreso({ count }: { count: number }) {
  const label = `${count} de ${META_PRENDAS} prendas`;
  return (
    <div className={styles.progress}>
      <div
        className={styles.segments}
        role="progressbar"
        aria-label="Prendas añadidas"
        aria-valuemin={0}
        aria-valuemax={META_PRENDAS}
        aria-valuenow={count}
        aria-valuetext={label}
      >
        {Array.from({ length: META_PRENDAS }, (_, i) => (
          <span key={i} className={cx(styles.segment, i < count && styles.segmentOn)} />
        ))}
      </div>
      <p className={cx(styles.count, 'tabular')} aria-hidden="true">
        {label}
      </p>
    </div>
  );
}

/** Menos de 5 prendas: no hay con qué proponer outfits. Dice cuántas faltan y lleva al armario. */
export function Onboarding({ total }: { total: number }) {
  const count = Math.min(total, META_PRENDAS);
  const faltan = META_PRENDAS - count;
  return (
    <div className={styles.stack}>
      <div className={cx(styles.behind, styles.behindFar)} aria-hidden="true" />
      <div className={cx(styles.behind, styles.behindNear)} aria-hidden="true" />
      <Card as="section" variant="raised" className={styles.frontCard} aria-labelledby="hoy-onboarding">
        <div className={styles.front}>
          <span className={styles.disc}>
            <Icon icon={Camera} />
          </span>
          <h2 id="hoy-onboarding" className={styles.heading}>
            Fotografía 5 prendas para empezar
          </h2>
          <p className={styles.text}>
            {total === 0
              ? 'Con 5 prendas ya te propongo outfits que combinan.'
              : `Llevas ${count}. Con ${faltan === 1 ? '1 más' : `${faltan} más`} ya te propongo outfits que combinan.`}
          </p>
          <Progreso count={count} />
          <Button variant="primary" size="lg" block icon={Plus} onClick={() => navigate('armario')}>
            {total === 0 ? 'Añadir primera prenda' : 'Añadir prenda'}
          </Button>
        </div>
      </Card>
    </div>
  );
}
