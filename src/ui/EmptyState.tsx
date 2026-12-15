import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import type { Tone } from './Card';
import { cx } from './cx';
import { Icon } from './Icon';
import styles from './EmptyState.module.css';

type Props = {
  icon: LucideIcon;
  tone?: Tone;
  title: string;
  text: string;
  children?: ReactNode;
};

export function EmptyState({ icon, tone = 'mint', title, text, children }: Props) {
  return (
    <section className={styles.empty}>
      <span className={cx(styles.disc, styles[tone])}>
        <Icon icon={icon} />
      </span>
      <h2 className={styles.title}>{title}</h2>
      <p className={styles.text}>{text}</p>
      {children}
    </section>
  );
}
