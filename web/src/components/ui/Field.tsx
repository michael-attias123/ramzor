import { useId, type InputHTMLAttributes, type ReactNode } from 'react'
import { cn } from '@/lib/cn'

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string
  /** Shown under the input; an error replaces it. */
  hint?: string
  error?: string | null
  /** Inside the input, at its end (e.g. a show-password toggle). */
  end?: ReactNode
}

export function Field({ label, hint, error, end, className, ...props }: FieldProps) {
  const id = useId()
  const note = error ?? hint
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <label htmlFor={id} className="font-medium text-ink">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={note ? `${id}-note` : undefined}
          className={cn(
            'min-h-12 w-full rounded-xl border bg-surface px-4 text-ink placeholder:text-ink-3',
            'border-line focus:border-focus focus:outline-none focus-visible:outline-3 focus-visible:outline-focus',
            error && 'border-red-lamp',
            end && 'pe-14',
          )}
          {...props}
        />
        {end && <div className="absolute inset-y-0 end-1 flex items-center">{end}</div>}
      </div>
      {note && (
        <p id={`${id}-note`} className={cn('text-[0.95rem]', error ? 'text-red-text' : 'text-ink-2')}>
          {note}
        </p>
      )}
    </div>
  )
}
