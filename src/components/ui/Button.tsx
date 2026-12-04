import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { cn } from '../../lib/cn'

type Variant = 'primary' | 'accent' | 'glass' | 'ghost'
type Size = 'md' | 'lg'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: Size
  icon?: ReactNode
  /** Icon rendered in a dark circle on the right, like the reference "Sign in →" pill */
  trailingIcon?: ReactNode
}

const variants: Record<Variant, string> = {
  // White pill — the single most important action on a screen
  primary: 'bg-ink text-navy-950 hover:bg-white',
  accent: 'bg-accent text-white glow-accent hover:bg-accent-bright',
  glass: 'glass-chip text-ink hover:bg-white/15',
  ghost: 'text-ink-2 hover:bg-white/8 hover:text-ink',
}

const sizes: Record<Size, string> = {
  md: 'min-h-11 px-4 text-sm',
  lg: 'min-h-14 px-5 text-base',
}

export function Button({ variant = 'glass', size = 'md', icon, trailingIcon, className, children, type = 'button', ...rest }: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        'pressable inline-flex cursor-pointer items-center justify-center gap-2 rounded-pill font-medium disabled:cursor-not-allowed disabled:opacity-50',
        variants[variant],
        sizes[size],
        trailingIcon && 'pr-1.5',
        className,
      )}
      {...rest}
    >
      {icon}
      <span className={cn(trailingIcon && 'flex-1 text-center')}>{children}</span>
      {trailingIcon && (
        <span className="grid size-11 place-items-center rounded-full bg-navy-950 text-ink">{trailingIcon}</span>
      )}
    </button>
  )
}

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string
  children: ReactNode
}

export function IconButton({ label, children, className, type = 'button', ...rest }: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={cn('glass-chip pressable grid size-11 cursor-pointer place-items-center rounded-full text-ink-2 hover:text-ink', className)}
      {...rest}
    >
      {children}
    </button>
  )
}
