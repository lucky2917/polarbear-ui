import type { AnchorHTMLAttributes, ButtonHTMLAttributes } from 'react'
import styles from './Button.module.css'

type Look = { variant: 'primary' | 'secondary' | 'ghost' | 'buy' | 'sell' | 'danger'; size?: 28 | 32 | 40 | 48 }

function classes({ variant, size = 32 }: Look, className?: string): string {
  return [styles.button, styles[variant], styles[`size${size}`], className].filter(Boolean).join(' ')
}

export function Button({ variant, size, className, ...rest }: Look & ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" className={classes({ variant, size }, className)} {...rest} />
}

export function LinkButton({ variant, size, className, ...rest }: Look & AnchorHTMLAttributes<HTMLAnchorElement>) {
  return <a className={classes({ variant, size }, className)} {...rest} />
}
