import { Camera, Plus } from 'lucide-react';
import { navigate } from '../../app/router';
import { useGarmentCount } from '../../db';
import { Screen } from '../../app/Screen';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { cx } from '../../ui/cx';
import { Icon } from '../../ui/Icon';
import styles from './TodayScreen.module.css';

const GOAL = 5;

function todayTitle(): string {
  const text = new Intl.DateTimeFormat('es-ES', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(new Date());
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function OnboardingProgress({ count }: { count: number }) {
  const label = `${count} de ${GOAL} prendas`;
  return (
    <div className={styles.progress}>
      <div
        className={styles.segments}
        role="progressbar"
        aria-label="Prendas añadidas"
        aria-valuemin={0}
        aria-valuemax={GOAL}
        aria-valuenow={count}
        aria-valuetext={label}
      >
        {Array.from({ length: GOAL }, (_, i) => (
          <span key={i} className={cx(styles.segment, i < count && styles.segmentOn)} />
        ))}
      </div>
      <p className={cx(styles.count, 'tabular')} aria-hidden="true">
        {label}
      </p>
    </div>
  );
}

export function TodayScreen() {
  const total = useGarmentCount() ?? 0;
  return (
    <Screen title={todayTitle()}>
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
            <p className={styles.text}>Con 5 prendas ya te propongo outfits que combinan.</p>
            <OnboardingProgress count={Math.min(total, GOAL)} />
            <Button variant="primary" size="lg" block icon={Plus} onClick={() => navigate('armario')}>
              {total === 0 ? 'Añadir primera prenda' : 'Añadir prenda'}
            </Button>
          </div>
        </Card>
      </div>
    </Screen>
  );
}
