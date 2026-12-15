import type { ComponentPropsWithRef } from 'react';
import { Check } from 'lucide-react';
import { Icon } from './Icon';
import { cx } from './cx';
import styles from './Chip.module.css';

type Props = Omit<ComponentPropsWithRef<'button'>, 'aria-pressed'> & { selected: boolean };

/** Filtro conmutable. El estado se ve por forma (icono de check), peso y `aria-pressed`, no solo por color. */
export function Chip({ selected, className, children, type = 'button', ...rest }: Props) {
  return (
    <button
      type={type}
      aria-pressed={selected}
      className={cx(styles.chip, selected && styles.selected, className)}
      {...rest}
    >
      {selected && <Icon icon={Check} size={20} />}
      <span>{children}</span>
    </button>
  );
}
