import type { ButtonHTMLAttributes } from 'react'
import { cn } from '@/lib/cn'

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger'

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: 'md' | 'lg'
}

const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-action text-action-ink hover:bg-action-hover shadow-[0_1px_2px_rgb(16_24_40/0.1)]',
  secondary: 'bg-surface text-ink border border-line hover:bg-sunk',
  ghost: 'text-action hover:bg-sunk',
  danger: 'bg-red-lamp text-red-on-lamp hover:brightness-95',
}

export function Button({ variant = 'primary', size = 'md', className, type = 'button', ...props }: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors',
        'disabled:cursor-not-allowed disabled:opacity-55',
        size === 'lg' ? 'min-h-12 px-6 text-lg' : 'min-h-11 px-4',
        VARIANTS[variant],
        className,
      )}
      {...props}
    />
  )
}
