import { cx } from '../ui/cx';
import { Icon } from '../ui/Icon';
import { routeHref } from './router';
import { TABS, type RouteId } from './routes';
import styles from './BottomNav.module.css';

/**
 * El estado activo se marca con forma (píldora pastel), peso 600 y aria-current,
 * nunca solo con color. El rojo queda reservado al botón principal de cada pantalla.
 */
export function BottomNav({ current }: { current: RouteId }) {
  return (
    <nav className={styles.nav} aria-label="Principal">
      <ul className={styles.list}>
        {TABS.map(({ id, label, icon }) => {
          const active = current === id;
          return (
            <li key={id}>
              <a
                className={cx(styles.link, active && styles.active)}
                href={routeHref(id)}
                aria-current={active ? 'page' : undefined}
              >
                <span className={styles.pill}>
                  <Icon icon={icon} />
                </span>
                <span>{label}</span>
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
