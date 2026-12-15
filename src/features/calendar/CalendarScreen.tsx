import { Calendar } from 'lucide-react';
import { navigate } from '../../app/router';
import { Screen } from '../../app/Screen';
import { Button } from '../../ui/Button';
import { cx } from '../../ui/cx';
import { EmptyState } from '../../ui/EmptyState';
import styles from './CalendarScreen.module.css';

const WEEKDAY = new Intl.DateTimeFormat('es-ES', { weekday: 'short' });

function weekOf(today: Date): Date[] {
  const offset = (today.getDay() + 6) % 7; // lunes = 0
  return Array.from(
    { length: 7 },
    (_, i) => new Date(today.getFullYear(), today.getMonth(), today.getDate() - offset + i),
  );
}

function isoDate(d: Date): string {
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${month}-${day}`;
}

export function CalendarScreen() {
  const today = new Date();
  const todayKey = isoDate(today);

  return (
    <Screen title="Diario">
      <ul className={styles.week} aria-label="Esta semana">
        {weekOf(today).map((day) => {
          const key = isoDate(day);
          const isToday = key === todayKey;
          return (
            <li
              key={key}
              className={cx(styles.day, isToday && styles.today)}
              aria-current={isToday ? 'date' : undefined}
            >
              <time dateTime={key} className={styles.time}>
                <span>{WEEKDAY.format(day).replace('.', '')}</span>
                <span className={cx(styles.number, 'tabular')}>{day.getDate()}</span>
                <span className={styles.mark}>{isToday ? 'hoy' : ''}</span>
              </time>
            </li>
          );
        })}
      </ul>
      <EmptyState
        icon={Calendar}
        tone="lilac"
        title="Todavía no hay outfits"
        text="Cuando te pongas uno, aparecerá aquí con la fecha."
      >
        <Button onClick={() => navigate('hoy')}>Ir a Hoy</Button>
      </EmptyState>
    </Screen>
  );
}
