import type { Color } from '@/import/types'
import { cn } from '@/lib/cn'
import { STATUS_WORD, StatusShape } from '@/components/ui/StatusBadge'

const COLORS: Color[] = ['red', 'yellow', 'green']
const ON: Record<Color, string> = {
  red: 'border-red-lamp bg-red-tint text-red-text ring-1 ring-red-lamp',
  yellow: 'border-yellow-lamp bg-yellow-tint text-yellow-text ring-1 ring-yellow-lamp',
  green: 'border-green-lamp bg-green-tint text-green-text ring-1 ring-green-lamp',
}

/**
 * The mark for one lesson: three buttons (shape and word), at most one
 * pressed. Pressing the pressed one clears the lesson.
 */
export function MarkButtons({ value, onChange, label, className }: {
  value: Color | null
  onChange: (c: Color | null) => void
  label: string
  className?: string
}) {
  return (
    <div role="group" aria-label={label} className={cn('grid grid-cols-3 gap-1.5', className)}>
      {COLORS.map((c) => {
        const on = value === c
        return (
          <button
            key={c}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(on ? null : c)}
            className={cn(
              'flex min-h-11 items-center justify-center gap-1 rounded-lg border px-1.5 text-[0.95rem] font-medium transition-colors sm:gap-1.5 sm:px-2 sm:text-base',
              on ? ON[c] : 'border-line bg-surface text-ink-2 hover:bg-sunk',
            )}
          >
            <StatusShape status={c} size={16} />
            {STATUS_WORD[c]}
          </button>
        )
      })}
    </div>
  )
}
