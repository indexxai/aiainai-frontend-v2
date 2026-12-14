import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Icon } from './Icon';
import type { IconName } from '../icons';
import { cx } from '../cx';

export interface ButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'brand' | 'danger';
  size?: 'sm' | 'md';
  shape?: 'rounded' | 'pill';
  icon?: IconName;
  iconRight?: IconName;
  loading?: boolean;
  children: ReactNode;
}

export function Button({
  variant = 'secondary',
  size = 'md',
  shape = 'rounded',
  icon,
  iconRight,
  loading = false,
  disabled,
  type = 'button',
  className,
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      {...rest}
      type={type}
      className={cx('as-btn', variant, size === 'sm' && 'sm', shape === 'pill' && 'pill', className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
    >
      {loading ? (
        <Icon name="loader-circle" size={16} className="as-spin" />
      ) : (
        icon && <Icon name={icon} size={16} />
      )}
      {children}
      {iconRight && <Icon name={iconRight} size={16} />}
    </button>
  );
}

export interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  icon: IconName;
  /** Required: icon-only buttons need an accessible name. */
  label: string;
  variant?: 'secondary' | 'primary' | 'brand';
  size?: 'sm' | 'md';
  shape?: 'rounded' | 'pill';
  pressed?: boolean;
  /** Show the label in a dark tooltip below (instead of the browser's plain title). */
  tip?: 'below' | 'below-end';
}

export function IconButton({
  icon,
  label,
  variant,
  size = 'md',
  shape = 'rounded',
  pressed,
  tip,
  className,
  type = 'button',
  ...rest
}: IconButtonProps) {
  return (
    <button
      {...rest}
      type={type}
      className={cx('as-iconbtn', variant, size === 'sm' && 'sm', shape === 'pill' && 'pill', className)}
      aria-label={label}
      title={tip ? undefined : label}
      data-tip={tip ? label : undefined}
      data-tip-end={tip === 'below-end' ? '' : undefined}
      aria-pressed={pressed}
    >
      <Icon name={icon} size={size === 'sm' ? 16 : 20} />
    </button>
  );
}
