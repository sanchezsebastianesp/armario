import type { ReactNode } from 'react';
import { ArrowLeft, Settings } from 'lucide-react';
import { Icon } from '../ui/Icon';
import { routeHref } from './router';
import styles from './Screen.module.css';

type Props = {
  title: string;
  /** Pantallas secundarias (Ajustes, Componentes): flecha de vuelta en lugar del icono de ajustes. */
  back?: boolean;
  /** Bajo el título, dentro de la cabecera (Hoy: tiempo, estado de la IA y entradas a ancla y texto libre). */
  meta?: ReactNode;
  children: ReactNode;
};

export function Screen({ title, back = false, meta, children }: Props) {
  return (
    <>
      <header className={styles.header}>
        {back && (
          <a className={styles.actionStart} href={routeHref('hoy')} aria-label="Volver a Hoy">
            <Icon icon={ArrowLeft} />
          </a>
        )}
        <h1 className={styles.title}>{title}</h1>
        {!back && (
          <a className={styles.actionEnd} href={routeHref('ajustes')} aria-label="Ajustes">
            <Icon icon={Settings} />
          </a>
        )}
        {meta && <div className={styles.meta}>{meta}</div>}
      </header>
      <div className={styles.body}>{children}</div>
    </>
  );
}
