import { routeHref } from '../../app/router';
import { cx } from '../../ui/cx';
import styles from './VistasDiario.module.css';

const VISTAS = [
  { id: 'diario', texto: 'Semana' },
  { id: 'estadisticas', texto: 'Estadísticas' },
] as const;

/** Conmutador Semana / Estadísticas. La vista activa se marca con borde, peso y aria-current. */
export function VistasDiario({ actual }: { actual: (typeof VISTAS)[number]['id'] }) {
  return (
    <nav aria-label="Vistas del diario">
      <ul className={styles.vistas}>
        {VISTAS.map((v) => (
          <li key={v.id}>
            <a
              href={routeHref(v.id)}
              className={cx(styles.vista, actual === v.id && styles.activa)}
              aria-current={actual === v.id ? 'page' : undefined}
            >
              {v.texto}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
