import type { HTMLAttributes } from 'react';
import { cx } from './cx';
import styles from './Card.module.css';

export type Tone = 'mint' | 'lilac' | 'peach' | 'blush';

type Props = HTMLAttributes<HTMLElement> & {
  as?: 'div' | 'section' | 'article' | 'li';
  /** flat: borde sin sombra. raised: sombra sin borde. pastel: fondo de color. Nunca borde y sombra a la vez. */
  variant?: 'flat' | 'raised' | 'pastel';
  tone?: Tone;
};

export function Card({ as: Tag = 'div', variant = 'flat', tone = 'mint', className, ...rest }: Props) {
  return (
    <Tag
      className={cx(styles.card, styles[variant], variant === 'pastel' && styles[tone], className)}
      {...rest}
    />
  );
}
