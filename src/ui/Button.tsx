import type { ComponentPropsWithRef } from 'react';
import type { LucideIcon } from 'lucide-react';
import { Icon } from './Icon';
import { cx } from './cx';
import styles from './Button.module.css';

type Props = ComponentPropsWithRef<'button'> & {
  variant?: 'primary' | 'secondary' | 'ghost';
  size?: 'md' | 'lg';
  icon?: LucideIcon;
  block?: boolean;
};

/** Alto táctil mínimo: 48 dp (md) o 56 dp (lg). El rojo `primary` es el protagonista de la pantalla. */
export function Button({
  variant = 'secondary',
  size = 'md',
  icon,
  block = false,
  className,
  children,
  type = 'button',
  ...rest
}: Props) {
  return (
    <button
      type={type}
      className={cx(styles.btn, styles[variant], styles[size], block && styles.block, className)}
      {...rest}
    >
      {icon && <Icon icon={icon} size={20} />}
      <span>{children}</span>
    </button>
  );
}
